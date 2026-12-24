// The Hub hooks (openspec/changes/hub-client-answers, design §5): hub-upload.mjs (Stop: upload the changed changes
// and resend archive marks; PostToolUse Bash: the archive mark) and hub-answers.mjs (SessionStart and
// UserPromptSubmit: unpulled client answers, the notices the Stop hook saved and, on a developer message, the
// questions without a translation). Each hook runs as a process with a Claude Code-shaped input, asynchronously so the fake Hub of tests/helpers/fake-hub.mjs keeps answering. Every test
// builds a temporary project with the changes it needs. No test uses the network.
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFakeHub, runProcess, refusedUrl } from './helpers/fake-hub.mjs';
import { hubConfig } from '../kit/openspec/tooling/lib/hub-client.mjs';
import { readRecord, recordPath, changeManifest, updateRecord } from '../kit/openspec/tooling/lib/hub-sync.mjs';
import { pullAnswers } from '../kit/openspec/tooling/lib/hub-pull.mjs';

// The developer's own Hub settings never reach a test or a process it starts.
for (const k of Object.keys(process.env)) if (k.startsWith('SDD_HUB_')) delete process.env[k];

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOOKS = join(REPO, 'kit', 'openspec', 'tooling', 'hooks');
const KIT_VERSION = JSON.parse(readFileSync(join(REPO, 'kit', 'openspec', 'tooling', 'kit.json'), 'utf8')).kitVersion;
const TOKEN = 'tok-hooks-5ecret';
const CHANGE = 'add-export';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

const CLARIFY = `# Clarifications

Depth: medium
Answer mode: file

## Sources

- [desc] "Выгрузка отчёта о продажах"

## Main round

### Q3. Кто может выгружать отчёт?
Why this is asked: это решает правило выгрузки.
- A. Только бухгалтеры
- B. Все сотрудники
- C. Not yet defined
- X. Other (please specify)

[Answer]:

### Q5. Что делать с возвратами?
- A. Показывать отдельно
- B. Не показывать
- X. Other (please specify)

[Answer]:
`;

/** Q3 of CLARIFY in Azerbaijani, as the upload carries it. */
const Q3_AZ = {
  text: 'Hesabatı kim ixrac edə bilər?',
  why: 'bu, ixrac qaydasını müəyyən edir.',
  options: [
    { letter: 'A', text: 'Yalnız mühasiblər' },
    { letter: 'B', text: 'Bütün əməkdaşlar' },
    { letter: 'C', text: 'Hələ müəyyən edilməyib' },
    { letter: 'X', text: 'Digər (dəqiqləşdirin)' },
  ],
};

/** translations/az.json with Q3_AZ and the hash of the original Q3 of CLARIFY (text, why, options). */
const Q3_ORIGINAL = [
  'Кто может выгружать отчёт?',
  'это решает правило выгрузки.',
  [['A', 'Только бухгалтеры'], ['B', 'Все сотрудники'], ['C', 'Not yet defined'], ['X', 'Other (please specify)']],
];
const AZ_FILE = JSON.stringify({ language: 'az', questions: { 3: { source: sha(JSON.stringify(Q3_ORIGINAL)), ...Q3_AZ } } });

function write(root, rel, content) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), content);
}

/** A temporary project with `openspec/changes/` and no change. */
function project() {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-hub-hooks-'));
  mkdirSync(join(root, 'openspec', 'changes'), { recursive: true });
  writeFileSync(join(root, 'openspec', 'config.yaml'), 'schema: spec-driven\n');
  return root;
}

/** Adds an active change with its schema, the kit stamp and the given files (path → content). */
function addChange(root, name = CHANGE, { schema = 'clarify', files = { 'clarifications.md': CLARIFY } } = {}) {
  write(root, `openspec/changes/${name}/.openspec.yaml`, `schema: ${schema}\ncreated: 2026-12-01\nx-sdd-kit: ${KIT_VERSION}\n`);
  for (const [rel, content] of Object.entries(files)) write(root, `openspec/changes/${name}/${rel}`, content);
}

/** What a successful `openspec archive` does: the change folder moves to archive/<date>-<name>. */
function archive(root, name = CHANGE) {
  mkdirSync(join(root, 'openspec', 'changes', 'archive'), { recursive: true });
  renameSync(join(root, 'openspec', 'changes', name), join(root, 'openspec', 'changes', 'archive', `2026-12-10-${name}`));
}

/** Every file under openspec/changes/ with its content and modification time. */
function snapshot(root) {
  const out = {};
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out[p] = `${statSync(p).mtimeMs}:${readFileSync(p, 'utf8')}`;
    }
  };
  walk(join(root, 'openspec', 'changes'));
  return out;
}

