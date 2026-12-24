// Upload, address and status of a change in the Hub (openspec/tooling/lib/hub-sync.mjs and the commands upload,
// url and status of openspec/tooling/bin/hub.mjs), against the fake Hub of tests/helpers/fake-hub.mjs. The library
// is called in the test process; hub.mjs runs as a process (asynchronously, so the fake Hub keeps answering). Every
// test builds a temporary project with the changes the scenario needs. No test uses the network.
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFakeHub, runProcess } from './helpers/fake-hub.mjs';
import { hubConfig, hubDeadline } from '../kit/openspec/tooling/lib/hub-client.mjs';
import {
  hubCandidates,
  changeManifest,
  parsedQuestions,
  uploadToHub,
  uploadChangedToHub,
  readRecord,
} from '../kit/openspec/tooling/lib/hub-sync.mjs';

// The developer's own Hub settings never reach a test or a process it starts.
for (const k of Object.keys(process.env)) if (k.startsWith('SDD_HUB_')) delete process.env[k];

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const HUB_BIN = join(REPO, 'kit', 'openspec', 'tooling', 'bin', 'hub.mjs');
const KIT_VERSION = JSON.parse(readFileSync(join(REPO, 'kit', 'openspec', 'tooling', 'kit.json'), 'utf8')).kitVersion;
const TOKEN = 'tok-upload-5ecret';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

// A PNG header and a PDF with bytes that are not valid UTF-8, so a text round trip would change them.
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0xfe, 0x80, 0x81, 0x00, 0x10]);
const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.from([0xe2, 0xe3, 0xcf, 0xd3, 0x0a, 0x00, 0xff])]);

/** Main round of a change under the current planning rules, with the Russian Q3 of the spec. */
const CLARIFY = `# Clarifications

Depth: medium
Answer mode: file

## Sources

- [desc] "Выгрузка отчёта о продажах"
- [D1] sources/D1.pdf

## Main round

### Q1. Which formats does the export offer? (select all that apply)
Why this is asked: the export screen shows one button per format.
- A. CSV
- B. XLSX
- C. Not yet defined
- X. Other (please specify)
Recommended: A, B — both are asked for in [D1]

[Answer]: A, B

### Q2. Does the export include refunds? (follow-up to Q1)
- A. Yes
- B. No
- X. Other (please specify)

[Answer]: ____

### Q3. Кто может выгружать отчёт?
- A. Только бухгалтеры
- B. Все сотрудники
- C. Not yet defined
- X. Other (please specify)

[Answer]:
`;

/** A four-round file of a change started before the stamp. */
const FOUR_ROUNDS = `# Clarifications

Depth: Comprehensive

## Main round

### Q1. Who exports the report?
Why this is asked: the permission rule depends on it.
- A. Accountants
- B. Everyone
- X. Other (please specify)

[Answer]: A

### Summary confirmation — Main round
- Accountants export.

[Answer]: Looks correct

## Specs round

### Q2. Which period does an export cover?
- A. One month
- B. Any range
- X. Other (please specify)

[Answer]: A

## Design round

### Q3. Is the file built on the server?
- A. Yes
- B. No
- X. Other (please specify)

[Answer]: A

## Verification round

### Q4. Is a month with no sales tested?
- A. Yes
- B. No
- X. Other (please specify)

[Answer]:
`;

function write(root, rel, content) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), content);
}

/** A temporary project with `openspec/changes/` and no change. */
function project() {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-hub-upload-'));
  mkdirSync(join(root, 'openspec', 'changes'), { recursive: true });
  writeFileSync(join(root, 'openspec', 'config.yaml'), 'schema: spec-driven\n');
  return root;
}

/** Adds an active change: `.openspec.yaml` with the schema and stamp, and the given files (path → content). */
function addChange(root, name, { schema = 'clarify', stamp = KIT_VERSION, files = {} } = {}) {
  write(root, `openspec/changes/${name}/.openspec.yaml`, `schema: ${schema}\ncreated: 2026-12-01\n${stamp ? `x-sdd-kit: ${stamp}\n` : ''}`);
  for (const [rel, content] of Object.entries(files)) write(root, `openspec/changes/${name}/${rel}`, content);
}

