// Pull and settle of client answers (openspec/tooling/lib/hub-pull.mjs and the commands pull, settle and pending of
// openspec/tooling/bin/hub.mjs), against the fake Hub of tests/helpers/fake-hub.mjs. The library is called in the
// test process; hub.mjs and the answers-gate hook run as processes. Every test builds a temporary project with the
// change the scenario needs, in the current round format (stamped) or the earlier one (unstamped). No network.
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFakeHub, runProcess, refusedUrl } from './helpers/fake-hub.mjs';
import { hubConfig } from '../kit/openspec/tooling/lib/hub-client.mjs';
import { formatClientAnswer, pullAnswers, settleAnswer, pendingChanges, formatPull } from '../kit/openspec/tooling/lib/hub-pull.mjs';
import { uploadToHub } from '../kit/openspec/tooling/lib/hub-sync.mjs';
import { parseClarifications, roundStatus, isBlankAnswer } from '../kit/openspec/tooling/lib/clarifications.mjs';
import { writeLockEntry } from '../kit/openspec/tooling/lib/answers-lock.mjs';

// The developer's own Hub settings never reach a test or a process it starts.
for (const k of Object.keys(process.env)) if (k.startsWith('SDD_HUB_')) delete process.env[k];

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const HUB_BIN = join(REPO, 'kit', 'openspec', 'tooling', 'bin', 'hub.mjs');
const GATE = join(REPO, 'kit', 'openspec', 'tooling', 'hooks', 'answers-gate.mjs');
const KIT_VERSION = JSON.parse(readFileSync(join(REPO, 'kit', 'openspec', 'tooling', 'kit.json'), 'utf8')).kitVersion;
const TOKEN = 'tok-pull-5ecret';
const CHANGE = 'add-export';

/** The questions of the fixture: text, options and the `Recommended:` line of the current format. */
const QUESTIONS = {
  1: { text: 'Есть ли для этого изменения макеты интерфейса? (UI mockups)', options: [['A', 'Да'], ['B', 'Нет'], ['X', 'Other (please specify)']], recommended: 'B — экранов нет' },
  3: {
    text: 'Кто может выгружать отчёт?',
    options: [['A', 'Только бухгалтеры'], ['B', 'Все сотрудники'], ['C', 'Not yet defined'], ['X', 'Other (please specify)']],
    recommended: 'A — в отчёте цены',
  },
  4: { text: 'За какой период строится отчёт?', options: [['A', 'За месяц'], ['B', 'За произвольный период'], ['X', 'Other (please specify)']] },
  5: { text: 'Что делать с возвратами?', options: [['A', 'Показывать отдельно'], ['B', 'Не показывать'], ['X', 'Other (please specify)']] },
  6: { text: 'Кто согласует формат выгрузки?', options: [['A', 'Директор'], ['B', 'Бухгалтерия'], ['X', 'Other (please specify)']] },
  7: { text: 'Which formats does the export offer? (select all that apply)', options: [['A', 'CSV'], ['B', 'XLSX'], ['C', 'PDF'], ['X', 'Other (please specify)']] },
  8: { text: 'Строится ли файл на сервере?', options: [['A', 'Да'], ['B', 'Нет'], ['X', 'Other (please specify)']] },
};

/** One question block; `over` changes its text, options or recommendation in the file only. */
function block(n, answer, over = {}) {
  const q = { ...QUESTIONS[n], ...(over[n] ?? {}) };
  const lines = [`### Q${n}. ${q.text}`, 'Why this is asked: это решает правило выгрузки.', ...q.options.map(([l, t]) => `- ${l}. ${t}`)];
  if (q.recommended && !over.noRecommended) lines.push(`Recommended: ${q.recommended}`);
  lines.push('');
  lines.push(String(answer).includes('\n') ? `[Answer]:\n${answer}` : `[Answer]: ${answer}`.trimEnd());
  return lines.join('\n') + '\n';
}