/** The environment of a hook: the Hub variables of `url` (none when null), CLAUDE_PROJECT_DIR, an optional scale and client language. */
function envFor(root, url, { scale, language } = {}) {
  const env = { ...process.env, CLAUDE_PROJECT_DIR: root };
  delete env.SDD_HUB_URL;
  delete env.SDD_HUB_TOKEN;
  delete env.SDD_HUB_TIME_SCALE;
  if (url) Object.assign(env, { SDD_HUB_URL: url, SDD_HUB_TOKEN: TOKEN });
  if (scale) env.SDD_HUB_TIME_SCALE = String(scale);
  if (language) env.SDD_HUB_CLIENT_LANGUAGE = language;
  return env;
}

/** Runs a hook of the kit like Claude Code does: JSON on stdin, cwd = project. */
async function hook(name, root, input, env) {
  const r = await runProcess(process.execPath, [join(HOOKS, name)], {
    cwd: root,
    env,
    input: JSON.stringify({ session_id: 'sess-1', cwd: root, permission_mode: 'default', transcript_path: '/dev/null', ...input }),
  });
  assert.equal(r.status, 0, `${name} exits 0: ${r.stderr}`);
  return r;
}

/** The Stop hook; resolves with { message ('' when none), ms, stdout }. */
async function stop(root, env, session = 'sess-1') {
  const r = await hook('hub-upload.mjs', root, { hook_event_name: 'Stop', stop_hook_active: false, session_id: session }, env);
  assert.doesNotMatch(r.stdout, /"decision"/, 'the Stop hook never blocks the stop');
  return { message: r.stdout.trim() ? JSON.parse(r.stdout).systemMessage ?? '' : '', ms: r.ms, stdout: r.stdout };
}

/** The PostToolUse hook after a Bash call ran `command`; resolves with the context ('' when none). */
async function afterBash(root, env, command = `openspec archive ${CHANGE} --yes`) {
  const r = await hook(
    'hub-upload.mjs',
    root,
    { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command }, tool_response: { stdout: '', stderr: '', interrupted: false } },
    env,
  );
  return r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : '';
}

/** The new-answers hook on a developer message (or a session start); resolves with { context, ms }. */
async function prompt(root, env, { session = 'sess-1', event = 'UserPromptSubmit' } = {}) {
  const input = event === 'SessionStart' ? { hook_event_name: event, source: 'startup', session_id: session } : { hook_event_name: event, prompt: 'go on', session_id: session };
  const r = await hook('hub-answers.mjs', root, input, env);
  const context = r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : '';
  if (context) assert.equal(JSON.parse(r.stdout).hookSpecificOutput.hookEventName, event);
  return { context, ms: r.ms };
}

/**
 * Makes the fake Hub hold files as the contract says: an upload replaces the change's file list and answers the
 * hashes it does not hold; a blob is kept when its bytes hash to its name.
 */
function hubWithStore(hub) {
  const state = { blobs: new Map(), changes: new Map(), archived: [] };
  hub.on('POST', '/api/v1/changes/{change}/upload', (req) => {
    state.changes.set(req.params.change, { files: req.json.files, questions: req.json.questions });
    const missing = [...new Set(req.json.files.map((f) => f.sha256).filter((h) => !state.blobs.has(h)))];
    return { json: { url: `${hub.url}/p/demo/changes/${req.params.change}`, missing } };
  });
  hub.on('PUT', '/api/v1/blobs/{sha256}', (req) => {
    if (sha(req.body) !== req.params.sha256) return { status: 400, json: { error: 'hash mismatch' } };
    state.blobs.set(req.params.sha256, Buffer.from(req.body));
    return { status: 204 };
  });
  hub.on('POST', '/api/v1/changes/{change}/archive', (req) => {
    state.archived.push(req.params.change);
    return { status: 204 };
  });
  hub.on('GET', '/api/v1/answers/pending', { json: { changes: [] } });
  return state;
}

/** The Hub lists `changes` ({ change: [[number, answerId]] }) as unpulled answers. */
function pending(hub, changes) {
  hub.on('GET', '/api/v1/answers/pending', () => ({
    json: { changes: Object.entries(changes).map(([change, qs]) => ({ change, questions: qs.map(([number, answerId]) => ({ number, answerId })) })) },
  }));
}

const uploads = (hub) => hub.calls('POST').filter((r) => r.path.endsWith('/upload'));
const archives = (hub) => hub.calls('POST').filter((r) => r.path.endsWith('/archive'));

let hub;
before(async () => {
  hub = await startFakeHub();
});
after(() => hub.close());
beforeEach(() => hub.reset());