/**
 * Makes the fake Hub behave as the contract says: an upload replaces the change's file list and answers the hashes
 * whose bytes it does not hold yet; a blob is kept when its bytes hash to its name. Returns the Hub's state.
 */
function hubWithStore(hub) {
  const state = { blobs: new Map(), changes: new Map() };
  const urlOf = (change) => `${hub.url}/p/demo/changes/${change}`;
  hub.on('POST', '/api/v1/changes/{change}/upload', (req) => {
    state.changes.set(req.params.change, { files: req.json.files, branch: req.json.branch, questions: req.json.questions });
    const missing = [...new Set(req.json.files.map((f) => f.sha256).filter((h) => !state.blobs.has(h)))];
    return { json: { url: urlOf(req.params.change), missing } };
  });
  hub.on('PUT', '/api/v1/blobs/{sha256}', (req) => {
    if (sha(req.body) !== req.params.sha256) return { status: 400, json: { error: 'hash mismatch' } };
    state.blobs.set(req.params.sha256, Buffer.from(req.body));
    return { status: 204 };
  });
  hub.on('GET', '/api/v1/changes/{change}', (req) =>
    state.changes.has(req.params.change) ? { json: { url: urlOf(req.params.change), archived: false, links: [] } } : { status: 404, json: { error: 'unknown change' } },
  );
  return state;
}

const hubEnv = (hub) => {
  const env = { ...process.env, SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN };
  delete env.SDD_HUB_TIME_SCALE;
  return env;
};

/** Runs openspec/tooling/bin/hub.mjs in the project, as a developer does in a terminal. */
function hubCli(root, args, env) {
  return runProcess(process.execPath, [HUB_BIN, ...args], { cwd: root, env });
}

const uploads = (hub) => hub.calls('POST').filter((r) => r.path.endsWith('/upload'));
const blobPuts = (hub) => hub.calls('PUT');

let hub;
let cfg;
before(async () => {
  hub = await startFakeHub();
  cfg = hubConfig({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN });
});
after(() => hub.close());
beforeEach(() => hub.reset());

describe('which changes are uploaded', () => {
  // @scenario hub/upload :: Clarify change with questions
  test('the active clarify change with clarifications.md is uploaded by the upload command', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY, 'proposal.md': '# Proposal\n' } });

    const r = await hubCli(root, ['upload'], hubEnv(hub));
    assert.equal(r.status, 0, r.stderr);
    const ups = uploads(hub);
    assert.deepEqual(ups.map((u) => u.path), ['/api/v1/changes/add-export/upload']);
    assert.equal(ups[0].json.schema, 'clarify');
    assert.equal(ups[0].json.kitVersion, KIT_VERSION);
    assert.deepEqual(ups[0].json.questions.map((q) => q.number), [1, 2, 3]);
    assert.deepEqual(ups[0].json.files.map((f) => f.path), ['.openspec.yaml', 'clarifications.md', 'proposal.md']);
    assert.match(r.stdout, /Uploaded add-export to the Hub/);
    assert.ok(r.stdout.includes(`${hub.url}/p/demo/changes/add-export`), r.stdout);
  });

  // @scenario hub/upload :: Old change without a stamp
  test('an unstamped clarify change in the four-round format is uploaded with its four rounds', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, 'old-report', { schema: 'clarify', stamp: null, files: { 'clarifications.md': FOUR_ROUNDS } });

    assert.deepEqual(hubCandidates(root), ['old-report']);
    const result = await uploadToHub(cfg, root, 'old-report');
    assert.equal(result.complete, true);
    const [up] = uploads(hub);
    assert.equal(up.path, '/api/v1/changes/old-report/upload');
    assert.equal(up.json.schema, 'clarify');
    assert.deepEqual(
      up.json.questions.map((q) => [q.number, q.round, q.answer]),
      [
        [1, 'Main', 'A'],
        [2, 'Specs', 'A'],
        [3, 'Design', 'A'],
        [4, 'Verification', ''],
      ],
    );
  });

  // @scenario hub/upload :: Lean change
  test('a lean change without clarifications.md is not uploaded; a clarify change beside it is', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, 'fix-typo', { schema: 'lean', files: { 'proposal.md': '# Proposal\n\nFix the typo.\n' } });

    const alone = await hubCli(root, ['upload'], hubEnv(hub));
    assert.equal(alone.status, 0, alone.stderr);
    assert.equal(hub.requests.length, 0);
    assert.match(alone.stdout, /No change to upload/);

    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });
    const both = await hubCli(root, ['upload'], hubEnv(hub));
    assert.equal(both.status, 0, both.stderr);
    assert.deepEqual(hubCandidates(root), ['add-export']);
    assert.deepEqual(hub.requests.map((r) => r.path).filter((p) => p.includes('fix-typo')), []);
    assert.deepEqual(uploads(hub).map((u) => u.path), ['/api/v1/changes/add-export/upload']);
  });

  test('archived changes and clarify changes without clarifications.md are no candidates', () => {
    const root = project();
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });
    addChange(root, 'no-questions-yet', { files: { 'proposal.md': '# Proposal\n' } });
    write(root, 'openspec/changes/archive/2026-11-01-old/.openspec.yaml', 'schema: clarify\n');
    write(root, 'openspec/changes/archive/2026-11-01-old/clarifications.md', CLARIFY);
    assert.deepEqual(hubCandidates(root), ['add-export']);
  });
});