/** clarifications.md of a change under the current planning rules: Main Q1, Q3–Q7, Technical Q8. */
function current(answers = {}, over = {}) {
  const a = { 1: 'B', 3: '', 4: '', 5: 'A', 6: '', 7: '', 8: 'A', ...answers };
  const main = [1, 3, 4, 5, 6, 7].map((n) => block(n, a[n], over)).join('\n');
  return `# Clarifications — ${CHANGE}\n\nDepth: medium\nAnswer mode: file\n\n## Sources\n\n- [desc] "Выгрузка отчёта о продажах"\n\n## Main round\n\n${main}\n## Technical round\n\n${block(8, a[8], over)}`;
}

/** clarifications.md of an unstamped change in the earlier format: Main Q1, Q3 with its summary, Specs Q4. */
function earlier(answers = {}, summary = 'Looks correct') {
  const a = { 1: 'B', 3: 'B (client)', 4: 'A', ...answers };
  const opts = { noRecommended: true };
  return `# Clarifications — ${CHANGE}\n\nDepth: Standard\n\n## Sources\n\n- [desc] "Выгрузка отчёта о продажах"\n\n## Main round\n\n${block(1, a[1], opts)}\n${block(3, a[3], opts)}\n### Summary confirmation — Main round\n\n- Отчёт выгружают все сотрудники [Q3]\n\n[Answer]: ${summary}\n\n## Specs round\n\n${block(4, a[4], opts)}`;
}

function write(root, rel, content) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), content);
}