describe('the upload hook (Stop)', () => {
  // @scenario hub/upload :: Developer answered in the file
  test('the change is uploaded with the two answers the developer wrote by hand', async () => {
    const root = project();
    const store = hubWithStore(hub);
    addChange(root);
    await stop(root, envFor(root, hub.url));
    assert.equal(uploads(hub).length, 1);

    write(root, `openspec/changes/${CHANGE}/clarifications.md`, CLARIFY.replace('[Answer]:\n\n### Q5', '[Answer]: B\n\n### Q5').replace(/\[Answer\]:\n$/, '[Answer]: A\n'));
    hub.requests.length = 0;
    const r = await stop(root, envFor(root, hub.url));
    assert.equal(r.message, '', 'a successful upload shows nothing');
    assert.equal(uploads(hub).length, 1);
    const questions = store.changes.get(CHANGE).questions;
    assert.deepEqual(questions.map((q) => [q.number, q.answer]), [[3, 'B'], [5, 'A']]);
  });

  // @scenario hub/upload :: Nothing changed
  test('with no file changed since the last upload the hook makes no request', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root);
    await stop(root, envFor(root, hub.url));
    assert.equal(readRecord(root).changes[CHANGE].manifest, changeManifest(root, CHANGE).hash);

    hub.requests.length = 0;
    const r = await stop(root, envFor(root, hub.url));
    assert.equal(hub.requests.length, 0);
    assert.equal(r.message, '');
  });

  // @scenario hub/upload :: Nothing changed
  test('with a client language set and nothing changed the hook makes no request', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, CHANGE, { files: { 'clarifications.md': CLARIFY, 'translations/az.json': AZ_FILE } });
    const env = envFor(root, hub.url, { language: 'az' });
    await stop(root, env);
    assert.equal(uploads(hub).length, 1);
    assert.equal(uploads(hub)[0].json.clientLanguage, 'az');

    hub.requests.length = 0;
    const r = await stop(root, env);
    assert.equal(hub.requests.length, 0);
    assert.equal(r.stdout, '');
  });

  // @scenario hub/upload :: Client language changed
  test('a language set after the last upload uploads the unchanged change once', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root);
    await stop(root, envFor(root, hub.url));
    assert.equal(uploads(hub).length, 1);
    assert.ok(!('clientLanguage' in uploads(hub)[0].json));

    hub.requests.length = 0;
    const env = envFor(root, hub.url, { language: 'az' });
    await stop(root, env);
    assert.deepEqual(uploads(hub).map((u) => [u.path, u.json.clientLanguage]), [[`/api/v1/changes/${CHANGE}/upload`, 'az']]);

    hub.requests.length = 0;
    await stop(root, env);
    assert.equal(hub.requests.length, 0);
  });

  // @scenario hub/upload :: Client language removed
  test('a language removed after the last upload uploads the change without the translation fields', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, CHANGE, { files: { 'clarifications.md': CLARIFY, 'translations/az.json': AZ_FILE } });
    await stop(root, envFor(root, hub.url, { language: 'az' }));
    assert.equal(uploads(hub)[0].json.clientLanguage, 'az');

    hub.requests.length = 0;
    await stop(root, envFor(root, hub.url));
    assert.deepEqual(uploads(hub).map((u) => u.path), [`/api/v1/changes/${CHANGE}/upload`]);
    const body = uploads(hub)[0].json;
    assert.ok(!('clientLanguage' in body));
    assert.deepEqual(body.questions.map((q) => [q.number, 'translation' in q]), [[3, false], [5, false]]);

    hub.requests.length = 0;
    await stop(root, envFor(root, hub.url));
    assert.equal(hub.requests.length, 0);
  });

  test('a record without a language, and an unknown language, count as not set: nothing is uploaded again', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root);
    await stop(root, envFor(root, hub.url));
    updateRecord(root, (record) => {
      delete record.changes[CHANGE].clientLanguage; // the record of an earlier kit version
      return record;
    });
    hub.requests.length = 0;
    await stop(root, envFor(root, hub.url));
    await stop(root, envFor(root, hub.url, { language: 'de' }));
    assert.equal(hub.requests.length, 0);
  });

  test('an upload with a new language that failed is made again at the next end of a turn', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root);
    await stop(root, envFor(root, hub.url));
    await stop(root, envFor(root, await refusedUrl(), { language: 'az' }));
    hub.requests.length = 0;
    await stop(root, envFor(root, hub.url, { language: 'az' }));
    assert.deepEqual(uploads(hub).map((u) => u.json.clientLanguage), ['az']);
  });

  // @scenario hub/translation :: Hook sends translations
  test('a translation saved in the turn is in the upload the hook makes', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root);
    const env = envFor(root, hub.url, { language: 'az' });
    await stop(root, env);
    assert.deepEqual(uploads(hub)[0].json.questions.map((q) => q.translation), [null, null]);

    hub.requests.length = 0;
    write(root, `openspec/changes/${CHANGE}/translations/az.json`, AZ_FILE);
    await stop(root, env);
    assert.equal(uploads(hub).length, 1);
    const body = uploads(hub)[0].json;
    assert.equal(body.clientLanguage, 'az');
    assert.deepEqual(body.questions.map((q) => [q.number, q.translation]), [[3, Q3_AZ], [5, null]]);
  });

  // @scenario hub/upload :: Upload failed earlier
  test('a change whose upload failed while the Hub was down is uploaded at the next end of a turn', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root);
    const down = await stop(root, envFor(root, await refusedUrl()));
    assert.match(down.message, /could not be reached/);
    assert.equal(readRecord(root).changes[CHANGE]?.manifest, undefined);

    await stop(root, envFor(root, hub.url));
    assert.deepEqual(uploads(hub).map((u) => u.path), [`/api/v1/changes/${CHANGE}/upload`]);
    assert.equal(readRecord(root).changes[CHANGE].manifest, changeManifest(root, CHANGE).hash);
  });

  // @scenario hub/upload :: First upload longer than the hook allows
  test('a large first upload goes on over several turns, each within the limits, without sending a file twice', async () => {
    const root = project();
    const store = hubWithStore(hub);
    const files = { 'clarifications.md': CLARIFY };
    for (let i = 1; i <= 8; i++) files[`sources/D${i}.pdf`] = Buffer.alloc(4096, i);
    addChange(root, CHANGE, { files });
    // every file takes 0.15 s to send; at a time scale of 0.1 the hook has 0.3 s per request and 1 s in all
    hub.on('PUT', '/api/v1/blobs/{sha256}', (req) => {
      store.blobs.set(req.params.sha256, Buffer.from(req.body));
      return { status: 204, delayMs: 150 };
    });
    const env = envFor(root, hub.url, { scale: 0.1 });
    let turns = 0;
    while (readRecord(root).changes[CHANGE]?.manifest !== changeManifest(root, CHANGE).hash) {
      assert.ok(++turns <= 8, 'the upload completes within a few turns');
      const r = await stop(root, env);
      assert.ok(r.ms < 1000 + 1500, `the turn ends within the hook limits (${r.ms} ms)`);
    }
    assert.ok(turns >= 2, `the upload needed several turns (${turns})`);
    const sent = hub.calls('PUT').map((p) => p.path.split('/').pop());
    assert.equal(new Set(sent).size, sent.length, 'no file was sent twice');
    assert.equal(store.blobs.size, 10);
    assert.deepEqual(store.changes.get(CHANGE).files.length, 10);
  });

  // @scenario hub/upload :: File refused as too large
  test('a file refused with 413 is named in one line, and the other files are uploaded', async () => {
    const root = project();
    const store = hubWithStore(hub);
    const video = Buffer.alloc(2048, 1);
    addChange(root, CHANGE, { files: { 'clarifications.md': CLARIFY, 'sources/video.png': video } });
    hub.on('PUT', `/api/v1/blobs/${sha(video)}`, { status: 413, json: { error: 'too large' } });

    const r = await stop(root, envFor(root, hub.url));
    const lines = r.message.split('\n').filter(Boolean);
    assert.equal(lines.length, 1, r.message);
    assert.match(lines[0], /sources\/video\.png is too large for the Hub/);
    assert.ok(store.blobs.has(sha(Buffer.from(CLARIFY))));

    // the agent gets the same line with the next message, once
    const next = await prompt(root, envFor(root, hub.url));
    assert.match(next.context, /sources\/video\.png is too large for the Hub/);
    const again = await prompt(root, envFor(root, hub.url));
    assert.equal(again.context, '');
  });

  // @scenario hub/upload :: Hook writes no change file
  test('neither hook creates, changes or deletes a file under openspec/changes/, with the Hub up or down', async () => {
    const root = project();
    hubWithStore(hub);
    pending(hub, { [CHANGE]: [[3, 'a-1']] });
    addChange(root);
    const before = snapshot(root);
    for (const url of [hub.url, await refusedUrl()]) {
      write(root, 'openspec/changes/add-export/sources/D1.md', 'источник\n');
      const withSource = snapshot(root);
      await stop(root, envFor(root, url));
      await afterBash(root, envFor(root, url), 'openspec archive add-export --yes');
      await prompt(root, envFor(root, url));
      await prompt(root, envFor(root, url), { event: 'SessionStart', session: 'sess-2' });
      assert.deepEqual(snapshot(root), withSource);
    }
    assert.ok(Object.keys(before).length > 0);
  });
});