describe('what an upload holds', () => {
  // @scenario hub/upload :: Question parsed as written
  test('question 3 is sent with its text, its four options and no answer', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });

    await uploadToHub(cfg, root, 'add-export');
    const questions = uploads(hub)[0].json.questions;
    const q3 = questions.find((q) => q.number === 3);
    assert.deepEqual(q3, {
      number: 3,
      round: 'Main',
      text: 'Кто может выгружать отчёт?',
      why: null,
      multiple: false,
      options: [
        { letter: 'A', text: 'Только бухгалтеры' },
        { letter: 'B', text: 'Все сотрудники' },
        { letter: 'C', text: 'Not yet defined' },
        { letter: 'X', text: 'Other (please specify)' },
      ],
      recommended: null,
      answer: '',
      followUpOf: [],
    });
  });

  // @scenario hub/upload :: Question parsed as written
  test('several answers, the why line, the recommendation, the answer and the follow-up are sent as written', () => {
    const root = project();
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });
    const [q1, q2] = parsedQuestions(root, 'add-export');
    assert.deepEqual(q1, {
      number: 1,
      round: 'Main',
      text: 'Which formats does the export offer? (select all that apply)',
      why: 'the export screen shows one button per format.',
      multiple: true,
      options: [
        { letter: 'A', text: 'CSV' },
        { letter: 'B', text: 'XLSX' },
        { letter: 'C', text: 'Not yet defined' },
        { letter: 'X', text: 'Other (please specify)' },
      ],
      recommended: 'A, B — both are asked for in [D1]',
      answer: 'A, B',
      followUpOf: [],
    });
    assert.equal(q2.text, 'Does the export include refunds? (follow-up to Q1)');
    assert.deepEqual(q2.followUpOf, [1]);
    assert.equal(q2.answer, '', 'an answer of underscores is blank');
  });

  // @scenario hub/upload :: Screenshot uploaded
  test('the first upload sends sources/ui/orders.png with its bytes unchanged', async () => {
    const root = project();
    const store = hubWithStore(hub);
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY, 'sources/ui/orders.png': PNG } });

    const r = await hubCli(root, ['upload', '--change', 'add-export'], hubEnv(hub));
    assert.equal(r.status, 0, r.stderr);
    const listed = uploads(hub)[0].json.files.find((f) => f.path === 'sources/ui/orders.png');
    assert.deepEqual(listed, { path: 'sources/ui/orders.png', sha256: sha(PNG), size: PNG.length });
    const put = blobPuts(hub).find((p) => p.path === `/api/v1/blobs/${sha(PNG)}`);
    assert.ok(put, 'the screenshot was sent');
    assert.equal(put.headers['content-type'], 'application/octet-stream');
    assert.ok(Buffer.compare(put.body, PNG) === 0, 'the bytes arrive unchanged');
    assert.ok(Buffer.compare(store.blobs.get(sha(PNG)), PNG) === 0);
  });

  // @scenario hub/upload :: Unchanged PDF not sent again
  test('after an edit of clarifications.md only the new content is sent, and the PDF stays listed', async () => {
    const root = project();
    const store = hubWithStore(hub);
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY, 'sources/D1.pdf': PDF } });
    await uploadToHub(cfg, root, 'add-export');
    assert.ok(blobPuts(hub).some((p) => p.path === `/api/v1/blobs/${sha(PDF)}`), 'the first upload sends the PDF');

    hub.requests.length = 0;
    const edited = CLARIFY.replace('### Q3. Кто может выгружать отчёт?\n- A. Только бухгалтеры\n- B. Все сотрудники\n- C. Not yet defined\n- X. Other (please specify)\n\n[Answer]:', '### Q3. Кто может выгружать отчёт?\n- A. Только бухгалтеры\n- B. Все сотрудники\n- C. Not yet defined\n- X. Other (please specify)\n\n[Answer]: A');
    assert.notEqual(edited, CLARIFY);
    write(root, 'openspec/changes/add-export/clarifications.md', edited);
    const result = await uploadToHub(cfg, root, 'add-export');

    assert.equal(result.complete, true);
    assert.deepEqual(blobPuts(hub).map((p) => p.path), [`/api/v1/blobs/${sha(Buffer.from(edited))}`]);
    assert.ok(store.changes.get('add-export').files.some((f) => f.path === 'sources/D1.pdf' && f.sha256 === sha(PDF)), 'the Hub still lists the PDF');
    assert.equal(uploads(hub)[0].json.questions.find((q) => q.number === 3).answer, 'A');
  });

  // @scenario hub/upload :: Deleted file
  test('a file deleted after an upload is gone from the next upload and from the Hub', async () => {
    const root = project();
    const store = hubWithStore(hub);
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY, 'sources/D2.md': '# D2\n\nThe client letter.\n' } });
    await uploadToHub(cfg, root, 'add-export');
    assert.ok(store.changes.get('add-export').files.some((f) => f.path === 'sources/D2.md'));

    rmSync(join(root, 'openspec/changes/add-export/sources/D2.md'));
    const r = await hubCli(root, ['upload', '--change', 'add-export'], hubEnv(hub));
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(uploads(hub).at(-1).json.files.map((f) => f.path), ['.openspec.yaml', 'clarifications.md']);
    assert.deepEqual(store.changes.get('add-export').files.map((f) => f.path), ['.openspec.yaml', 'clarifications.md']);
  });

  test('the manifest lists regular files recursively and skips symbolic links', () => {
    const root = project();
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY, 'specs/hub/spec.md': '# Spec\n' } });
    symlinkSync(join(root, 'openspec/changes/add-export/clarifications.md'), join(root, 'openspec/changes/add-export/link.md'));
    const m = changeManifest(root, 'add-export');
    assert.deepEqual(m.files.map((f) => f.path), ['.openspec.yaml', 'clarifications.md', 'specs/hub/spec.md']);
    assert.match(m.hash, /^[0-9a-f]{64}$/);
  });
});

