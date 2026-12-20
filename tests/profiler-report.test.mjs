// The report command (`node profiler/profile.mjs report`) run as a child process on synthetic logs built by
// tests/helpers/session-log.mjs, and the check that the profiler is not part of the installed kit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sessionLog, toMs } from './helpers/session-log.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROFILE = join(REPO, 'profiler', 'profile.mjs');
const ROOT = '/home/dev/project';
const MIN = 60_000;

const tmp = (prefix = 'profiler-report-') => mkdtempSync(join(tmpdir(), prefix));

/** Runs the profiler with `args`; `env` is added to the environment (CLAUDE_CONFIG_DIR is removed unless set). */
function profile(args, env = {}) {
  const base = { ...process.env };
  delete base.CLAUDE_CONFIG_DIR;
  return spawnSync(process.execPath, [PROFILE, ...args], { encoding: 'utf8', env: { ...base, ...env } });
}

let toolN = 0;
/** One model call with one tool call at `at`, and its result `ms` later. */
function tool(log, at, name, input, { ms = 1000, text = 'ok', usage, isError = false } = {}) {
  toolN += 1;
  const id = `t${toolN}`;
  return log.model(at, { tools: [{ id, name, input }], usage }).result(toMs(at) + ms, id, { text, isError });
}
// an edit gets its result in the same second, so a span that ends at an edit naming the change ends at its time
const edit = (log, at, path) => tool(log, at, 'Edit', { file_path: `${ROOT}/${path}`, old_string: 'a', new_string: 'b' }, { ms: 0 });
const bash = (log, at, command, opts) => tool(log, at, 'Bash', { command }, opts);

/** A session that works on `change` from 10:00 to 11:00 (human at 09:59, edits at 10:00 and 11:00). */
function changeSession(id, change = 'add-export', { project = 'project-a', cwd = null } = {}) {
  const log = sessionLog({ id, project, cwd }).human('09:59', 'please add the export');
  edit(log, '10:00', `openspec/changes/${change}/proposal.md`);
  bash(log, '10:30', 'npm test', { ms: 2 * MIN });
  edit(log, '11:00', `openspec/changes/${change}/tasks.md`);
  log.model('11:00:10', { usage: { output: 50 } });
  return log;
}

const readJson = (dir) => JSON.parse(readFileSync(join(dir, 'profile.json'), 'utf8'));

// @scenario profiler/session-report :: Successful run
test('report prints the report of the change and exits 0', () => {
  const logs = tmp();
  changeSession('sess-ok').write(logs);
  const r = profile(['report', '--change', 'add-export', '--logs', logs]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /add-export/);
  assert.match(r.stdout, /sess-ok/);
  assert.match(r.stdout, /## Kinds of time/);
  assert.match(r.stdout, /60\.0 min/); // the counted part, 10:00 to 11:00
});

// @scenario profiler/session-report :: Nothing to profile
test('report without a change name and without files exits 1', () => {
  const r = profile(['report']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /change name/);
  assert.match(r.stderr, /session files/);
});

// @scenario profiler/session-report :: Unknown option
test('an unknown option exits 1 and names the option', () => {
  const r = profile(['report', '--change', 'add-export', '--verbose']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /--verbose/);
});

test('an unknown sub-command exits 1 and names it', () => {
  const r = profile(['frobnicate']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /frobnicate/);
});

// @scenario profiler/session-report :: Missing logs folder
test('a logs folder that does not exist exits 1 and names the folder', () => {
  const missing = join(tmp(), 'no-such-logs');
  const r = profile(['report', '--change', 'add-export', '--logs', missing]);
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes(missing), r.stderr);
});

// @scenario profiler/session-report :: No session found
test('no session of the change exits 1 and names the change and the logs folder', () => {
  const logs = tmp();
  changeSession('sess-other', 'other').write(logs);
  const r = profile(['report', '--change', 'missing-change', '--logs', logs]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /missing-change/);
  assert.ok(r.stderr.includes(logs), r.stderr);
});

// @scenario profiler/session-report :: Default logs folder
test('without --logs the logs folder is $CLAUDE_CONFIG_DIR/projects', () => {
  const config = tmp();
  changeSession('sess-default').write(join(config, 'projects'));
  const r = profile(['report', '--change', 'add-export'], { CLAUDE_CONFIG_DIR: config });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /sess-default/);
});

// @scenario profiler/session-report :: Project folders as symbolic links
test('a logs folder whose project folder is a symbolic link covers its session and reads its subagents', () => {
  const real = tmp();
  const log = changeSession('sess-linked');
  const agent = log.subagent({ id: 'a1', type: 'task-implementer', description: 'Group 1' });
  agent.human('10:10', 'task text').model('10:12', { usage: { output: 30 } });
  log.write(real);
  const logs = tmp();
  symlinkSync(join(real, 'project-a'), join(logs, 'project-a'), 'dir');
  symlinkSync(join(real, 'no-such-project'), join(logs, 'broken-link'), 'dir'); // a broken link is skipped
  const out = join(tmp(), 'out');
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /sess-linked/);
  const json = readJson(out);
  assert.deepEqual(json.sessions.map((s) => s.id), ['sess-linked']);
  assert.deepEqual(json.subagents.map((s) => s.id), ['a1']);
});