describe('archived changes are marked in the Hub', () => {
  // @scenario hub/upload :: Successful archive
  test('after a successful archive the Hub is told the change is archived', async () => {
    const root = project();
    const store = hubWithStore(hub);
    addChange(root);
    await stop(root, envFor(root, hub.url));
    archive(root);
    const context = await afterBash(root, envFor(root, hub.url));
    assert.deepEqual(store.archived, [CHANGE]);
    assert.deepEqual(archives(hub).map((r) => r.path), [`/api/v1/changes/${CHANGE}/archive`]);
    assert.equal(context, '');
    assert.deepEqual(readRecord(root).archive, []);
  });

  // @scenario hub/upload :: Hub down during the archive
  test('a mark the Hub did not take is kept and sent at a later end of a turn', async () => {
    const root = project();
    const store = hubWithStore(hub);
    addChange(root);
    await stop(root, envFor(root, hub.url));
    archive(root);
    const context = await afterBash(root, envFor(root, await refusedUrl()));
    assert.match(context, /could not be reached/);
    assert.deepEqual(readRecord(root).archive, [CHANGE]);

    await stop(root, envFor(root, hub.url));
    assert.deepEqual(store.archived, [CHANGE]);
    assert.deepEqual(readRecord(root).archive, []);

    hub.requests.length = 0;
    await stop(root, envFor(root, hub.url));
    assert.equal(hub.requests.length, 0, 'the mark is sent once');
  });

  // @scenario hub/upload :: Blocked archive
  test('a blocked or failed archive sends nothing', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root);
    await stop(root, envFor(root, hub.url));
    hub.requests.length = 0;
    const context = await afterBash(root, envFor(root, hub.url));
    assert.equal(context, '');
    assert.equal(hub.requests.length, 0);
    assert.deepEqual(readRecord(root).archive, []);
  });

  test('a command that archives nothing, or a change that never qualified for the Hub, sends nothing', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, 'fix-typo', { schema: 'lean', files: { 'proposal.md': '# Proposal\n' } });
    archive(root, 'fix-typo');
    assert.equal(await afterBash(root, envFor(root, hub.url), 'openspec archive fix-typo --yes'), '');
    assert.equal(await afterBash(root, envFor(root, hub.url), 'ls openspec/changes'), '');
    assert.equal(hub.requests.length, 0);
  });
});