/** A temporary project with one active change `add-export`. */
function project({ clar = current(), schema = 'clarify', stamp = KIT_VERSION, files = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-hub-pull-'));
  write(root, 'openspec/config.yaml', 'schema: spec-driven\n');
  write(root, `openspec/changes/${CHANGE}/.openspec.yaml`, `schema: ${schema}\ncreated: 2026-12-01\n${stamp ? `x-sdd-kit: ${stamp}\n` : ''}`);
  write(root, `openspec/changes/${CHANGE}/clarifications.md`, clar);
  for (const [rel, content] of Object.entries(files)) write(root, `openspec/changes/${CHANGE}/${rel}`, content);
  return root;
}

const clarPath = (root, change = CHANGE) => join(root, 'openspec', 'changes', change, 'clarifications.md');
const readClar = (root, change = CHANGE) => readFileSync(clarPath(root, change), 'utf8');
/** The `[Answer]:` line of question n in the file. */
function answerLine(root, n, change = CHANGE) {
  const lines = readClar(root, change).split('\n');
  const at = lines.findIndex((l) => l.startsWith(`### Q${n}.`));
  assert.ok(at >= 0, `Q${n} is in the file`);
  return lines.slice(at).find((l) => l.startsWith('[Answer]:'));
}

let ids = 0;
/** A client answer as the Hub returns it; `asked` defaults to the question as the fixture states it. */
function clientAnswer(question, choice, { synced = '', asked, answerId = `a-${++ids}` } = {}) {
  const q = QUESTIONS[question] ?? { text: 'Удалённый вопрос', options: [['A', 'Да'], ['B', 'Нет']] };
  return {
    question,
    answerId,
    choice: { letters: choice.letters, other: choice.other ?? null, note: choice.note ?? null },
    asked: asked ?? { text: q.text, options: q.options.map(([letter, text]) => ({ letter, text })) },
    synced,
  };
}

/**
 * Makes the fake Hub hold `answers` for the change as the contract says: the answers route lists the unpulled ones,
 * `pulled` takes those whose answerId is current, the pending route lists them per change, an upload is taken.
 */
function hubWithAnswers(hub, answers, change = CHANGE) {
  const state = { answers: [...answers] };
  hub.on('GET', '/api/v1/changes/{change}/answers', (req) => (req.params.change === change ? { json: { answers: state.answers } } : { status: 404, json: { error: 'unknown change' } }));
  hub.on('POST', '/api/v1/changes/{change}/answers/pulled', (req) => {
    for (const item of req.json.items) state.answers = state.answers.filter((a) => !(a.question === item.question && a.answerId === item.answerId));
    return { status: 204 };
  });
  hub.on('GET', '/api/v1/answers/pending', () => ({
    json: { changes: state.answers.length ? [{ change, questions: state.answers.map((a) => ({ number: a.question, answerId: a.answerId })) }] : [] },
  }));
  hub.on('POST', '/api/v1/changes/{change}/upload', (req) => ({ json: { url: `${hub.url}/p/demo/changes/${req.params.change}`, missing: [] } }));
  return state;
}

const pulledItems = (hub) => hub.calls('POST').filter((r) => r.path.endsWith('/answers/pulled')).flatMap((r) => r.json.items);
const uploads = (hub) => hub.calls('POST').filter((r) => r.path.endsWith('/upload'));

const hubEnv = (hub) => {
  const env = { ...process.env, SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN };
  delete env.SDD_HUB_TIME_SCALE;
  return env;
};
const hubCli = (root, args, env) => runProcess(process.execPath, [HUB_BIN, ...args], { cwd: root, env });

let hub;
let cfg;
before(async () => {
  hub = await startFakeHub();
  cfg = hubConfig({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN });
});
after(() => hub.close());
beforeEach(() => hub.reset());

describe('the pull writes client answers', () => {
  // @scenario hub/answers :: Single choice
  test('a blank question 3 gets `B (client)`, is listed as written and is marked pulled with that value', async () => {
    const root = project();
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] }, { answerId: 'a-q3' })]);

    const result = await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 3), '[Answer]: B (client)');
    assert.deepEqual(result.written.map((w) => w.question), [3]);
    assert.deepEqual(pulledItems(hub), [{ question: 3, answerId: 'a-q3', synced: 'B (client)' }]);
    assert.equal(uploads(hub).length, 1, 'the pull ends with an upload of the change');
  });

  // @scenario hub/answers :: Single choice
  test('the same in a change of the earlier round format', async () => {
    const root = project({ clar: earlier({ 3: '' }, ''), stamp: null });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] }, { answerId: 'a-q3' })]);
    const result = await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 3), '[Answer]: B (client)');
    assert.deepEqual(result.written.map((w) => w.question), [3]);
    assert.deepEqual(pulledItems(hub), [{ question: 3, answerId: 'a-q3', synced: 'B (client)' }]);
  });

  // @scenario hub/translation :: Answer to a translated question
  test('an answer to a question the client saw translated is written, without a conflict', async () => {
    const q = QUESTIONS[3];
    const why = 'это решает правило выгрузки.';
    const translation = {
      text: 'Hesabatı kim ixrac edə bilər?',
      why: 'bu, ixrac qaydasını müəyyən edir.',
      options: [['A', 'Yalnız mühasiblər'], ['B', 'Bütün əməkdaşlar'], ['C', 'Hələ müəyyən edilməyib'], ['X', 'Digər']].map(([letter, text]) => ({ letter, text })),
    };
    const source = createHash('sha256').update(JSON.stringify([q.text, why, q.options])).digest('hex');
    const root = project({ files: { 'translations/az.json': JSON.stringify({ language: 'az', questions: { 3: { source, ...translation } } }) } });
    const asked = { text: q.text, options: q.options.map(([letter, text]) => ({ letter, text })) };
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] }, { asked })]);
    const azCfg = hubConfig({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN, SDD_HUB_CLIENT_LANGUAGE: 'az' });
    await uploadToHub(azCfg, root, CHANGE);
    assert.deepEqual(uploads(hub)[0].json.questions.find((x) => x.number === 3).translation, translation);

    const result = await pullAnswers(azCfg, root, CHANGE);
    assert.equal(answerLine(root, 3), '[Answer]: B (client)');
    assert.deepEqual(result.written.map((w) => w.question), [3]);
    assert.deepEqual(result.conflicts, []);
    assert.doesNotMatch(formatPull(result), /conflict/i);
    // the upload after the pull still carries the translation: an answer is not part of the original
    const last = uploads(hub).at(-1).json;
    assert.equal(uploads(hub).length, 2);
    assert.deepEqual(last.questions.find((x) => x.number === 3).translation, translation);
  });

  // @scenario hub/answers :: Choice with a note
  test('a choice with a note reads `B — <note> (client)`', async () => {
    const root = project();
    hubWithAnswers(hub, [clientAnswer(4, { letters: ['B'], note: 'только за текущий год' })]);
    await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 4), '[Answer]: B — только за текущий год (client)');
  });

  // @scenario hub/answers :: Other with text
  test('Other with text reads `X — <text> (client)`', async () => {
    const root = project();
    hubWithAnswers(hub, [clientAnswer(6, { letters: ['X'], other: 'по согласованию с бухгалтерией' })]);
    await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 6), '[Answer]: X — по согласованию с бухгалтерией (client)');
  });

  // @scenario hub/answers :: Several choices
  test('two choices on a question that allows several read `A, C (client)`', async () => {
    const root = project();
    hubWithAnswers(hub, [clientAnswer(7, { letters: ['A', 'C'] })]);
    const result = await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 7), '[Answer]: A, C (client)');
    assert.deepEqual(result.written.map((w) => w.question), [7]);
  });

  test('several letters on a question that allows one are invalid', async () => {
    const root = project();
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['A', 'B'] })]);
    const result = await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 3), '[Answer]:');
    assert.deepEqual(result.invalid.map((i) => i.question), [3]);
  });

  // @scenario hub/answers :: Text with a line break
  test('line breaks of the client text become spaces', async () => {
    const root = project();
    hubWithAnswers(hub, [clientAnswer(6, { letters: ['X'], other: 'по согласованию\nс бухгалтерией' })]);
    await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 6), '[Answer]: X — по согласованию с бухгалтерией (client)');
    assert.equal(formatClientAnswer({ letters: ['B'], other: null, note: 'одна\r\n  вторая\n' }), 'B — одна вторая (client)');
  });

  test('an answer on continuation lines is replaced by one line; the rest of the file is kept', async () => {
    const before = current({ 5: 'A — показывать\nотдельной строкой' });
    const root = project({ clar: before });
    hubWithAnswers(hub, [clientAnswer(5, { letters: ['B'] }, { synced: 'A — показывать отдельной строкой' })]);
    const result = await pullAnswers(cfg, root, CHANGE);
    assert.deepEqual(result.written.map((w) => w.question), [5]);
    assert.equal(readClar(root), before.replace('[Answer]:\nA — показывать\nотдельной строкой', '[Answer]: B (client)'));
  });

  // @scenario hub/answers :: Nothing new
  test('with every answer pulled the result says so and clarifications.md is unchanged', async () => {
    const root = project();
    const before = readClar(root);
    hubWithAnswers(hub, []);
    const result = await pullAnswers(cfg, root, CHANGE);
    assert.match(formatPull(result), /No new client answers for add-export/);
    assert.equal(readClar(root), before);
    assert.deepEqual(pulledItems(hub), []);
  });

  // @scenario hub/answers :: Letter that is not an option
  test('a letter that is not an option is not written, is named invalid and stays unpulled', async () => {
    const root = project();
    const before = readClar(root);
    const state = hubWithAnswers(hub, [clientAnswer(3, { letters: ['F'] })]);
    const result = await pullAnswers(cfg, root, CHANGE);
    assert.equal(readClar(root), before);
    assert.deepEqual(result.invalid.map((i) => i.question), [3]);
    assert.match(formatPull(result), /Q3.*F is not an option/);
    assert.deepEqual(pulledItems(hub), []);
    assert.deepEqual(state.answers.map((a) => a.question), [3]);
  });

  // @scenario hub/answers :: Question no longer in the file
  test('an answer to a question gone from the file is named missing and stays unpulled', async () => {
    const root = project();
    const before = readClar(root);
    const state = hubWithAnswers(hub, [clientAnswer(9, { letters: ['A'] })]);
    const result = await pullAnswers(cfg, root, CHANGE);
    assert.equal(readClar(root), before);
    assert.deepEqual(result.missing.map((m) => m.question), [9]);
    assert.match(formatPull(result), /Q9.*missing from clarifications\.md/);
    assert.deepEqual(pulledItems(hub), []);
    assert.deepEqual(state.answers.map((a) => a.question), [9]);
  });
});

