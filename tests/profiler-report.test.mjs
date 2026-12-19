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
function tool(log, at, name, input, { ms = 1000, text = 'ok', usage } = {}) {
  toolN += 1;
  const id = `t${toolN}`;
  return log.model(at, { tools: [{ id, name, input }], usage }).result(toMs(at) + ms, id, { text });
}
const edit = (log, at, path) => tool(log, at, 'Edit', { file_path: `${ROOT}/${path}`, old_string: 'a', new_string: 'b' });
const bash = (log, at, command, opts) => tool(log, at, 'Bash', { command }, opts);

/** A session that works on `change` from 10:00 to 11:00 (human at 09:59, edits at 10:00 and 11:00). */
function changeSession(id, change = 'add-export', { project = 'project-a' } = {}) {
  const log = sessionLog({ id, project }).human('09:59', 'please add the export');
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
test('--out creates the folder and writes report.md and profile.json with format 1 and the change', () => {
  const logs = tmp();
  changeSession('sess-out').write(logs);
  const out = join(tmp(), 'a', 'b', 'out');
  const r = profile(['report', '--change', 'add-export', '--logs', logs, '--out', out]);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(out, 'report.md')));
  const json = readJson(out);
  assert.equal(json.format, 1);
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
test('the kit version is null when no .openspec.yaml of the change is read', () => {
  const logs = tmp();
  changeSession('sess-nokit').write(logs);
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