describe('the agent is told about new client answers', () => {
  // @scenario hub/answers :: New answers before a message
  test('a developer message gets a notice naming add-export with Q3 and Q5 and telling to pull them', async () => {
    const root = project();
    addChange(root);
    pending(hub, { [CHANGE]: [[3, 'a-3'], [5, 'a-5']] });
    const r = await prompt(root, envFor(root, hub.url));
    assert.match(r.context, /add-export: Q3, Q5/);
    assert.match(r.context, /hub_pull/);
    assert.match(r.context, /openspec\/protocols\/hub\.md/);
    assert.ok(!r.context.includes(TOKEN));
    // the notice comes again with the next message while the answers stay unpulled
    assert.match((await prompt(root, envFor(root, hub.url))).context, /add-export: Q3, Q5/);
    assert.deepEqual(hub.calls('GET').map((c) => c.path), ['/api/v1/answers/pending', '/api/v1/answers/pending']);
  });

  // @scenario hub/answers :: No new answers
  test('with every answer pulled a session start gets no Hub notice', async () => {
    const root = project();
    addChange(root);
    pending(hub, {});
    const r = await prompt(root, envFor(root, hub.url), { event: 'SessionStart' });
    assert.equal(r.context, '');
    assert.equal(hub.calls('GET', '/api/v1/answers/pending').length, 1);
  });

  // @scenario hub/answers :: Answers of an archived change
  test('the notice leaves out a change archived in the repository', async () => {
    const root = project();
    addChange(root);
    addChange(root, 'add-import');
    archive(root, CHANGE);
    pending(hub, { [CHANGE]: [[3, 'a-3']], 'add-import': [[1, 'a-1']] });
    const r = await prompt(root, envFor(root, hub.url));
    assert.doesNotMatch(r.context, /add-export/);
    assert.match(r.context, /add-import: Q1/);
  });

  // @scenario hub/answers :: Answers of a change on another branch
  test('the notice leaves out a change with no folder in this checkout', async () => {
    const root = project();
    addChange(root);
    pending(hub, { 'add-import': [[2, 'a-2']] });
    const r = await prompt(root, envFor(root, hub.url), { event: 'SessionStart' });
    assert.equal(r.context, '');
    assert.equal(hub.calls('GET', '/api/v1/answers/pending').length, 1);

    // with an unpulled answer of the active change too, the notice names only that change
    pending(hub, { [CHANGE]: [[4, 'a-4']], 'add-import': [[2, 'a-2']] });
    const both = await prompt(root, envFor(root, hub.url), { event: 'SessionStart' });
    assert.match(both.context, /add-export: Q4/);
    assert.doesNotMatch(both.context, /add-import/);
    assert.equal(hub.calls('GET', '/api/v1/answers/pending').length, 2);
  });
});