// @scenario profiler/session-report :: A project's own test command
test('--test-command makes a project command a test run; without it the command is not one', () => {
  const logs = tmp();
  const log = sessionLog({ id: 'sess-mise' }).human('09:59', 'please add the export');
  edit(log, '10:00', 'openspec/changes/add-export/proposal.md');
  bash(log, '10:30', 'mise run fe:integration integration/a.spec.ts', { ms: 2 * MIN });
  edit(log, '11:00', 'openspec/changes/add-export/tasks.md');
  log.model('11:00:10', { usage: { output: 50 } });
  log.write(logs);

  const withOut = join(tmp(), 'with');
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', withOut, '--test-command', 'mise run fe:integration']);
  assert.equal(r.status, 0, r.stderr);
  const withJson = readJson(withOut);
  assert.equal(withJson.tests.test.count, 1);
  assert.ok(withJson.time.tests >= 2 * MIN, JSON.stringify(withJson.time));
  assert.deepEqual(withJson.thresholds.testCommands, ['mise run fe:integration']);

  const plainOut = join(tmp(), 'plain');
  const p = profile(['report', '--change', 'add-export', '--logs', logs, '--out', plainOut]);
  assert.equal(p.status, 0, p.stderr);
  const plainJson = readJson(plainOut);
  assert.equal(plainJson.tests.test.count, 0);
  assert.equal(plainJson.time.tests, 0);
  assert.deepEqual(plainJson.thresholds.testCommands, []);
});

test('--test-command is repeatable and needs a value', () => {
  const logs = tmp();
  const log = sessionLog({ id: 'sess-two-cmds' }).human('09:59', 'please add the export');
  edit(log, '10:00', 'openspec/changes/add-export/proposal.md');
  bash(log, '10:20', 'mise run fe:integration integration/a.spec.ts');
  bash(log, '10:30', 'bin/check-all');
  edit(log, '11:00', 'openspec/changes/add-export/tasks.md');
  log.write(logs);
  const out = join(tmp(), 'out');
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out,
    '--test-command', 'mise run fe:integration', '--test-command=bin/check-all']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readJson(out).tests.test.count, 2);

  const missing = profile(['report', '--change', 'add-export', '--logs', logs, '--test-command']);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /--test-command/);
});

// @scenario profiler/session-report :: Two named files
test('two named files without a change are covered whole, with no stages and a null change', () => {
  const logs = tmp();
  const a = sessionLog({ id: 'sess-one' }).human('09:00');
  bash(a, '09:10', 'git status');
  a.model('09:30', { usage: { output: 20 } }); // 09:00 to 09:30
  const b = sessionLog({ id: 'sess-two', project: 'project-b' }).human('14:00');
  edit(b, '14:05', 'src/a.js');
  b.model('14:15', { usage: { output: 20 } }); // 14:00 to 14:15
  const out = join(tmp(), 'out');
  const r = profile(['report', '--out', out, a.write(logs), b.write(logs)]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /sess-one/);
  assert.match(r.stdout, /sess-two/);
  assert.doesNotMatch(r.stdout, /## Stages/);
  const json = readJson(out);
  assert.equal(json.change, null);
  assert.equal(json.elapsedMs, 45 * MIN);
  assert.deepEqual(json.sessions.map((s) => s.id).sort(), ['sess-one', 'sess-two']);
  assert.deepEqual(json.stages, []);
});

// @scenario profiler/session-report :: Unreadable named file
test('a named file that does not exist exits 1 and names the file', () => {
  const missing = join(tmp(), 'gone.jsonl');
  const r = profile(['report', missing]);
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes(missing), r.stderr);
});

// @scenario profiler/session-report :: Invalid threshold
test('--break-after 0 or soon exits 1 and names --break-after', () => {
  const logs = tmp();
  changeSession('sess-th').write(logs);
  for (const value of ['0', 'soon', '-5']) {
    const r = profile(['report', '--change', 'add-export', '--logs', logs, '--break-after', value]);
    assert.equal(r.status, 1, value);
    assert.match(r.stderr, /--break-after/, value);
  }
  const ok = profile(['report', '--change', 'add-export', '--logs', logs, '--break-after', '60']);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /Break threshold: 60 min/);
});

// @scenario profiler/session-report :: Changed threshold
test('with --break-after 60 a 45-minute pause is waiting and the report says the threshold is 60 minutes', () => {
  const logs = tmp();
  const log = sessionLog({ id: 'sess-pause' }).human('09:59', 'please add the export');
  edit(log, '10:00', 'openspec/changes/add-export/proposal.md');
  log.model('10:05'); // the agent's last answer
  log.human('10:50', 'go on'); // 45 minutes later
  edit(log, '11:00', 'openspec/changes/add-export/tasks.md');
  log.write(logs);

  const out = tmp();
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--break-after', '60', '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^- Break threshold: 60 min /m);
  assert.doesNotMatch(r.stdout, /Break threshold: 30 min/);
  const json = readJson(out);
  assert.equal(json.thresholds.breakAfterMinutes, 60);
  assert.equal(json.thresholds.breakAfterMs, 60 * MIN);
  assert.equal(json.time.waiting, 45 * MIN);
  assert.equal(json.time.breaks, 0);

  // the default threshold makes the same pause a break
  const out30 = tmp();
  assert.equal(profile(['report', '--change', 'add-export', '--logs', logs, '--out', out30]).status, 0);
  const json30 = readJson(out30);
  assert.equal(json30.thresholds.breakAfterMinutes, 30);
  assert.equal(json30.time.breaks, 45 * MIN);
  assert.equal(json30.time.waiting, 0);
});