describe('three-way conflict detection', () => {
  // @scenario hub/answers :: Developer answered after sending
  test('an answer written after the question went on a link is kept and reported as a conflict', async () => {
    const root = project({ clar: current({ 3: 'A' }) });
    const state = hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] }, { synced: '' })]);
    const result = await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 3), '[Answer]: A');
    assert.equal(result.conflicts.length, 1);
    const [c] = result.conflicts;
    assert.equal(c.question, 3);
    assert.equal(c.repository, 'A');
    assert.equal(c.client, 'B (client)');
    assert.match(formatPull(result), /Q3.*repository: A.*client: B \(client\)/);
    assert.deepEqual(pulledItems(hub), []);
    assert.equal(state.answers.length, 1);
  });

  // @scenario hub/answers :: Answer unchanged since the last sync
  test('an answer still as last synced is replaced', async () => {
    const root = project({ clar: current({ 3: 'B (client)' }) });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['C'] }, { synced: 'B (client)' })]);
    await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 3), '[Answer]: C (client)');
  });

  // @scenario hub/answers :: Developer removed only the mark
  test('the synced value without its ` (client)` mark still counts as synced', async () => {
    const root = project({ clar: current({ 3: 'B' }) });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['C'] }, { synced: 'B (client)' })]);
    await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 3), '[Answer]: C (client)');
  });

  // @scenario hub/answers :: Developer already wrote the client's choice
  test('a repository answer equal to the client one stays and is marked pulled', async () => {
    const root = project({ clar: current({ 3: 'B' }) });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] }, { synced: '', answerId: 'a-same' })]);
    const result = await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 3), '[Answer]: B');
    assert.deepEqual(result.unchanged.map((u) => u.question), [3]);
    assert.deepEqual(pulledItems(hub), [{ question: 3, answerId: 'a-same', synced: 'B' }]);
  });

  // @scenario hub/answers :: Developer edited a pulled answer
  test('a pulled answer the developer changed is kept and reported as a conflict', async () => {
    const root = project({ clar: current({ 3: 'A' }) });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['C'] }, { synced: 'B (client)' })]);
    const result = await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 3), '[Answer]: A');
    assert.deepEqual(result.conflicts.map((c) => [c.question, c.repository, c.client]), [[3, 'A', 'C (client)']]);
    assert.deepEqual(pulledItems(hub), []);
  });
});