describe('an unsettled question is announced once per session', () => {
  /** The Hub holds a client answer B to Q3 while the developer wrote A: the pull reports a conflict. */
  function conflictHub(answerId) {
    const state = { answers: [{ question: 3, answerId, choice: { letters: ['B'], other: null, note: null }, asked: { text: 'Кто может выгружать отчёт?', options: [{ letter: 'A', text: 'Только бухгалтеры' }, { letter: 'B', text: 'Все сотрудники' }, { letter: 'C', text: 'Not yet defined' }, { letter: 'X', text: 'Other (please specify)' }] }, synced: '' }] };
    hub.on('GET', '/api/v1/changes/{change}/answers', () => ({ json: { answers: state.answers } }));
    hub.on('POST', '/api/v1/changes/{change}/answers/pulled', { status: 204 });
    hub.on('POST', '/api/v1/changes/{change}/upload', { json: { url: `${hub.url}/c`, missing: [] } });
    hub.on('GET', '/api/v1/answers/pending', () => ({ json: { changes: [{ change: CHANGE, questions: [...state.answers.map((a) => ({ number: a.question, answerId: a.answerId })), { number: 5, answerId: 'a-5' }] }] } }));
    return state;
  }
  const answeredA = () => CLARIFY.replace('[Answer]:\n\n### Q5', '[Answer]: A\n\n### Q5');

  // @scenario hub/answers :: Undecided conflict
  test('after a pull reported a conflict on Q3, the next two notices leave Q3 out', async () => {
    const root = project();
    addChange(root, CHANGE, { files: { 'clarifications.md': answeredA() } });
    conflictHub('a-3');
    assert.match((await prompt(root, envFor(root, hub.url))).context, /add-export: Q3, Q5/);

    const result = await pullAnswers(hubConfig({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN }), root, CHANGE);
    assert.deepEqual(result.conflicts.map((c) => c.question), [3]);

    for (let i = 0; i < 2; i++) {
      const r = await prompt(root, envFor(root, hub.url));
      assert.match(r.context, /add-export: Q5/);
      assert.doesNotMatch(r.context, /Q3/);
    }
  });

  test('a conflict a pull of this session reported is left out even without an earlier notice; a new session hears of it once', async () => {
    const root = project();
    addChange(root, CHANGE, { files: { 'clarifications.md': answeredA() } });
    conflictHub('a-3');
    await prompt(root, envFor(root, hub.url), { event: 'SessionStart', session: 'sess-x' });
    await pullAnswers(hubConfig({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN }), root, CHANGE);
    assert.doesNotMatch((await prompt(root, envFor(root, hub.url), { session: 'sess-x' })).context, /Q3/);

    // a later session: announced once, as not written by an earlier pull
    await new Promise((done) => setTimeout(done, 20));
    const first = await prompt(root, envFor(root, hub.url), { event: 'SessionStart', session: 'sess-y' });
    assert.match(first.context, /Q3/);
    assert.match(first.context, /not written/);
    assert.doesNotMatch((await prompt(root, envFor(root, hub.url), { session: 'sess-y' })).context, /Q3/);
  });

  // @scenario hub/answers :: Client changes an unsettled answer
  test('when the client changes the unsettled answer, the notice names Q3 again', async () => {
    const root = project();
    addChange(root, CHANGE, { files: { 'clarifications.md': answeredA() } });
    const state = conflictHub('a-3');
    await prompt(root, envFor(root, hub.url));
    await pullAnswers(hubConfig({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN }), root, CHANGE);
    assert.doesNotMatch((await prompt(root, envFor(root, hub.url))).context, /Q3/);

    state.answers = [{ ...state.answers[0], answerId: 'a-3-changed', choice: { letters: ['C'], other: null, note: null } }];
    assert.match((await prompt(root, envFor(root, hub.url))).context, /add-export: Q3, Q5/);
  });
});