// @scenario profiler/session-report :: Output folder
test('--out creates the folder and writes report.md and profile.json with format 2 and the change', () => {
  const logs = tmp();
  changeSession('sess-out').write(logs);
  const out = join(tmp(), 'a', 'b', 'out');
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(out, 'report.md')));
  const json = readJson(out);
  assert.equal(json.format, 2);
  assert.equal(json.change, 'add-export');
  assert.equal(json.elapsedMs, 60 * MIN);
  assert.equal(readFileSync(join(out, 'report.md'), 'utf8'), r.stdout);
  for (const key of ['thresholds', 'sessions', 'time', 'stages', 'tokens', 'subagents', 'hooks', 'tests', 'waste', 'top', 'unrecognised']) {
    assert.ok(key in json, key);
  }
  assert.equal(json.thresholds.breakAfterMs, 30 * MIN);
  assert.equal(json.tests.test.count, 1);
  assert.equal(Object.values(json.time).reduce((a, b) => a + b, 0), 60 * MIN);
});

// @scenario profiler/session-report :: Existing files overwritten
test('--out overwrites the report.md of an earlier run', () => {
  const logs = tmp();
  changeSession('sess-new').write(logs);
  const out = tmp();
  writeFileSync(join(out, 'report.md'), '# Session profile: other-change\nold report\n');
  writeFileSync(join(out, 'profile.json'), '{"format":1,"change":"other-change"}\n');
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const report = readFileSync(join(out, 'report.md'), 'utf8');
  assert.match(report, /add-export/);
  assert.doesNotMatch(report, /old report|other-change/);
  assert.equal(readJson(out).change, 'add-export');
});

// @scenario profiler/session-report :: Kit version not found
test('the kit version is null when no .openspec.yaml of the change is read and the working folder has none', () => {
  const logs = tmp();
  const project = tmp('profiler-project-'); // an empty project folder: no .openspec.yaml on disk
  changeSession('sess-nokit', 'add-export', { cwd: project }).write(logs);
  const out = tmp();
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readJson(out).kitVersion, null);

  const withKit = tmp();
  const log = changeSession('sess-kit');
  tool(log, '10:10', 'Read', { file_path: `${ROOT}/openspec/changes/add-export/.openspec.yaml` }, { text: 'schema: clarify\nx-sdd-kit: 0.11.0\n' });
  log.write(withKit);
  const out2 = tmp();
  assert.equal(profile(['report', '--change', 'add-export', '--logs', withKit, '--out', out2]).status, 0);
  assert.equal(readJson(out2).kitVersion, '0.11.0');
});

// --- The part of a session that belongs to the change ---------------------------------------------------------