describe('the local upload record and the time budget', () => {
  test('a change unchanged since its last upload from this working copy is not uploaded again', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });
    const first = await uploadChangedToHub(cfg, root);
    assert.deepEqual(first.uploaded.map((u) => u.change), ['add-export']);
    assert.equal(readRecord(root).changes['add-export'].manifest, changeManifest(root, 'add-export').hash);

    hub.requests.length = 0;
    const again = await uploadChangedToHub(cfg, root);
    assert.deepEqual(again.uploaded, []);
    assert.equal(hub.requests.length, 0);
  });

  test('an upload cut by the time budget goes on later without sending finished files again', async () => {
    const root = project();
    hubWithStore(hub);
    const big = Buffer.alloc(1000, 7);
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY, 'sources/D1.pdf': PDF, 'sources/D2.pdf': big } });
    hub.on('PUT', '/api/v1/blobs/{sha256}', { status: 204, delayMs: 300 });
    // a budget of 0.5 s: the manifest and the first file fit, the rest does not
    const first = await uploadToHub(cfg, root, 'add-export', { deadline: hubDeadline(cfg, 500) });
    assert.equal(first.complete, false);
    assert.ok(first.sent.length >= 1 && first.sent.length < 4, `sent ${first.sent.length}`);
    assert.equal(first.remaining, 4 - first.sent.length);
    assert.equal(readRecord(root).changes?.['add-export']?.manifest, undefined, 'an incomplete upload is not recorded');

    // the Hub holds what the kit sent
    const held = new Set(first.sent);
    hub.reset();
    hub.on('POST', '/api/v1/changes/{change}/upload', (req) => ({
      json: { url: `${hub.url}/p/demo/changes/add-export`, missing: req.json.files.map((f) => f.sha256).filter((h) => !held.has(h)) },
    }));
    hub.on('PUT', '/api/v1/blobs/{sha256}', { status: 204 });
    const second = await uploadToHub(cfg, root, 'add-export');
    assert.equal(second.complete, true);
    const sentSecond = blobPuts(hub).map((p) => p.path.split('/').pop());
    assert.deepEqual(sentSecond.filter((h) => held.has(h)), []);
    assert.equal(first.sent.length + sentSecond.length, 4);
    assert.equal(readRecord(root).changes['add-export'].manifest, changeManifest(root, 'add-export').hash);
  });

  test('a file refused with 413 is named, the other files are uploaded, and it is not sent again', async () => {
    const root = project();
    hubWithStore(hub);
    const video = Buffer.alloc(2048, 1);
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY, 'sources/video.png': video } });
    hub.on('PUT', `/api/v1/blobs/${sha(video)}`, { status: 413, json: { error: 'too large' } });

    const r = await hubCli(root, ['upload', '--change', 'add-export'], hubEnv(hub));
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /sources\/video\.png is too large for the Hub; the other files were uploaded/);
    assert.ok(blobPuts(hub).some((p) => p.path === `/api/v1/blobs/${sha(Buffer.from(CLARIFY))}`));
    assert.equal(readRecord(root).changes['add-export'].refused[sha(video)], 'sources/video.png');

    hub.requests.length = 0;
    const again = await uploadToHub(cfg, root, 'add-export');
    assert.deepEqual(blobPuts(hub).map((p) => p.path).filter((p) => p.endsWith(sha(video))), []);
    assert.deepEqual(again.refused, ['sources/video.png']);
  });

  test('the record lives in the system temporary folder and no file of the change is written', async () => {
    const root = project();
    hubWithStore(hub);
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });
    await uploadToHub(cfg, root, 'add-export');
    const record = readRecord(root);
    assert.ok(record.changes['add-export']);
    assert.ok(!existsSync(join(root, 'openspec/changes/add-export/.hub.json')));
    assert.ok(!JSON.stringify(record).includes(TOKEN));
  });
});