describe('the agent is told which questions have no translation', () => {
  const Q4_TEXT = 'В каком формате нужен отчёт?';
  /** CLARIFY with a Q4 between Q3 and Q5; AZ_FILE translates Q3 only. */
  const THREE = CLARIFY.replace('### Q5.', `### Q4. ${Q4_TEXT}\n- A. CSV\n- X. Other (please specify)\n\n[Answer]:\n\n### Q5.`);
  const Q4_ORIGINAL = [Q4_TEXT, null, [['A', 'CSV'], ['X', 'Other (please specify)']]];
  const Q5_ORIGINAL = ['Что делать с возвратами?', null, [['A', 'Показывать отдельно'], ['B', 'Не показывать'], ['X', 'Other (please specify)']]];
  const entry = (original) => ({ source: sha(JSON.stringify(original)), text: 'Tərcümə', why: null, options: original[2].map(([letter]) => ({ letter, text: 'Seçim' })) });
  const ALL_AZ = JSON.stringify({ language: 'az', questions: { ...JSON.parse(AZ_FILE).questions, 4: entry(Q4_ORIGINAL), 5: entry(Q5_ORIGINAL) } });
  const files = { 'clarifications.md': THREE, 'translations/az.json': AZ_FILE };
  const linesOf = (context) => context.split('\n').filter(Boolean);

  // @scenario hub/translation :: Notice with the next message
  test('the next message gets one line naming add-export with Q4 and Q5 and the translate tool, and no file changes', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, CHANGE, { files });
    const env = envFor(root, hub.url, { language: 'az' });
    await stop(root, env);
    const before = snapshot(root);
    hub.requests.length = 0;
    const { context } = await prompt(root, env);
    assert.equal(linesOf(context).length, 1, context);
    assert.match(context, /^sdd-kit hub: .*\baz\b.*add-export: Q4, Q5\./);
    assert.doesNotMatch(context, /Q3/);
    assert.match(context, /hub_translate/);
    assert.match(context, /hub\.mjs translate --change <change> --file <json>/);
    assert.match(context, /openspec\/protocols\/hub\.md/);
    assert.ok(!context.includes(Q4_TEXT) && !context.includes(Q5_ORIGINAL[0]), 'no question text');
    assert.deepEqual(snapshot(root), before);
    assert.deepEqual(hub.requests.map((r) => r.path), ['/api/v1/answers/pending'], 'the notice adds no request');
  });

  // @scenario hub/translation :: Notice not repeated in the session
  test('the questions named once are not named with the next message of the session; another session or language names them', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, CHANGE, { files });
    const env = envFor(root, hub.url, { language: 'az' });
    assert.match((await prompt(root, env)).context, /add-export: Q4, Q5\./);
    assert.equal((await prompt(root, env)).context, '');
    await stop(root, env);
    assert.equal((await prompt(root, env)).context, '', 'the Stop hook keeps what was named');
    assert.match((await prompt(root, env, { session: 'sess-2' })).context, /add-export: Q4, Q5\./);
    assert.match((await prompt(root, envFor(root, hub.url, { language: 'en' }))).context, /\ben\b.*add-export: Q3, Q4, Q5\./);
  });

  // @scenario hub/translation :: Original changed after the notice
  test('a question whose original changed after the notice is named again, alone and once', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, CHANGE, { files });
    const env = envFor(root, hub.url, { language: 'az' });
    assert.match((await prompt(root, env)).context, /add-export: Q4, Q5\./);
    write(root, `openspec/changes/${CHANGE}/clarifications.md`, THREE.replace(Q4_TEXT, 'В каких форматах нужен отчёт?'));
    assert.match((await prompt(root, env)).context, /add-export: Q4\./);
    assert.equal((await prompt(root, env)).context, '');
  });

  // @scenario hub/translation :: Every question translated
  test('with a current translation of every question of every change there is no notice', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, CHANGE, { files: { ...files, 'translations/az.json': ALL_AZ } });
    addChange(root, 'add-import', { files: { ...files, 'translations/az.json': ALL_AZ } });
    const env = envFor(root, hub.url, { language: 'az' });
    assert.equal((await prompt(root, env)).context, '');
    // the check is live: with one translation gone, that question of that change is named
    write(root, 'openspec/changes/add-import/translations/az.json', AZ_FILE);
    const { context } = await prompt(root, env);
    assert.match(context, /add-import: Q4, Q5\./);
    assert.doesNotMatch(context, /add-export/);
  });

  // @scenario hub/translation :: Unknown language noticed once
  test('an unknown language is noticed with the first message only', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, CHANGE, { files });
    const env = envFor(root, hub.url, { language: 'de' });
    assert.equal((await prompt(root, env, { event: 'SessionStart' })).context, '', 'not at session start');
    const { context } = await prompt(root, env);
    assert.equal(linesOf(context).length, 1, context);
    assert.match(context, /^sdd-kit hub: SDD_HUB_CLIENT_LANGUAGE .*"de".*\baz, ru, en\b/);
    assert.equal((await prompt(root, env)).context, '');
  });

  test('the notice and the language warning come when the Hub is unreachable too', async () => {
    const root = project();
    addChange(root, CHANGE, { files });
    const url = await refusedUrl();
    const known = linesOf((await prompt(root, envFor(root, url, { language: 'az' }))).context);
    assert.equal(known.length, 2);
    assert.match(known[0], /could not be reached/);
    assert.match(known[1], /add-export: Q4, Q5\./);
    const unknown = linesOf((await prompt(root, envFor(root, url, { language: 'de' }), { session: 'sess-2' })).context);
    assert.equal(unknown.length, 2);
    assert.match(unknown[0], /could not be reached/);
    assert.match(unknown[1], /SDD_HUB_CLIENT_LANGUAGE/);
  });

  test('a session start gets no notice about translations and leaves it to the first message', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, CHANGE, { files });
    const env = envFor(root, hub.url, { language: 'az' });
    assert.equal((await prompt(root, env, { event: 'SessionStart' })).context, '');
    assert.match((await prompt(root, env)).context, /add-export: Q4, Q5\./);
  });

  test('one line names every change; a change that cannot be read hides nothing', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, 'a-broken', { files: {} });
    mkdirSync(join(root, 'openspec', 'changes', 'a-broken', 'clarifications.md')); // reading it fails
    addChange(root, CHANGE, { files });
    addChange(root, 'add-import');
    const { context } = await prompt(root, envFor(root, hub.url, { language: 'az' }));
    assert.equal(linesOf(context).length, 1, context);
    assert.match(context, /: add-export: Q4, Q5; add-import: Q3, Q5\./);
    assert.doesNotMatch(context, /a-broken/);
  });

  test('without a language the session data has no new field; a malformed one in the record is tolerated', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, CHANGE, { files });
    assert.equal((await prompt(root, envFor(root, hub.url))).context, '');
    assert.deepEqual(Object.keys(readRecord(root).sessions['sess-1']).sort(), ['at', 'named', 'saved', 'shown', 'start']);
    updateRecord(root, (record) => {
      record.sessions['sess-1'].untranslated = 'broken';
      return record;
    });
    assert.match((await prompt(root, envFor(root, hub.url, { language: 'az' }))).context, /add-export: Q4, Q5\./);
  });
});