/** Runs the report of `change` on `logs` with --out and returns the parsed profile.json. */
function reportJson(logs, change = 'add-export') {
  const out = tmp();
  const r = profile(['report', '--change', change, '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  return readJson(out);
}
const kindsSum = (json) => Object.values(json.time).reduce((a, b) => a + b, 0);

// @scenario profiler/session-report :: A session with two changes
test('a session with two changes counts the change from its first call to the switch to the other', () => {
  const logs = tmp();
  const log = sessionLog({ id: 'sess-two' }).human('08:59', 'go');
  edit(log, '09:00', 'openspec/changes/other/proposal.md');
  edit(log, '10:00', 'openspec/changes/add-export/proposal.md');
  bash(log, '10:30', 'npm test', { ms: 2 * MIN });
  edit(log, '11:30', 'openspec/changes/add-export/tasks.md');
  edit(log, '12:00', 'openspec/changes/other/design.md');
  bash(log, '12:30', 'npm test', { ms: 2 * MIN });
  edit(log, '13:00', 'openspec/changes/other/tasks.md');
  log.write(logs);
  const json = reportJson(logs);
  assert.equal(json.elapsedMs, 120 * MIN);
  assert.equal(json.sessions[0].elapsedMs, 120 * MIN);
  assert.equal(kindsSum(json), 120 * MIN);
  assert.deepEqual(json.sessions[0].otherChanges, []);
  assert.equal(json.tests.test.count, 1); // the run of 12:30 belongs to the other change
});

// @scenario profiler/session-report :: Another change inside the part
test('another change inside the part is left out and named with its minutes', () => {
  const logs = tmp();
  const log = sessionLog({ id: 'sess-inside' }).human('09:59', 'go');
  edit(log, '10:00', 'openspec/changes/add-export/proposal.md');
  bash(log, '10:10', 'npm test', { ms: 2 * MIN });
  edit(log, '10:30', 'openspec/changes/other/proposal.md');
  bash(log, '10:40', 'npm test', { ms: 2 * MIN });
  tool(log, '10:45', 'Agent', { subagent_type: 'general-purpose', prompt: 'x' }, { ms: 5 * MIN });
  log.subagent({ id: 'a-other', toolUseId: `t${toolN}` }).human('10:45:01', 'task').model('10:46', { usage: { output: 70 } });
  edit(log, '11:00', 'openspec/changes/add-export/tasks.md');
  edit(log, '11:10', 'src/a.js');
  log.write(logs);
  const out = tmp();
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const json = readJson(out);
  assert.equal(json.elapsedMs, 30 * MIN);
  assert.equal(json.sessions[0].elapsedMs, 30 * MIN);
  assert.equal(kindsSum(json), 30 * MIN);
  assert.deepEqual(json.sessions[0].otherChanges, [{ name: 'other', ms: 30 * MIN }]);
  const row = r.stdout.split('\n').find((line) => line.startsWith('| sess-inside |'));
  assert.ok(row && row.includes('other (30.0 min)'), row);
  assert.equal(json.sessions[0].subagents, 0);
  assert.equal(json.subagents.length, 0);
  assert.equal(json.tests.test.count, 1);

});

// @scenario profiler/session-report :: Two changes share a session
test('two changes that share a session never count the same moment', () => {
  const logs = tmp();
  const log = sessionLog({ id: 'sess-share' }).human('09:59', 'go');
  edit(log, '10:00', 'openspec/changes/add-export/proposal.md');
  edit(log, '10:30', 'openspec/changes/add-import/proposal.md');
  edit(log, '11:00', 'openspec/changes/add-export/tasks.md');
  edit(log, '11:30', 'openspec/changes/add-import/tasks.md');
  log.write(logs);
  const exp = reportJson(logs, 'add-export');
  const imp = reportJson(logs, 'add-import');
  assert.equal(exp.elapsedMs, 60 * MIN);
  assert.equal(imp.elapsedMs, 30 * MIN);
  assert.ok(exp.elapsedMs + imp.elapsedMs <= 90 * MIN);
  assert.deepEqual(exp.sessions[0].otherChanges.map((o) => o.name), ['add-import']);
  assert.deepEqual(imp.sessions[0].otherChanges.map((o) => o.name), ['add-export']);
});

// --- One session in two files ---------------------------------------------------------------------------------

/**
 * The session `s1` of add-export written twice into one logs folder: `app/s1.jsonl` (10:00 to 11:00, with a record
 * without uuid) and `app-2/s1.jsonl`, the same records plus two more (an edit naming the change at 11:10 and its
 * result). With `subagent`, both copies hold the subagent `v1` of 100 000 tokens, started at 10:20.
 * @returns {{ logs: string, first: string, second: string }} the logs folder and the two session files
 */
function twoCopies({ subagent = false } = {}) {
  const logs = tmp();
  const log = changeSession('s1', 'add-export', { project: 'app' });
  log.record({ type: 'last-prompt', lastPrompt: 'please add the export', sessionId: 's1' }); // no uuid
  if (subagent) {
    tool(log, '10:20', 'Agent', { subagent_type: 'task-implementer', description: 'Group 1', prompt: 'x' }, { ms: 5 * MIN });
    log
      .subagent({ id: 'v1', type: 'task-implementer', description: 'Group 1', toolUseId: `t${toolN}` })
      .human('10:20:01', 'task')
      .model('10:21', { id: 'sv1', usage: { input: 0, cacheRead: 90_000, output: 10_000 } });
  }
  const first = log.write(logs);
  edit(log, '11:10', 'openspec/changes/add-export/tasks.md');
  log.project = 'app-2';
  const second = log.write(logs);
  return { logs, first, second };
}

/** The lines of a session file. */
const lineCount = (file) => readFileSync(file, 'utf8').split('\n').filter(Boolean).length;

// @scenario profiler/session-report :: The same session in two project folders
test('a session file found in two project folders is read as one session', () => {
  const { logs, first, second } = twoCopies();
  assert.equal(lineCount(first), 9);
  assert.equal(lineCount(second), 11);

  // the longer file alone: 10:00 to 11:10; five main model calls (2 input, 10 output each, 50 more at 11:00:10)
  const alone = tmp();
  mkdirSync(join(alone, 'app-2'));
  cpSync(second, join(alone, 'app-2', 's1.jsonl'));
  const single = reportJson(alone);
  assert.equal(single.elapsedMs, 70 * MIN);
  assert.deepEqual(single.tokens.total, { input: 10, cacheRead: 0, cacheWrite: 0, output: 90 });

  const out = tmp();
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const json = readJson(out);
  assert.deepEqual(json.sessions.map((s) => s.id), ['s1']);
  assert.match(r.stdout, /^- Sessions: 1$/m);
  assert.equal(json.sessions[0].elapsedMs, 70 * MIN);
  assert.equal(json.elapsedMs, 70 * MIN);
  assert.deepEqual(json.sessions[0].tokens, { input: 10, cacheRead: 0, cacheWrite: 0, output: 90 });
  assert.deepEqual(json.tokens.total, { input: 10, cacheRead: 0, cacheWrite: 0, output: 90 });
  // every record once, the one without uuid included: the 11 lines of the longer file, not 20
  assert.deepEqual(json.unrecognised, { count: 0, total: 11, share: 0 });

  // the same two files named on the command line are one session too
  const named = tmp();
  const n = profile(['report', '--change', 'add-export', '--out', named, first, second]);
  assert.equal(n.status, 0, n.stderr);
  const namedJson = readJson(named);
  assert.deepEqual(namedJson.sessions.map((s) => s.id), ['s1']);
  assert.equal(namedJson.elapsedMs, 70 * MIN);
  assert.deepEqual(namedJson.tokens.total, { input: 10, cacheRead: 0, cacheWrite: 0, output: 90 });
  assert.deepEqual(namedJson.unrecognised, { count: 0, total: 11, share: 0 });
});

// @scenario profiler/session-report :: Subagents of both copies count once
test('the same subagent in both copies of a session is listed and counted once', () => {
  const { logs } = twoCopies({ subagent: true });
  // each copy holds the subagent v1
  for (const project of ['app', 'app-2']) {
    const file = join(logs, project, 's1', 'subagents', 'agent-v1.jsonl');
    assert.ok(existsSync(file), `${file} is missing`);
  }
  const json = reportJson(logs);
  assert.deepEqual(json.sessions.map((s) => s.id), ['s1']);
  assert.equal(json.sessions[0].subagents, 1);
  assert.deepEqual(
    json.subagents.map((s) => ({ id: s.id, type: s.type, tokens: s.tokens })),
    [{ id: 'v1', type: 'task-implementer', tokens: { input: 0, cacheRead: 90_000, cacheWrite: 0, output: 10_000 } }],
  );
  // the main calls (12 input, 100 output with the Agent call) and the subagent's 100 000 tokens once
  assert.deepEqual(json.tokens.total, { input: 12, cacheRead: 90_000, cacheWrite: 0, output: 10_100 });
});

// --- Test time by stage --------------------------------------------------------------------------------------

/**
 * The logs of a change with questions from 09:00, specs from 09:30, tasks from 09:45 and an apply stage of 120
 * minutes (10:00 to 12:00): the main session runs `npm test` for 12 minutes, and a subagent inside an `Agent` call
 * runs `node --test tests/a.test.mjs` for 6 minutes.
 */
function stageLogs() {
  const logs = tmp();
  const log = sessionLog({ id: 'sess-stages' }).human('08:59', 'go');
  edit(log, '09:00', 'openspec/changes/add-export/proposal.md');
  tool(log, '09:30', 'Write', { file_path: `${ROOT}/openspec/changes/add-export/specs/export/spec.md`, content: 'x' });
  tool(log, '09:45', 'Write', { file_path: `${ROOT}/openspec/changes/add-export/tasks.md`, content: '- [ ] 1.1 x' });
  edit(log, '10:00', 'src/export.js');
  bash(log, '10:10', 'npm test', { ms: 12 * MIN });
  tool(log, '10:30', 'Agent', { subagent_type: 'task-implementer', description: 'Group 1', prompt: 'x' }, { ms: 20 * MIN });
  const agent = log.subagent({ id: 'a-stage', type: 'task-implementer', description: 'Group 1', toolUseId: `t${toolN}` });
  agent.human('10:30:01', 'task');
  bash(agent, '10:35', 'node --test tests/a.test.mjs', { ms: 6 * MIN });
  tool(log, '12:00', 'Edit', { file_path: `${ROOT}/openspec/changes/add-export/tasks.md`, old_string: '- [ ] 1.1', new_string: '- [x] 1.1' }, { ms: 0 });
  log.write(logs);
  return logs;
}

/** The cells of the Markdown table row that starts with `first`, or null. */
function rowOf(markdown, section, first) {
  const part = markdown.split(`## ${section}\n`)[1]?.split('\n## ')[0] ?? '';
  const line = part.split('\n').find((l) => l.startsWith(`| ${first} |`));
  return line ? line.slice(1, -1).split(' | ').map((c) => c.trim()) : null;
}

// @scenario profiler/session-report :: Test time of the apply stage
test('the apply row of the test time by stage counts the main and the subagent run', () => {
  const logs = stageLogs();
  const out = tmp();
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const json = readJson(out);
  const apply = json.testStages.find((s) => s.stage === 'apply');
  assert.deepEqual(apply, { stage: 'apply', ms: 120 * MIN, testRuns: 2, e2eRuns: 0, testAndE2eMs: 18 * MIN });
  assert.deepEqual(rowOf(r.stdout, 'Test time by stage', 'apply'), ['apply', '2', '0', '18.0 min', '15 %']);

  // the lines beside the kinds of time: 12 min in the kinds, 6 min inside the subagent, 18 of 180 min in all
  assert.equal(json.time.tests, 12 * MIN);
  assert.deepEqual(json.testTime, { subagentTestMs: 6 * MIN, subagentE2eMs: 0, testAndE2eMs: 18 * MIN });
  assert.match(r.stdout, /^- Tests inside subagents: 6\.0 min$/m);
  assert.match(r.stdout, /^- E2E inside subagents: 0\.0 min$/m);
  assert.match(r.stdout, /^- Test and E2E time in all: 18\.0 min, 10 % of the elapsed time$/m);

  // the "Test runs" section: the main run is the full suite, the subagent run one file
  assert.equal(json.testRuns.test.scopes['full suite'].count, 1);
  assert.equal(json.testRuns.test.scopes['one file'].count, 1);
  assert.equal(json.testRuns.test.scopes['one file'].ms, 6 * MIN);
  assert.deepEqual(rowOf(r.stdout, 'Test runs', 'one file'), ['one file', '1', '6.0 min', '0', '0.0 min']);
});

// @scenario profiler/session-report :: A stage without runs
test('a stage without runs shows no runs and no minutes', () => {
  const logs = stageLogs();
  const out = tmp();
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const specs = readJson(out).testStages.find((s) => s.stage === 'specs');
  assert.deepEqual(specs, { stage: 'specs', ms: 15 * MIN, testRuns: 0, e2eRuns: 0, testAndE2eMs: 0 });
  assert.deepEqual(rowOf(r.stdout, 'Test time by stage', 'specs'), ['specs', '0', '0', '0.0 min', '0 %']);
});

// @scenario profiler/session-report :: Test run inside a subagent
test('a report counts a 3-minute test run inside a subagent as one test run of 3 minutes', () => {
  const logs = tmp();
  const log = sessionLog({ id: 'sess-sub-run' }).human('09:59', 'go');
  edit(log, '10:00', 'openspec/changes/add-export/proposal.md');
  tool(log, '10:05', 'Agent', { subagent_type: 'task-implementer', description: 'Group 1', prompt: 'x' }, { ms: 10 * MIN });
  const agent = log.subagent({ id: 'a-run', type: 'task-implementer', description: 'Group 1', toolUseId: `t${toolN}` });
  agent.human('10:05:01', 'task');
  bash(agent, '10:06', 'npm test', { ms: 3 * MIN });
  edit(log, '10:30', 'openspec/changes/add-export/tasks.md');
  log.write(logs);
  const out = tmp();
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const json = readJson(out);
  assert.deepEqual([json.tests.test.count, json.tests.test.ms], [1, 3 * MIN]);
  assert.deepEqual([json.tests.e2e.count, json.tests.e2e.ms], [0, 0]);
  assert.deepEqual(rowOf(r.stdout, 'Test and E2E runs', 'test runs'), ['test runs', '1', '3.0 min']);
  assert.deepEqual(rowOf(r.stdout, 'Test runs', 'full suite'), ['full suite', '1', '3.0 min', '0', '0.0 min']);
});

test('the rows of the "Test runs" section and json.testRuns hold the failed, rerun, narrowed and red counts', () => {
  const logs = tmp();
  const log = sessionLog({ id: 'sess-reruns' }).human('09:59', 'go');
  edit(log, '10:00', 'openspec/changes/add-export/proposal.md');
  const fail = { isError: true, text: '1 failing', ms: MIN };
  const pass = { ms: MIN };
  bash(log, '10:01', 'npm test', fail); // failed, not red (the write before is no test file)
  edit(log, '10:02', 'src/a.mjs');
  bash(log, '10:03', 'npm test', fail); // failed, a rerun after a failure, same scope
  edit(log, '10:04', 'src/b.mjs');
  bash(log, '10:05', 'node --test tests/a.test.mjs', fail); // failed, a rerun after a failure, narrowed
  bash(log, '10:06', 'node --test tests/a.test.mjs', pass); // a rerun without a write
  bash(log, '10:07', 'node --test tests/a.test.mjs', pass); // a rerun without a write
  bash(log, '10:08', 'node --test tests/a.test.mjs', fail); // a rerun without a write, failed
  // a subagent: one E2E run that fails after a write to a test file only, so it is red
  tool(log, '10:10', 'Agent', { subagent_type: 'task-implementer', description: 'Group 1', prompt: 'x' }, { ms: 10 * MIN });
  const agent = log.subagent({ id: 'a-e2e', type: 'task-implementer', description: 'Group 1', toolUseId: `t${toolN}` });
  agent.human('10:10:01', 'task');
  edit(agent, '10:11', 'e2e/export.spec.ts');
  bash(agent, '10:12', 'node openspec/tooling/bin/e2e-run.mjs --change add-export', fail);
  edit(log, '10:30', 'openspec/changes/add-export/tasks.md');
  log.write(logs);
  const out = tmp();
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const json = readJson(out);
  const numbers = (k) => [k.failed, k.rerunsWithoutWrite, k.rerunsAfterFailure, k.narrowed, k.red];
  assert.deepEqual(numbers(json.testRuns.test), [4, 3, 2, 1, 0]);
  assert.deepEqual(numbers(json.testRuns.e2e), [1, 0, 0, 0, 1]);
  const cells = (first) => rowOf(r.stdout, 'Test runs', first)?.slice(0, 3);
  assert.deepEqual(cells('failed runs'), ['failed runs', '4', '1']);
  assert.deepEqual(cells('reruns without a write'), ['reruns without a write', '3', '0']);
  assert.deepEqual(cells('reruns after a failure'), ['reruns after a failure', '2', '0']);
  assert.deepEqual(cells('of these narrowed'), ['of these narrowed', '1', '0']);
  assert.deepEqual(cells('red runs'), ['red runs', '0', '1']);
  assert.deepEqual(rowOf(r.stdout, 'Test runs', 'full suite'), ['full suite', '2', '2.0 min', '1', '1.0 min']);
  assert.deepEqual(rowOf(r.stdout, 'Test runs', 'one file'), ['one file', '4', '4.0 min', '0', '0.0 min']);
});

// --- Hook blocks ------------------------------------------------------------------------------------------------

/** A session of the change with one `Bash` call whose error result has the text `hookText`. */
function hookResultLogs(id, hookText) {
  const logs = tmp();
  const log = sessionLog({ id }).human('09:59', 'go');
  edit(log, '10:00', 'openspec/changes/add-export/proposal.md');
  bash(log, '10:10', 'git status', { isError: true, text: hookText });
  edit(log, '10:30', 'openspec/changes/add-export/tasks.md');
  log.write(logs);
  return logs;
}

// @scenario profiler/session-report :: A block seen in a tool result
test('a hook error in a tool result counts as a block and is listed with the first line of its message', () => {
  const logs = hookResultLogs('sess-hookres', 'PreToolUse:Bash hook error: [node "h/test-run-guard.mjs"]: sdd-kit test-run-guard: no duration\nWrite the duration first');
  const out = tmp();
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const jsonText = readFileSync(join(out, 'profile.json'), 'utf8');
  const json = JSON.parse(jsonText);
  assert.equal(json.hooks.find((h) => h.name === 'PreToolUse:Bash')?.blocked, 1);
  assert.deepEqual(json.hookBlocks, [{ hookName: 'PreToolUse:Bash', message: 'sdd-kit test-run-guard: no duration', count: 1 }]);
  assert.deepEqual(rowOf(r.stdout, 'Hook blocks', 'PreToolUse:Bash'), ['PreToolUse:Bash', 'sdd-kit test-run-guard: no duration', '1']);
  for (const text of [r.stdout, readFileSync(join(out, 'report.md'), 'utf8'), jsonText]) {
    assert.ok(!text.includes('Write the duration first'));
  }
});

// @scenario profiler/session-report :: Hook block message masked and cut
test('a hook block message is masked and cut to 120 characters in both outputs', () => {
  const message = 'SDD_HUB_TOKEN=t0k3n ' + 'y'.repeat(280);
  assert.equal(message.length, 300);
  const logs = hookResultLogs('sess-hookmask', `PreToolUse:Bash hook error: [node g.mjs]: ${message}`);
  const out = tmp();
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const expected = 'SDD_HUB_TOKEN=*** ' + 'y'.repeat(102) + '…';
  const jsonText = readFileSync(join(out, 'profile.json'), 'utf8');
  assert.equal(JSON.parse(jsonText).hookBlocks[0].message, expected);
  for (const text of [r.stdout, readFileSync(join(out, 'report.md'), 'utf8'), jsonText]) {
    assert.ok(text.includes(expected));
    assert.ok(!text.includes('t0k3n'));
    assert.ok(!text.includes('y'.repeat(103)));
  }
});

// --- Kit version from the change folder -------------------------------------------------------------------------

/** A project folder holding `.openspec.yaml` with `x-sdd-kit: version` at `rel` (under openspec/changes/). */
function projectWith(rel, version) {
  const project = tmp('profiler-project-');
  const dir = join(project, 'openspec', 'changes', rel);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, '.openspec.yaml'), `schema: lean\ncreated: 2026-12-01\nx-sdd-kit: ${version}\n`);
  return project;
}