describe('the same change from two worktrees', () => {
  const git = (cwd, ...args) => {
    const r = spawnSync('git', args, {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' },
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };

  // @scenario hub/api-contract :: Same change from two worktrees
  test('both worktrees name the change add-export, only the branch differs, and the Hub holds the later files', async () => {
    const main = project();
    addChange(main, 'add-export', { files: { 'clarifications.md': CLARIFY } });
    git(main, 'init', '-q', '-b', 'main');
    git(main, 'add', '-A');
    git(main, 'commit', '-q', '-m', 'add-export');
    const other = join(mkdtempSync(join(tmpdir(), 'sdd-kit-hub-worktree-')), 'export');
    git(main, 'worktree', 'add', '-q', '-b', 'feature/export', other);
    const store = hubWithStore(hub);

    const a = await hubCli(main, ['upload', '--change', 'add-export'], hubEnv(hub));
    const b = await hubCli(other, ['upload', '--change', 'add-export'], hubEnv(hub));
    assert.equal(a.status, 0, a.stderr);
    assert.equal(b.status, 0, b.stderr);

    const [first, second] = uploads(hub);
    assert.equal(first.path, '/api/v1/changes/add-export/upload');
    assert.equal(second.path, '/api/v1/changes/add-export/upload');
    assert.equal(first.json.branch, 'main');
    assert.equal(second.json.branch, 'feature/export');
    assert.deepEqual({ ...first.json, branch: null }, { ...second.json, branch: null });
    assert.equal(store.changes.get('add-export').branch, 'feature/export');
    assert.deepEqual(store.changes.get('add-export').files, second.json.files);
  });
});

describe('address and status from the command line', () => {
  // @scenario hub/tools :: Address of a change
  test('the url command answers the developer page address of an uploaded change', async () => {
    const root = project();
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });
    const url = 'https://hub.example.com/p/demo/changes/add-export';
    hub.on('GET', '/api/v1/changes/{change}', { json: { url, archived: false, links: [] } });

    const r = await hubCli(root, ['url', '--change', 'add-export'], hubEnv(hub));
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), `Hub address of add-export: ${url}`);
    assert.deepEqual(hub.requests.map((q) => `${q.method} ${q.path}`), ['GET /api/v1/changes/add-export']);
  });

  // @scenario hub/tools :: Address of a change never uploaded
  test('the url command uploads a change the Hub does not know, then answers its address', async () => {
    const root = project();
    const store = hubWithStore(hub);
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });

    const r = await hubCli(root, ['url', '--change', 'add-export', '--json'], hubEnv(hub));
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.deepEqual(out, { change: 'add-export', url: `${hub.url}/p/demo/changes/add-export`, uploaded: true });
    assert.deepEqual(hub.requests.slice(0, 2).map((q) => `${q.method} ${q.path}`), ['GET /api/v1/changes/add-export', 'POST /api/v1/changes/add-export/upload']);
    assert.ok(store.changes.has('add-export'));
  });

  // @scenario hub/tools :: Status of a change
  test('the status command names the open link with 5 questions sent and 3 answered', async () => {
    const root = project();
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });
    hub.on('GET', '/api/v1/changes/{change}', {
      json: { url: 'https://hub.example.com/c/add-export', archived: false, links: [{ label: 'Export formats', open: true, questions: [1, 2, 3, 4, 5], answered: [1, 2, 3] }] },
    });

    const r = await hubCli(root, ['status', '--change', 'add-export'], hubEnv(hub));
    assert.equal(r.status, 0, r.stderr);
    assert.equal(
      r.stdout.trim(),
      ['add-export in the Hub: https://hub.example.com/c/add-export', '- link "Export formats" (open): 5 questions sent, 3 answered', 'In all: 5 questions sent, 3 answered'].join('\n'),
    );
  });

  // @scenario hub/tools :: Status without links
  test('the status command says the change has no links, 0 sent and 0 answered', async () => {
    const root = project();
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });
    hub.on('GET', '/api/v1/changes/{change}', { json: { url: 'https://hub.example.com/c/add-export', archived: false, links: [] } });

    const r = await hubCli(root, ['status', '--change', 'add-export'], hubEnv(hub));
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), ['add-export in the Hub: https://hub.example.com/c/add-export', 'No links: 0 questions sent, 0 answered'].join('\n'));
  });

  // @scenario hub/tools :: Status with a closed link
  test('the status command lists the closed and the open link, 5 questions sent and 2 answered', async () => {
    const root = project();
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });
    hub.on('GET', '/api/v1/changes/{change}', {
      json: {
        url: 'https://hub.example.com/c/add-export',
        archived: false,
        links: [
          { label: 'Roles', open: false, questions: [1, 2], answered: [1, 2] },
          { label: 'Formats', open: true, questions: [3, 4, 5], answered: [] },
        ],
      },
    });

    const r = await hubCli(root, ['status', '--change', 'add-export', '--json'], hubEnv(hub));
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), {
      change: 'add-export',
      url: 'https://hub.example.com/c/add-export',
      archived: false,
      links: [
        { label: 'Roles', open: false, sent: 2, answered: 2 },
        { label: 'Formats', open: true, sent: 3, answered: 0 },
      ],
      sent: 5,
      answered: 2,
    });
    const text = await hubCli(root, ['status', '--change', 'add-export'], hubEnv(hub));
    assert.equal(
      text.stdout.trim(),
      [
        'add-export in the Hub: https://hub.example.com/c/add-export',
        '- link "Roles" (closed): 2 questions sent, 2 answered',
        '- link "Formats" (open): 3 questions sent, 0 answered',
        'In all: 5 questions sent, 2 answered',
      ].join('\n'),
    );
  });

  // @scenario hub/tools :: Change without clarifications
  test('uploading a lean change without clarifications.md is an error and sends nothing', async () => {
    const root = project();
    addChange(root, 'fix-typo', { schema: 'lean', files: { 'proposal.md': '# Proposal\n' } });

    const r = await hubCli(root, ['upload', '--change', 'fix-typo'], hubEnv(hub));
    assert.equal(r.status, 1);
    assert.equal(r.stderr.trim(), 'fix-typo has no questions to upload: it has no clarifications.md on a schema of the clarify family');
    assert.equal(r.stdout, '');
    assert.equal(hub.requests.length, 0);
  });

  // @scenario hub/tools :: Unknown change
  test('uploading an unknown change is an error naming it and sends nothing', async () => {
    const root = project();
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });

    const r = await hubCli(root, ['upload', '--change', 'no-such-change'], hubEnv(hub));
    assert.equal(r.status, 1);
    assert.equal(r.stderr.trim(), 'no-such-change is not found among the active changes');
    assert.equal(hub.requests.length, 0);
    const json = await hubCli(root, ['url', '--change', 'no-such-change', '--json'], hubEnv(hub));
    assert.equal(json.status, 1);
    assert.deepEqual(JSON.parse(json.stdout), { ok: false, error: 'no-such-change is not found among the active changes', kind: 'unknown-change' });
    assert.equal(hub.requests.length, 0);
  });

  test('every command answers that the Hub is not configured without the variables, and sends nothing', async () => {
    const root = project();
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });
    const env = { ...process.env, SDD_HUB_URL: hub.url };
    delete env.SDD_HUB_TOKEN;
    for (const args of [['upload'], ['url', '--change', 'add-export'], ['status', '--change', 'add-export']]) {
      const r = await hubCli(root, args, env);
      assert.equal(r.status, 1, args.join(' '));
      assert.equal(r.stderr.trim(), 'Hub is not configured: set SDD_HUB_URL and SDD_HUB_TOKEN');
    }
    assert.equal(hub.requests.length, 0);
  });

  test('a Hub error is reported without the token', async () => {
    const root = project();
    addChange(root, 'add-export', { files: { 'clarifications.md': CLARIFY } });
    hub.on('GET', '/api/v1/changes/{change}', { status: 401 });
    const r = await hubCli(root, ['status', '--change', 'add-export'], hubEnv(hub));
    assert.equal(r.status, 1);
    assert.equal(r.stderr.trim(), 'Hub rejected the token (SDD_HUB_TOKEN)');
    assert.ok(!r.stdout.includes(TOKEN) && !r.stderr.includes(TOKEN));
  });
});