describe('a Hub that is off, down or slow never blocks the agent', () => {
  // @scenario hub/api-contract :: Neither variable set
  test('with neither variable set no hook makes a request or shows a notice', async () => {
    const root = project();
    addChange(root);
    hubWithStore(hub);
    pending(hub, { [CHANGE]: [[3, 'a-3']] });
    const env = envFor(root, null);
    assert.equal((await stop(root, env)).stdout, '');
    archive(root);
    assert.equal(await afterBash(root, env), '');
    assert.equal((await prompt(root, env)).context, '');
    assert.equal((await prompt(root, env, { event: 'SessionStart' })).context, '');
    assert.equal(hub.requests.length, 0);
    assert.ok(!existsSync(recordPath(root)), 'no record is written');
  });

  // @scenario hub/translation :: Language set without the Hub
  test('with only the client language set no hook makes a request or shows a notice', async () => {
    const root = project();
    hubWithStore(hub);
    const env = envFor(root, null, { language: 'az' });
    addChange(root);
    assert.equal((await stop(root, env)).stdout, '');
    assert.equal((await prompt(root, env)).context, '');
    assert.equal(hub.requests.length, 0);
    assert.ok(!existsSync(recordPath(root)), 'no record is written');
  });

  test('with only the address set the hooks stay off too', async () => {
    const root = project();
    addChange(root);
    hubWithStore(hub);
    const env = { ...envFor(root, null), SDD_HUB_URL: hub.url };
    assert.equal((await stop(root, env)).stdout, '');
    assert.equal((await prompt(root, env)).context, '');
    assert.equal(hub.requests.length, 0);
  });

  // @scenario hub/api-contract :: Hub unreachable at the end of a turn
  test('the turn ends, and the agent gets one line saying the Hub could not be reached', async () => {
    const root = project();
    addChange(root);
    const url = await refusedUrl();
    const r = await stop(root, envFor(root, url));
    assert.ok(r.ms < 4000, `the stop is not held (${r.ms} ms)`);
    assert.equal(r.message.split('\n').length, 1, r.message);
    assert.match(r.message, /Hub could not be reached/);
    assert.ok(!r.message.includes(TOKEN));

    // the agent gets that one line with the next message; the failing pending request adds no second one
    const next = await prompt(root, envFor(root, url));
    const lines = next.context.split('\n').filter(Boolean);
    assert.equal(lines.length, 1, next.context);
    assert.match(lines[0], /Hub could not be reached/);
  });

  // @scenario hub/api-contract :: Hub slower than the timeout
  test('a message reaches the agent within 4 seconds with one line of notice when the Hub answers after 30 seconds', async () => {
    const root = project();
    addChange(root);
    pending(hub, { [CHANGE]: [[3, 'a-3']] });
    hub.delayMs = 30000;
    const r = await prompt(root, envFor(root, hub.url));
    assert.ok(r.ms < 4000, `the hook ended after ${r.ms} ms`);
    const lines = r.context.split('\n').filter(Boolean);
    assert.equal(lines.length, 1, r.context);
    assert.match(lines[0], /Hub could not be reached.*no answer within 3 s/);
  });

  // @scenario hub/api-contract :: Repeated failure in one session
  test('the unreachable Hub is noticed once per session', async () => {
    const root = project();
    addChange(root);
    const url = await refusedUrl();
    assert.match((await prompt(root, envFor(root, url))).context, /could not be reached/);
    assert.equal((await prompt(root, envFor(root, url))).context, '');
    assert.equal((await prompt(root, envFor(root, url))).context, '');
    write(root, `openspec/changes/${CHANGE}/proposal.md`, '# Proposal\n');
    assert.equal((await stop(root, envFor(root, url))).message, '', 'the Stop hook does not repeat it either');
    assert.equal((await prompt(root, envFor(root, url))).context, '');
    // another session hears of it once
    assert.match((await prompt(root, envFor(root, url), { session: 'sess-2' })).context, /could not be reached/);
  });

  test('a rejected token is noticed once and the token is not in the notice', async () => {
    const root = project();
    addChange(root);
    hub.on('GET', '/api/v1/answers/pending', { status: 401, json: { error: 'bad token' } });
    const first = await prompt(root, envFor(root, hub.url));
    assert.match(first.context, /Hub rejected the token \(SDD_HUB_TOKEN\)/);
    assert.ok(!first.context.includes(TOKEN));
    assert.equal((await prompt(root, envFor(root, hub.url))).context, '');
  });
});