// @scenario profiler/session-report :: Kit version from the active folder
test('the kit version is read from the active change folder under the sessions\' working folder', () => {
  const logs = tmp();
  changeSession('sess-disk', 'add-export', { cwd: projectWith('add-export', '0.12.0') }).write(logs);
  const out = tmp();
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readJson(out).kitVersion, '0.12.0');
  assert.match(r.stdout, /^- Kit version: 0\.12\.0$/m);
});

// @scenario profiler/session-report :: Kit version from the archived folder
test('the kit version is read from the archived change folder when there is no active one', () => {
  const logs = tmp();
  changeSession('sess-archived', 'add-export', { cwd: projectWith('archive/2026-12-01-add-export', '0.11.0') }).write(logs);
  assert.equal(reportJson(logs).kitVersion, '0.11.0');
});

// @scenario profiler/session-report :: The log wins
test('a kit version read in a session log wins over the file on disk', () => {
  const logs = tmp();
  const log = changeSession('sess-both', 'add-export', { cwd: projectWith('add-export', '0.12.0') });
  tool(log, '10:10', 'Read', { file_path: `${ROOT}/openspec/changes/add-export/.openspec.yaml` }, { text: 'schema: clarify\nx-sdd-kit: 0.11.0\n' });
  log.write(logs);
  assert.equal(reportJson(logs).kitVersion, '0.11.0');
});

