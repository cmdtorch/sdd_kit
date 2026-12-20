// The change: matching the change name in tool inputs, the counted part, the other changes, the kit version and
// the stages (profiler/lib/change.mjs). Logs are built by tests/helpers/session-log.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sessionLog, toMs } from './helpers/session-log.mjs';
import { listSessionFiles, readSession } from '../profiler/lib/logs.mjs';
import { buildEvents } from '../profiler/lib/session.mjs';
import { classifyCommand } from '../profiler/lib/timeline.mjs';
import { gather } from '../profiler/profile.mjs';
import {
  changePattern,
  touchesChange,
  countedPart,
  changeSpans,
  otherChanges,
  kitVersion,
  stageEvents,
  stages,
  stageDurations,
  stageAt,
} from '../profiler/lib/change.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'profiler-change-'));
const T = (at) => toMs(at);
const MIN = 60_000;
const ROOT = '/home/dev/project';

let toolN = 0;
/** One model call with one tool call at `at`, and its result in the same second (a span that ends at a call ends
 * at its result). */
function tool(log, at, name, input, resultText = 'ok') {
  toolN += 1;
  const id = `t${toolN}`;
  return log.model(at, { tools: [{ id, name, input }] }).result(T(at), id, { text: resultText });
}
const edit = (log, at, path) => tool(log, at, 'Edit', { file_path: `${ROOT}/${path}`, old_string: 'a', new_string: 'b' });
const write = (log, at, path) => tool(log, at, 'Write', { file_path: `${ROOT}/${path}`, content: 'x' });
const read = (log, at, path) => tool(log, at, 'Read', { file_path: `${ROOT}/${path}` });
const bash = (log, at, command) => tool(log, at, 'Bash', { command });
const eventsOf = (log) => buildEvents(readSession(log.write(tmp())));

const PROFILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'profiler', 'profile.mjs');
/** Runs `profile.mjs report <args> --out <tmp>`; returns the process result and the parsed profile.json. */
function profileReport(args) {
  const out = tmp();
  const r = spawnSync(process.execPath, [PROFILE, 'report', ...args, '--out', out], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return { r, json: JSON.parse(readFileSync(join(out, 'profile.json'), 'utf8')) };
}

// --- Matching --------------------------------------------------------------------------------------------------

// @scenario profiler/session-report :: Sessions found by the change name
test('only the sessions whose tool inputs name the change folder are found', () => {
  const dir = tmp();
  const a = sessionLog({ id: 'sess-a' }).human('10:00');
  edit(a, '10:01', 'openspec/changes/add-export/proposal.md');
  a.write(dir);
  const b = sessionLog({ id: 'sess-b', project: 'project-b' }).human('11:00');
  write(b, '11:01', 'openspec/changes/add-export/specs/export/spec.md');
  b.write(dir);
  // the human text names add-export, so the quick text filter does not skip it; only its edits decide
  const c = sessionLog({ id: 'sess-c' }).human('12:00', 'do other before add-export');
  edit(c, '12:01', 'openspec/changes/other/proposal.md');
  c.write(dir);

  const found = listSessionFiles(dir)
    .map(readSession)
    .filter((s) => touchesChange(buildEvents(s), 'add-export'))
    .map((s) => s.id)
    .sort();
  assert.deepEqual(found, ['sess-a', 'sess-b']);

  // the report covers the two sessions, names their ids and does not count the third
  const { r, json } = profileReport(['--change', 'add-export', '--logs', dir]);
  assert.deepEqual(json.sessions.map((s) => s.id).sort(), ['sess-a', 'sess-b']);
  assert.match(r.stdout, /^- Sessions: 2$/m);
  assert.match(r.stdout, /\| sess-a \|/);
  assert.match(r.stdout, /\| sess-b \|/);
  assert.doesNotMatch(r.stdout, /sess-c/);
});

// @scenario profiler/session-report :: Archived folder counts
test('a read of the archived change folder touches the change', () => {
  const log = sessionLog().human('10:00');
  read(log, '10:01', 'openspec/changes/archive/2026-12-01-add-export/tasks.md');
  assert.equal(touchesChange(eventsOf(log), 'add-export'), true);
});

// @scenario profiler/session-report :: A command with the change name
test('a --change argument in a shell command touches the change', () => {
  const log = sessionLog().human('10:00');
  bash(log, '10:01', 'openspec status --change add-export --json');
  assert.equal(touchesChange(eventsOf(log), 'add-export'), true);
  for (const command of ['openspec status --change=add-export', 'openspec status --change "add-export"', "x --change 'add-export'"]) {
    assert.equal(changePattern('add-export').test(command), true, command);
  }
});

// @scenario profiler/session-report :: A longer change name is not a match
test('a longer change name that starts with the name is not a match', () => {
  const log = sessionLog().human('10:00');
  edit(log, '10:01', 'openspec/changes/add-export-v2/tasks.md');
  bash(log, '10:02', 'openspec status --change add-export-v2');
  assert.equal(touchesChange(eventsOf(log), 'add-export'), false);
  assert.equal(changePattern('add-export').test('openspec/changes/add-exports'), false);
  assert.equal(changePattern('add.export').test('openspec/changes/addxexport/'), false);
  assert.equal(changePattern('add-export').test('ls openspec/changes/add-export'), true);
});

test('a Skill call whose arguments name the change touches it', () => {
  const log = sessionLog().human('10:00');
  tool(log, '10:01', 'Skill', { skill: 'openspec-apply-change', args: 'add-export' });
  assert.equal(touchesChange(eventsOf(log), 'add-export'), true);
});

// @scenario profiler/session-report :: Text written into a file is not a mention
test('text written into a file that names the change does not touch it', () => {
  const log = sessionLog().human('10:00');
  tool(log, '10:01', 'Write', { file_path: `${ROOT}/docs/guide.md`, content: 'See openspec/changes/add-export/tasks.md' });
  tool(log, '10:02', 'Edit', {
    file_path: `${ROOT}/docs/guide.md`,
    old_string: 'openspec/changes/add-export/a',
    new_string: 'run --change add-export',
  });
  tool(log, '10:03', 'MultiEdit', {
    file_path: `${ROOT}/docs/guide.md`,
    edits: [{ old_string: 'x', new_string: 'openspec/changes/add-export/b' }],
  });
  tool(log, '10:04', 'NotebookEdit', { notebook_path: `${ROOT}/a.ipynb`, new_source: 'openspec/changes/add-export/' });
  const events = eventsOf(log);
  assert.equal(touchesChange(events, 'add-export'), false);
  assert.equal(countedPart(events, 'add-export'), null);

  read(log, '10:05', 'openspec/changes/add-export/proposal.md');
  assert.equal(touchesChange(eventsOf(log), 'add-export'), true);
});

test('text written into a file does not name another change inside the part', () => {
  const log = sessionLog().human('10:00');
  read(log, '10:01', 'openspec/changes/add-export/proposal.md');
  tool(log, '10:02', 'Write', {
    file_path: `${ROOT}/openspec/changes/add-export/specs/a/spec.md`,
    content: 'example: openspec/changes/other-change/',
  });
  read(log, '10:03', 'openspec/changes/add-export/tasks.md');
  const events = eventsOf(log);
  assert.deepEqual(otherChanges(events, 'add-export'), []);
});

// @scenario profiler/session-report :: Files and a change name
test('of two named files only the one that touches the change is covered', () => {
  const dir = tmp();
  const first = sessionLog({ id: 'first' }).human('10:00');
  edit(first, '10:01', 'openspec/changes/add-export/tasks.md');
  const second = sessionLog({ id: 'second' }).human('10:00');
  edit(second, '10:01', 'src/app.js');
  const files = [first.write(dir), second.write(dir)];
  const covered = files.map(readSession).filter((s) => touchesChange(buildEvents(s), 'add-export'));
  assert.deepEqual(covered.map((s) => s.id), ['first']);

  // the report on both files with --change covers only the first session
  const { r, json } = profileReport(['--change', 'add-export', ...files]);
  assert.equal(json.change, 'add-export');
  assert.deepEqual(json.sessions.map((s) => s.id), ['first']);
  assert.match(r.stdout, /^- Sessions: 1$/m);
  assert.match(r.stdout, /\| first \|/);
  assert.doesNotMatch(r.stdout, /second/);
});

// --- The counted part: the spans of the current change ------------------------------------------------------

const spanMs = (spans) => spans.reduce((sum, s) => sum + (s.end - s.start), 0);

test('the counted part ends where another change becomes current', () => {
  const log = sessionLog().human('09:00');
  edit(log, '09:00', 'openspec/changes/other/proposal.md');
  edit(log, '09:59', 'openspec/changes/other/tasks.md');
  edit(log, '10:00', 'openspec/changes/add-export/proposal.md');
  edit(log, '10:45', 'src/export.js');
  bash(log, '11:30', 'openspec validate --change add-export');
  edit(log, '12:00', 'openspec/changes/other/design.md');
  edit(log, '13:00', 'openspec/changes/other/tasks.md');
  const events = eventsOf(log);
  assert.deepEqual(changeSpans(events, 'add-export'), [{ start: T('10:00'), end: T('12:00'), endsAtCall: false }]);
  assert.deepEqual(countedPart(events, 'add-export'), { start: T('10:00'), end: T('12:00') });
  assert.deepEqual(otherChanges(events, 'add-export'), []);
});

test('a session that does not touch the change has no counted part', () => {
  const log = sessionLog().human('09:00');
  edit(log, '09:01', 'src/a.js');
  assert.equal(countedPart(eventsOf(log), 'add-export'), null);
  assert.deepEqual(changeSpans(eventsOf(log), 'add-export'), []);
});

test('the other changes current inside the counted part are named with their time', () => {
  const log = sessionLog().human('10:00');
  edit(log, '10:00', 'openspec/changes/add-export/tasks.md');
  read(log, '10:30', 'openspec/changes/other/design.md');
  bash(log, '10:40', 'openspec status --change third-one');
  read(log, '10:41', 'openspec/changes/archive/2026-01-01-old-one/tasks.md');
  read(log, '10:42', 'openspec/changes/archive/README.md');
  edit(log, '11:00', 'openspec/changes/add-export/tasks.md');
  read(log, '11:30', 'openspec/changes/late/tasks.md');
  const events = eventsOf(log);
  assert.deepEqual(changeSpans(events, 'add-export'), [
    { start: T('10:00'), end: T('10:30'), endsAtCall: false },
    { start: T('11:00'), end: T('11:30'), endsAtCall: false },
  ]);
  assert.deepEqual(otherChanges(events, 'add-export'), [
    { name: 'other', ms: 10 * MIN },
    { name: 'third-one', ms: 20 * MIN },
  ]);
});

// @scenario profiler/session-report :: Reading an archived change is not work on it
test('a read of another change archived folder does not switch the change', () => {
  const log = sessionLog().human('10:00');
  edit(log, '10:00', 'openspec/changes/add-export/tasks.md');
  read(log, '10:10', 'openspec/changes/archive/2026-12-01-other/design.md');
  edit(log, '10:40', 'openspec/changes/add-export/tasks.md');
  const events = eventsOf(log);
  assert.equal(spanMs(changeSpans(events, 'add-export')), 40 * MIN);
  assert.deepEqual(otherChanges(events, 'add-export'), []);

  // the profiled change's own archived folder names it
  const own = sessionLog().human('10:00');
  edit(own, '10:00', 'openspec/changes/other/tasks.md');
  read(own, '10:20', 'openspec/changes/archive/2026-12-01-add-export/design.md');
  read(own, '10:50', 'openspec/changes/archive/2026-12-01-add-export/tasks.md');
  assert.deepEqual(changeSpans(eventsOf(own), 'add-export'), [{ start: T('10:20'), end: T('10:50'), endsAtCall: true }]);
});

// @scenario profiler/session-report :: A call naming two changes keeps the current one
test('a call that names two changes keeps the current change', () => {
  const log = sessionLog().human('10:00');
  edit(log, '10:00', 'openspec/changes/add-export/tasks.md');
  bash(log, '10:20', 'ls openspec/changes/other openspec/changes/third');
  edit(log, '10:40', 'openspec/changes/add-export/tasks.md');
  const events = eventsOf(log);
  assert.equal(spanMs(changeSpans(events, 'add-export')), 40 * MIN);
  assert.deepEqual(otherChanges(events, 'add-export'), []);
});

// @scenario profiler/session-report :: Time after the last call is not counted
test('the last span ends at the last call that names the change', () => {
  const log = sessionLog().human('10:00');
  edit(log, '10:00', 'openspec/changes/add-export/tasks.md');
  edit(log, '10:30', 'openspec/changes/add-export/tasks.md');
  edit(log, '11:00', 'src/a.js');
  bash(log, '12:00', 'git status');
  assert.deepEqual(changeSpans(eventsOf(log), 'add-export'), [{ start: T('10:00'), end: T('10:30'), endsAtCall: true }]);
});

// @scenario profiler/session-report :: Subagent calls do not switch the change
test('a subagent call that names another change does not switch the change', () => {
  const log = sessionLog().human('10:00');
  edit(log, '10:00', 'openspec/changes/add-export/tasks.md');
  const agent = log.subagent({ id: 'a1' });
  agent.human('10:14', 'task');
  agent.model('10:15', { tools: [{ id: 'sa1', name: 'Read', input: { file_path: `${ROOT}/openspec/changes/other/tasks.md` } }] });
  agent.result('10:15:01', 'sa1');
  edit(log, '10:30', 'openspec/changes/add-export/tasks.md');
  const events = eventsOf(log);
  assert.equal(events.subagents.length, 1);
  assert.equal(spanMs(changeSpans(events, 'add-export')), 30 * MIN);
  assert.deepEqual(otherChanges(events, 'add-export'), []);
});

// @scenario profiler/session-report :: A subagent started by the last call counts
test('a subagent started by the last call that names the change counts until that call ends', () => {
  const logs = tmp();
  const log = sessionLog({ id: 's1' })
    .human('10:00:00', '/verify')
    .model('10:00:05', { id: 'm1', tools: [{ id: 'k1', name: 'Skill', input: { skill: 'openspec-verify-change', args: 'add-export' } }] })
    .result('10:00:06', 'k1')
    .model('10:00:10', {
      id: 'm2',
      tools: [{ id: 'v-call', name: 'Agent', input: { subagent_type: 'change-verifier', description: 'verify', prompt: 'Verify openspec/changes/add-export' } }],
    })
    .result('10:30:00', 'v-call')
    .model('10:30:10', { id: 'm3', usage: { output: 500 } });
  log
    .subagent({ id: 'v1', type: 'change-verifier', description: 'verify', toolUseId: 'v-call' })
    .human('10:00:11', 'task')
    .model('10:29:50', { id: 'sm1', usage: { cacheRead: 500_000, output: 20_000 } });
  log.write(logs);

  const r = gather({ change: 'add-export', logs });
  const elapsed = T('10:30:00') - T('10:00:05'); // 29 min 55 s
  assert.equal(r.sessions.length, 1);
  assert.equal(r.sessions[0].elapsedMs, elapsed);
  assert.equal(r.elapsedMs, elapsed);
  assert.equal(r.sessions[0].subagents, 1);
  assert.deepEqual(
    r.subagents.map((s) => ({ id: s.id, type: s.type, tokens: s.tokens })),
    [{ id: 'v1', type: 'change-verifier', tokens: { input: 2, cacheRead: 500_000, cacheWrite: 0, output: 20_000 } }],
  );
  // the main calls m1 and m2 (2 input and 10 output each) and the subagent; m3 after the span is not counted
  assert.deepEqual(r.tokens.total, { input: 6, cacheRead: 500_000, cacheWrite: 0, output: 20_020 });
});

// --- Kit version -----------------------------------------------------------------------------------------------

// @scenario profiler/session-report :: Kit version
test('the kit version comes from a read of the change .openspec.yaml', () => {
  const log = sessionLog().human('10:00');
  tool(log, '10:02', 'Read', { file_path: `${ROOT}/openspec/changes/other/.openspec.yaml` }, '1\tx-sdd-kit: 0.9.0\n');
  tool(
    log,
    '10:03',
    'Read',
    { file_path: `${ROOT}/openspec/changes/add-export/.openspec.yaml` },
    '     1\tschema: clarify\n     2\tcreated: 2026-12-19\n     3\tx-sdd-kit: 0.11.0\n',
  );
  const session = readSession(log.write(tmp()));
  assert.equal(kitVersion(session, 'add-export'), '0.11.0');
  assert.equal(kitVersion(session.records, 'add-export'), '0.11.0');
  assert.equal(kitVersion(session, 'missing'), null);
});

test('no read of the .openspec.yaml gives no kit version', () => {
  const log = sessionLog().human('10:00');
  read(log, '10:01', 'openspec/changes/add-export/tasks.md');
  assert.equal(kitVersion(readSession(log.write(tmp())), 'add-export'), null);
});

// --- Stages ----------------------------------------------------------------------------------------------------

const C = 'openspec/changes/add-export';
const durations = (log, name = 'add-export') => {
  const events = eventsOf(log);
  const part = countedPart(events, name);
  return stageDurations(stages([events], name, [part]));
};

// @scenario profiler/session-report :: Stage durations
test('every stage lasts until the next stage starts', () => {
  const log = sessionLog().human('10:00');
  write(log, '10:00', `${C}/clarifications.md`);
  write(log, '10:30', `${C}/proposal.md`);
  write(log, '11:00', `${C}/specs/export/spec.md`);
  write(log, '11:30', `${C}/tasks.md`);
  edit(log, '12:00', 'src/export.js');
  bash(log, '14:00', `git mv ${C} openspec/changes/archive/2026-01-01-add-export`);
  assert.deepEqual(durations(log), { questions: 60 * MIN, specs: 30 * MIN, tasks: 30 * MIN, apply: 120 * MIN, archive: 0 });
});

// @scenario profiler/session-report :: Time before the first stage
test('the time before the first stage is start', () => {
  const log = sessionLog().human('09:40');
  read(log, '09:40', `${C}/clarifications.md`);
  write(log, '10:00', `${C}/clarifications.md`);
  write(log, '10:10', `${C}/proposal.md`);
  const d = durations(log);
  assert.equal(d.start, 20 * MIN);
  assert.equal(d.questions, 10 * MIN);
  const events = eventsOf(log);
  const list = stages([events], 'add-export', [countedPart(events, 'add-export')]);
  assert.deepEqual(list.map((s) => s.stage), ['start', 'questions']);
  assert.equal(stageAt(list, T('09:50')), 'start');
  assert.equal(stageAt(list, T('10:05')), 'questions');
});

// @scenario profiler/session-report :: A stage that did not happen
test('a stage that did not happen is absent and its time stays in the stage before', () => {
  const log = sessionLog().human('10:00');
  write(log, '10:00', `${C}/tasks.md`);
  tool(log, '10:30', 'Edit', { file_path: `${ROOT}/${C}/tasks.md`, old_string: '- [ ] 1.1 a', new_string: '- [x] 1.1 a' });
  tool(log, '12:00', 'Skill', { skill: 'openspec-verify-change', args: 'add-export' });
  tool(log, '12:30', 'Skill', { skill: 'openspec-archive-change', args: 'add-export' });
  assert.deepEqual(durations(log), { tasks: 30 * MIN, apply: 90 * MIN, verify: 30 * MIN, archive: 0 });
});

// @scenario profiler/session-report :: Events out of order
test('an event before the stage before it started starts no stage', () => {
  const log = sessionLog().human('11:00');
  edit(log, '11:00', `${C}/design.md`);
  bash(log, '12:00', 'node openspec/tooling/bin/e2e-run.mjs --change add-export');
  write(log, '13:00', `${C}/specs/export/spec.md`);
  write(log, '14:00', `${C}/tasks.md`);
  edit(log, '14:30', 'src/export.js');
  bash(log, '15:00', 'node openspec/tooling/bin/e2e-run.mjs --change add-export');
  edit(log, '15:30', `${C}/tasks.md`);
  const events = eventsOf(log);
  const list = stages([events], 'add-export', [countedPart(events, 'add-export')]);
  assert.deepEqual(
    list.map((s) => [s.stage, s.start, s.end]),
    [
      ['start', T('11:00'), T('13:00')],
      ['specs', T('13:00'), T('14:00')],
      ['tasks', T('14:00'), T('14:30')],
      ['apply', T('14:30'), T('15:00')],
      ['e2e', T('15:00'), T('15:30')],
    ],
  );
});

test('an E2E run before apply starts no E2E stage at all', () => {
  const log = sessionLog().human('11:00');
  bash(log, '11:00', 'node openspec/tooling/bin/e2e-run.mjs --change add-export');
  write(log, '12:00', `${C}/tasks.md`);
  edit(log, '12:30', 'src/export.js');
  edit(log, '13:00', `${C}/tasks.md`);
  assert.deepEqual(durations(log), { start: 60 * MIN, tasks: 30 * MIN, apply: 30 * MIN });
});

// @scenario profiler/session-report :: A Playwright run starts no stage
test('a Playwright run starts no E2E stage and belongs to the apply stage', () => {
  const log = sessionLog().human('11:00');
  write(log, '11:00', `${C}/tasks.md`);
  edit(log, '12:00', 'src/export.js');
  bash(log, '13:00', 'npx playwright test');
  edit(log, '14:00', `${C}/tasks.md`);
  const events = eventsOf(log);
  const list = stages([events], 'add-export', [countedPart(events, 'add-export')]);
  assert.deepEqual(list.map((s) => s.stage), ['tasks', 'apply']);
  assert.equal(classifyCommand('npx playwright test'), 'e2e');
  assert.equal(stageAt(list, T('13:00')), 'apply');
  assert.ok(!stageEvents(events, 'add-export').some((s) => s.stage === 'e2e'));
});

// @scenario profiler/session-report :: Verify stage
test('a change-verifier subagent call starts verify', () => {
  const log = sessionLog().human('14:00');
  write(log, '14:00', `${C}/tasks.md`);
  edit(log, '14:30', 'src/export.js');
  tool(log, '15:00', 'Agent', { subagent_type: 'change-verifier', description: 'Verify add-export', prompt: 'verify' });
  bash(log, '15:20', 'openspec archive add-export --yes');
  read(log, '15:25', 'openspec/changes/archive/2026-01-01-add-export/tasks.md');
  const d = durations(log);
  assert.equal(d.verify, 20 * MIN);
  assert.equal(d.archive, 5 * MIN);
});

// @scenario profiler/session-report :: What starts verify and archive
test('the verify and archive skills start their stages before the other signs', () => {
  const log = sessionLog().human('14:00');
  write(log, '14:00', `${C}/tasks.md`);
  edit(log, '14:30', 'src/export.js');
  tool(log, '14:40', 'Agent', { subagent_type: 'change-verifier', description: 'early check', prompt: 'x' });
  tool(log, '15:00', 'Skill', { skill: 'openspec-verify-change', args: 'add-export' });
  read(log, '15:10', 'openspec/changes/archive/2025-01-01-add-export/tasks.md');
  tool(log, '15:30', 'Skill', { skill: 'openspec-archive-change', args: 'add-export' });
  bash(log, '15:40', 'openspec archive add-export --yes');
  const events = eventsOf(log);
  const list = stages([events], 'add-export', [countedPart(events, 'add-export')]);
  const startOf = (stage) => list.find((s) => s.stage === stage)?.start;
  assert.equal(startOf('verify'), T('15:00'));
  assert.equal(startOf('archive'), T('15:30'));

  // without the skills: the change-verifier call starts verify, the first archived-folder mention starts archive
  const plain = sessionLog().human('14:00');
  write(plain, '14:00', `${C}/tasks.md`);
  edit(plain, '14:30', 'src/export.js');
  tool(plain, '15:00', 'Agent', { subagent_type: 'change-verifier', description: 'check', prompt: 'x' });
  read(plain, '15:10', 'openspec/changes/archive/2025-01-01-add-export/tasks.md');
  bash(plain, '15:20', 'openspec archive add-export --yes');
  const e2 = eventsOf(plain);
  const l2 = stages([e2], 'add-export', [countedPart(e2, 'add-export')]);
  assert.equal(l2.find((s) => s.stage === 'verify').start, T('15:00'));
  assert.equal(l2.find((s) => s.stage === 'archive').start, T('15:10'));

  // an `openspec archive` command alone starts archive too
  const cmd = sessionLog().human('14:00');
  write(cmd, '14:00', `${C}/tasks.md`);
  bash(cmd, '15:20', 'openspec archive add-export --yes');
  read(cmd, '15:30', 'openspec/changes/archive/2025-01-01-add-export/tasks.md');
  const e3 = eventsOf(cmd);
  const l3 = stages([e3], 'add-export', [countedPart(e3, 'add-export')]);
  assert.equal(l3.find((s) => s.stage === 'archive').start, T('15:20'));
});

test('stage events are found in subagent tool calls and stages span several sessions', () => {
  const main = sessionLog({ id: 'm1' }).human('10:00');
  write(main, '10:00', `${C}/tasks.md`);
  main.model('10:10', { tools: [{ id: 'ag1', name: 'Agent', input: { subagent_type: 'task-implementer', prompt: 'x' } }] });
  const agent = main.subagent({ id: 'a1', type: 'task-implementer', toolUseId: 'ag1' });
  agent.human('10:10', 'task');
  edit(agent, '10:20', 'src/export.js');
  main.result('10:40', 'ag1');
  edit(main, '10:50', `${C}/tasks.md`);
  const e1 = eventsOf(main);
  assert.equal(stageEvents(e1, 'add-export').some((e) => e.stage === 'apply' && e.time === T('10:20')), true);

  const second = sessionLog({ id: 'm2' }).human('12:00');
  read(second, '12:00', `${C}/tasks.md`);
  tool(second, '12:30', 'Skill', { skill: 'openspec-archive-change', args: 'add-export' });
  const e2 = eventsOf(second);
  const list = stages([e1, e2], 'add-export', [countedPart(e1, 'add-export'), countedPart(e2, 'add-export')]);
  assert.deepEqual(stageDurations(list), { tasks: 20 * MIN, apply: 30 * MIN + 30 * MIN, archive: 0 });
});