describe('a question changed after the client answered', () => {
  // @scenario hub/answers :: Options changed after the answer
  test('a changed option makes a conflict with both texts and the answer, and nothing is written', async () => {
    const changed = { 3: { options: [['A', 'Только бухгалтеры'], ['B', 'Бухгалтеры и администраторы'], ['C', 'Not yet defined'], ['X', 'Other (please specify)']] } };
    const root = project({ clar: current({}, changed) });
    const before = readClar(root);
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] })]);
    const result = await pullAnswers(cfg, root, CHANGE);
    assert.equal(readClar(root), before);
    assert.equal(result.conflicts.length, 1);
    const [c] = result.conflicts;
    assert.equal(c.question, 3);
    assert.equal(c.reason, 'text-changed');
    assert.equal(c.client, 'B (client)');
    assert.equal(c.asked.options.find((o) => o.letter === 'B').text, 'Все сотрудники');
    assert.equal(c.current.options.find((o) => o.letter === 'B').text, 'Бухгалтеры и администраторы');
    const text = formatPull(result);
    assert.ok(text.includes('Все сотрудники') && text.includes('Бухгалтеры и администраторы'), text);
    assert.deepEqual(pulledItems(hub), []);
  });

  test('a changed question line is a conflict too; spaces at the ends do not count', async () => {
    const root = project({ clar: current({}, { 3: { text: 'Кто может выгружать отчёт о продажах?' } }) });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] })]);
    const result = await pullAnswers(cfg, root, CHANGE);
    assert.deepEqual(result.conflicts.map((c) => c.reason), ['text-changed']);

    const spaced = project();
    hub.reset();
    const asked = { text: `  ${QUESTIONS[3].text} `, options: QUESTIONS[3].options.map(([letter, text]) => ({ letter, text: `${text}  ` })) };
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] }, { asked })]);
    await pullAnswers(cfg, spaced, CHANGE);
    assert.equal(answerLine(spaced, 3), '[Answer]: B (client)');
  });

  // @scenario hub/answers :: Only the recommendation changed
  test('a changed `Recommended:` line is no change of the question', async () => {
    const root = project({ clar: current({}, { 3: { recommended: 'B — так решил директор' } }) });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] })]);
    await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 3), '[Answer]: B (client)');
  });
});