// @scenario profiler/session-report :: Prompt text left out
test('no prompt, answer or tool result text reaches the report or the JSON result', () => {
  const logs = tmp();
  const log = sessionLog({ id: 'sess-secret' }).human('09:59', 'the client password is hunter2');
  edit(log, '10:00', 'openspec/changes/add-export/proposal.md');
  tool(log, '10:05', 'Agent', { subagent_type: 'task-implementer', description: 'Group 1', prompt: 'use hunter2 to log in' }, { ms: 5 * MIN, text: 'done with hunter2' });
  tool(log, '10:20', 'Read', { file_path: `${ROOT}/docs/a.md` }, { text: 'file content hunter2' });
  bash(log, '10:30', 'curl -H "Authorization: Bearer hunter2xyz" https://x', { text: 'hunter2' });
  edit(log, '11:00', 'openspec/changes/add-export/tasks.md');
  const agent = log.subagent({ id: 'a1', type: 'task-implementer', description: 'Group 1', toolUseId: 't-agent' });
  agent.human('10:05:01', 'secret task hunter2').model('10:06', { usage: { cacheRead: 21000 } });
  const out = tmp();
  log.write(logs);
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stdout, /hunter2/);
  assert.doesNotMatch(readFileSync(join(out, 'report.md'), 'utf8'), /hunter2/);
  assert.doesNotMatch(readFileSync(join(out, 'profile.json'), 'utf8'), /hunter2/);
  assert.match(r.stdout, /task-implementer/);
});

// @scenario profiler/session-report :: Bearer header
// @scenario profiler/session-report :: Named variable and option
// @scenario profiler/session-report :: Password in a URL
// @scenario profiler/session-report :: Secret at the cut
// @scenario profiler/session-report :: Known key prefix
// @scenario profiler/session-report :: Long command cut
test('secrets are masked and long commands cut in stdout, report.md and profile.json', () => {
  // the command of "Secret at the cut": 200 characters, characters 110 to 130 are the URL password
  const head = 'https://user:';
  const password = 'Q7W9V3N5L2K8J4H6G1F0'; // 20 characters, none in the rest of the command
  const cut0 = 'echo ' + 'a'.repeat(110 - 6 - head.length) + ' ' + head + password + '@example.com ';
  const cutCommand = cut0 + 'b'.repeat(200 - cut0.length);
  assert.equal(cutCommand.length, 200);
  assert.equal(cutCommand.slice(110, 130), password);
  const longCommand = 'x'.repeat(300);

  const logs = tmp();
  const log = sessionLog({ id: 'sess-mask' }).human('09:59', 'please add the export');
  edit(log, '10:00', 'openspec/changes/add-export/proposal.md');
  bash(log, '10:01', 'curl -H "Authorization: Bearer abc123def456" https://x', { ms: 10_000 });
  bash(log, '10:02', 'SDD_HUB_TOKEN=t0k3n node a.mjs', { ms: 11_000 });
  bash(log, '10:03', 'SDD_HUB_TOKEN=t0k3n npm test', { ms: 60_000 }); // a test run
  bash(log, '10:05', 'SDD_HUB_TOKEN=t0k3n npm test', { ms: 50_000 }); // a repeated test run (waste)
  log.model('10:07', { tools: [{ id: 't-mysql', name: 'Bash', input: { command: 'mysql --password=pa55 db' } }] })
    .result(toMs('10:07') + 12_000, 't-mysql', { isError: true, text: 'access denied' }); // a failed call
  bash(log, '10:08', 'git clone https://user:pa55w0rd@example.com/r.git', { ms: 13_000 });
  bash(log, '10:09', cutCommand, { ms: 14_000 });
  bash(log, '10:10', 'echo ghp_A1b2C3d4E5f6', { ms: 15_000 });
  bash(log, '10:11', longCommand, { ms: 16_000 });
  edit(log, '10:30', 'openspec/changes/add-export/tasks.md');
  log.model('10:30:10', { usage: { output: 50 } });
  log.write(logs);

  const out = tmp();
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  const report = readFileSync(join(out, 'report.md'), 'utf8');
  const jsonText = readFileSync(join(out, 'profile.json'), 'utf8');
  const json = JSON.parse(jsonText);

  // the commands reach the JSON result where they belong: test runs, waste examples and the top list
  assert.deepEqual(json.tests.runs.map((x) => x.label), ['SDD_HUB_TOKEN=*** npm test', 'SDD_HUB_TOKEN=*** npm test']);
  assert.deepEqual(json.waste.repeatedTests.examples.map((x) => x.label), ['SDD_HUB_TOKEN=*** npm test']);
  assert.deepEqual(json.waste.failedCalls.examples.map((x) => x.label), ['mysql --password=*** db']);
  const cutLabel = shortCommandOf(cutCommand);
  const topLabels = json.top.byTime.map((x) => x.label);
  for (const label of [
    'curl -H "Authorization: Bearer ***" https://x',
    'SDD_HUB_TOKEN=*** node a.mjs',
    'SDD_HUB_TOKEN=*** npm test',
    'mysql --password=*** db',
    'git clone https://user:***@example.com/r.git',
    'echo ***',
    cutLabel,
    'x'.repeat(120) + '…',
  ]) {
    assert.ok(topLabels.includes(label), `top list lacks ${label}: ${JSON.stringify(topLabels)}`);
    assert.ok(report.includes(label), `report.md lacks ${label}`);
    assert.ok(r.stdout.includes(label), `stdout lacks ${label}`);
  }
  assert.equal(json.thresholds.commandChars, 120);

  // the cut command: the URL head stays, no character of the password is in its label
  assert.ok(cutLabel.endsWith('…') && Array.from(cutLabel).length === 121, cutLabel);
  assert.ok(cutLabel.includes(`${head}***@`), cutLabel);
  const reportCut = report.split('\n').flatMap((line) => line.split(' | ')).filter((c) => c.startsWith('echo aaaa'));
  assert.ok(reportCut.length > 0, 'the cut command is in report.md');
  for (const shown of [cutLabel, ...reportCut]) {
    for (const ch of new Set(password)) assert.ok(!shown.includes(ch), `character ${ch} leaked: ${shown}`);
  }

  // the long command: its first 120 characters and `…`, never more
  for (const text of [r.stdout, report, jsonText]) {
    assert.ok(text.includes('x'.repeat(120) + '…'));
    assert.ok(!text.includes('x'.repeat(121)));
  }

  // no secret text in any output
  const secrets = ['abc123def456', 't0k3n', 'pa55', 'pa55w0rd', 'ghp_A1b2C3d4E5f6', 'A1b2C3d4E5f6'];
  for (let i = 0; i + 3 <= password.length; i += 1) secrets.push(password.slice(i, i + 3));
  for (const [name, text] of [['stdout', r.stdout], ['report.md', report], ['profile.json', jsonText]]) {
    for (const secret of secrets) assert.ok(!text.includes(secret), `${secret} is in ${name}`);
  }
});