describe('the developer settles a question the pull did not write', () => {
  // @scenario hub/answers :: Developer keeps the repository answer
  test('keeping the repository answer leaves the file and marks the answer pulled; a new pull and notice skip Q3', async () => {
    const root = project({ clar: current({ 3: 'A' }) });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] }, { answerId: 'a-c3' })]);
    const pulled = await pullAnswers(cfg, root, CHANGE);
    assert.deepEqual(pulled.conflicts.map((c) => c.question), [3]);
    const before = readClar(root);

    const settled = await settleAnswer(cfg, root, CHANGE, { question: 3, keep: 'repository' });
    assert.equal(settled.kept, 'repository');
    assert.equal(readClar(root), before);
    assert.deepEqual(pulledItems(hub), [{ question: 3, answerId: 'a-c3', synced: 'A' }]);

    const again = await pullAnswers(cfg, root, CHANGE);
    assert.deepEqual([...again.written, ...again.unchanged, ...again.conflicts, ...again.invalid, ...again.missing], []);
    const pending = await pendingChanges(cfg, root);
    assert.deepEqual(pending.changes, []);
  });

  // @scenario hub/answers :: Developer dismisses an invalid answer
  test('keeping the repository answer over an invalid one leaves the file and marks it pulled', async () => {
    const root = project();
    const before = readClar(root);
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['F'] }, { answerId: 'a-f' })]);
    await pullAnswers(cfg, root, CHANGE);

    const r = await hubCli(root, ['settle', '--change', CHANGE, '--question', '3', '--keep', 'repository'], hubEnv(hub));
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readClar(root), before);
    assert.deepEqual(pulledItems(hub), [{ question: 3, answerId: 'a-f', synced: '' }]);
  });

  test('taking an invalid client answer is refused', async () => {
    const root = project();
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['F'] })]);
    await assert.rejects(settleAnswer(cfg, root, CHANGE, { question: 3, keep: 'client' }), /F is not an option/);
    assert.deepEqual(pulledItems(hub), []);
  });

  // @scenario hub/answers :: Developer takes the client answer
  test('taking the client answer writes it as a pull does', async () => {
    const root = project({ clar: current({ 3: 'A' }) });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] }, { answerId: 'a-c3' })]);
    await pullAnswers(cfg, root, CHANGE);

    const settled = await settleAnswer(cfg, root, CHANGE, { question: 3, keep: 'client' });
    assert.equal(settled.kept, 'client');
    assert.equal(answerLine(root, 3), '[Answer]: B (client)');
    assert.deepEqual(pulledItems(hub), [{ question: 3, answerId: 'a-c3', synced: 'B (client)' }]);
  });
});

describe('rounds and confirmations after a pull', () => {
  // @scenario hub/answers :: Pull closes the Main round
  test('the last open question of the Main round pulled closes the round', async () => {
    const root = project({ clar: current({ 4: 'A', 6: 'B', 7: 'A, B' }) });
    const parse = () => parseClarifications(readClar(root), { newPlanning: true });
    assert.equal(roundStatus(parse(), 'Main').confirmed, false);
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] })]);
    await pullAnswers(cfg, root, CHANGE);
    const status = roundStatus(parse(), 'Main');
    assert.deepEqual(status.unanswered, []);
    assert.equal(status.confirmed, true);
  });

  // @scenario hub/answers :: Changed answer in a confirmed old round
  test('a changed answer in a round confirmed with `Looks correct` blanks its summary answer', async () => {
    const root = project({ clar: earlier(), stamp: null });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['C'] }, { synced: 'B (client)' })]);
    await pullAnswers(cfg, root, CHANGE);
    assert.equal(answerLine(root, 3), '[Answer]: C (client)');
    const status = roundStatus(parseClarifications(readClar(root)), 'Main');
    assert.ok(isBlankAnswer(status.summaryAnswer), `summary answer: ${status.summaryAnswer}`);
    assert.equal(status.confirmed, false);
    assert.match(readClar(root), /### Summary confirmation — Main round\n\n- Отчёт выгружают все сотрудники \[Q3\]\n\n\[Answer\]:\n\n## Specs round/);
  });

  test('a first answer into a blank question keeps the confirmation; a stamped change has none to reset', async () => {
    const old = project({ clar: earlier({ 3: '' }), stamp: null });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] })]);
    await pullAnswers(cfg, old, CHANGE);
    assert.equal(roundStatus(parseClarifications(readClar(old)), 'Main').summaryAnswer, 'Looks correct');

    hub.reset();
    const stamped = project({ clar: earlier(), stamp: KIT_VERSION });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['C'] }, { synced: 'B (client)' })]);
    await pullAnswers(cfg, stamped, CHANGE);
    assert.match(readClar(stamped), /\[Answer\]: Looks correct/);
  });

  // @scenario hub/answers :: Pulled answer differs from what an artifact was written from
  test('after a pull changes an answer the proposal was written from, answers-gate blocks the next artifact', async () => {
    const root = mkdtempSync(join(tmpdir(), 'sdd-kit-hub-pull-gate-'));
    cpSync(join(REPO, 'fixtures', 'projects', 'checks-good'), root, { recursive: true });
    cpSync(join(REPO, 'kit', 'openspec'), join(root, 'openspec'), { recursive: true });
    const change = 'add-sales-export';
    const dir = join(root, 'openspec', 'changes', change);
    writeFileSync(join(dir, '.openspec.yaml'), `schema: clarify\ncreated: 2026-12-01\nx-sdd-kit: ${KIT_VERSION}\n`);
    writeFileSync(join(dir, 'clarifications.md'), current({ 3: 'B (client)', 4: 'A', 6: 'B', 7: 'A, B' }).replaceAll(CHANGE, change));
    assert.ok(writeLockEntry(root, change, 'proposal'), 'the proposal was written from Q3 = B (client)');

    hubWithAnswers(hub, [clientAnswer(3, { letters: ['C'] }, { synced: 'B (client)' })], change);
    const result = await pullAnswers(cfg, root, change);
    assert.deepEqual(result.written.map((w) => w.question), [3]);
    assert.equal(answerLine(root, 3, change), '[Answer]: C (client)');

    const spec = join(dir, 'specs', 'inventory', 'sales-export', 'spec.md');
    const input = { session_id: 's', cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: spec, content: readFileSync(spec, 'utf8') } };
    const r = await runProcess(process.execPath, [GATE], { cwd: root, input: JSON.stringify(input), env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /specs of change "add-sales-export" cannot be written yet/);
    assert.match(r.stderr, /Q3 \(Main round\): proposal/);
  });
});

describe('one client answer per question', () => {
  // @scenario hub/api-contract :: Two answers for one question
  test('two client answers for one question write none and report a conflict naming both', async () => {
    const root = project();
    const before = readClar(root);
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['A'] }), clientAnswer(3, { letters: ['C'] })]);
    const result = await pullAnswers(cfg, root, CHANGE);
    assert.equal(readClar(root), before);
    assert.equal(result.conflicts.length, 1);
    const [c] = result.conflicts;
    assert.equal(c.question, 3);
    assert.equal(c.reason, 'several-answers');
    assert.deepEqual(c.answers, ['A (client)', 'C (client)']);
    assert.match(formatPull(result), /Q3.*A \(client\).*C \(client\)/);
    assert.deepEqual(pulledItems(hub), []);
  });
});