/** The expected label of a command: masked, then cut to 120 characters (the rule of the spec, written out here). */
function shortCommandOf(command) {
  const masked = command.replace(/(https:\/\/user:)[^@]+@/, '$1***@');
  const chars = Array.from(masked);
  return chars.length > 120 ? chars.slice(0, 120).join('') + '…' : masked;
}

/** Paths (relative to `root`) of every folder named `profiler` and every file named like a profiler file. */
function profilerTraces(root) {
  const names = new Set(['profile.mjs', ...readdirSync(join(REPO, 'profiler', 'lib'))]);
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'profiler') found.push(path);
        walk(path);
      } else if (names.has(entry.name)) found.push(path);
    }
  };
  walk(root);
  return found.map((p) => p.slice(root.length + 1));
}

// @scenario profiler/session-report :: Not part of the installed kit
test('the installed kit holds no profiler folder and no profiler file', () => {
  const root = tmp('profiler-install-');
  execFileSync('git', ['init', '-q'], { cwd: root });
  const r = spawnSync(process.execPath, [join(REPO, 'installer', 'sdd-kit.mjs'), 'install', '--yes', '--skip-openspec', '--target', root], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(root, 'openspec')), 'the kit was installed');
  assert.deepEqual(profilerTraces(root), []);

  // the check is not blind: a copied profiler is found
  const planted = tmp('profiler-planted-');
  mkdirSync(join(planted, 'tools'));
  cpSync(join(REPO, 'profiler'), join(planted, 'tools', 'profiler'), { recursive: true });
  assert.ok(profilerTraces(planted).some((p) => basename(p) === 'profiler'));
});