describe('pull, settle and pending from a terminal', () => {
  // @scenario hub/tools :: Pull from a terminal
  test('hub.mjs pull writes the answers and prints the written questions and conflicts', async () => {
    const root = project({ clar: current({ 4: 'A' }) });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] }), clientAnswer(4, { letters: ['B'] }, { synced: '' })]);
    const r = await hubCli(root, ['pull', '--change', CHANGE], hubEnv(hub));
    assert.equal(r.status, 0, r.stderr);
    assert.equal(answerLine(root, 3), '[Answer]: B (client)');
    assert.equal(answerLine(root, 4), '[Answer]: A');
    assert.match(r.stdout, /Written: Q3 = B \(client\)/);
    assert.match(r.stdout, /Conflict Q4.*repository: A.*client: B \(client\)/);
    assert.match(r.stdout, /settle --change add-export --question 4 --keep repository\|client/);
  });

  test('hub.mjs pull --json gives the same result as data', async () => {
    const root = project();
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] })]);
    const r = await hubCli(root, ['pull', '--change', CHANGE, '--json'], hubEnv(hub));
    assert.equal(r.status, 0, r.stderr);
    const json = JSON.parse(r.stdout);
    assert.deepEqual(json.written.map((w) => [w.question, w.value]), [[3, 'B (client)']]);
  });

  // @scenario hub/tools :: No file content in results
  test('neither the upload nor the pull result holds a line of a change file', async () => {
    const root = project({ clar: current({ 4: 'A' }), files: { 'proposal.md': '# Proposal\n\nВыгрузка отчёта о продажах для бухгалтерии.\n' } });
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] }), clientAnswer(4, { letters: ['B'] }), clientAnswer(6, { letters: ['F'] }), clientAnswer(9, { letters: ['A'] })]);
    const up = await hubCli(root, ['upload', '--change', CHANGE], hubEnv(hub));
    assert.equal(up.status, 0, up.stderr);
    const pull = await hubCli(root, ['pull', '--change', CHANGE], hubEnv(hub));
    assert.equal(pull.status, 0, pull.stderr);
    const fileLines = [readClar(root), readFileSync(join(root, 'openspec', 'changes', CHANGE, 'proposal.md'), 'utf8')]
      .flatMap((c) => c.split('\n'))
      .map((l) => l.trim())
      .filter((l) => l.length > 3);
    for (const out of [up.stdout, pull.stdout]) {
      for (const line of fileLines) assert.ok(!out.includes(line), `result holds the file line "${line}":\n${out}`);
    }
  });

  test('a settle without --keep repository|client is a usage error and sends nothing', async () => {
    const root = project();
    hubWithAnswers(hub, [clientAnswer(3, { letters: ['B'] })]);
    const r = await hubCli(root, ['settle', '--change', CHANGE, '--question', '3', '--keep', 'mine'], hubEnv(hub));
    assert.equal(r.status, 1);
    assert.match(r.stderr, /--keep repository\|client/);
    assert.equal(hub.requests.length, 0);
  });

  test('pending lists the unpulled answers of active changes only', async () => {
    const root = project();
    hub.on('GET', '/api/v1/answers/pending', {
      json: {
        changes: [
          { change: CHANGE, questions: [{ number: 3, answerId: 'a-1' }, { number: 5, answerId: 'a-2' }] },
          { change: 'add-import', questions: [{ number: 1, answerId: 'a-3' }] },
        ],
      },
    });
    const pending = await pendingChanges(cfg, root);
    assert.deepEqual(pending.changes, [{ change: CHANGE, questions: [{ number: 3, answerId: 'a-1' }, { number: 5, answerId: 'a-2' }] }]);
    const r = await hubCli(root, ['pending'], hubEnv(hub));
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /add-export: Q3, Q5/);
    assert.doesNotMatch(r.stdout, /add-import/);
  });

  test('a pull while the Hub is down changes no file', async () => {
    const root = project();
    const before = readClar(root);
    const env = { ...hubEnv(hub), SDD_HUB_URL: await refusedUrl() };
    const r = await hubCli(root, ['pull', '--change', CHANGE], env);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Hub could not be reached/);
    assert.equal(readClar(root), before);
  });
});
