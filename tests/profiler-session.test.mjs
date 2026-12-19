// Reading session logs: profiler/lib/logs.mjs (files, JSONL, unrecognised lines) and profiler/lib/session.mjs
// (the ordered events of one session and its subagents). Logs are built by tests/helpers/session-log.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sessionLog, toMs } from './helpers/session-log.mjs';
import { defaultLogsDir, listSessionFiles, readSession, readSubagents } from '../profiler/lib/logs.mjs';
import { buildEvents } from '../profiler/lib/session.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'profiler-session-'));
const T = (at) => toMs(at);

const PROFILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'profiler', 'profile.mjs');
/** Runs `profile.mjs report <files> --out <tmp>`; returns the process result and the parsed profile.json. */
function profileReport(args) {
  const out = tmp();
  const r = spawnSync(process.execPath, [PROFILE, 'report', ...args, '--out', out], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return { r, json: JSON.parse(readFileSync(join(out, 'profile.json'), 'utf8')) };
}

// @scenario profiler/session-report :: Broken line
test('a line that is not valid JSON is counted as unrecognised and skipped', () => {
  const log = sessionLog({ id: 's1' });
  for (let i = 0; i < 99; i += 1) log.human(T('10:00:00') + i * 1000, `message ${i}`);
  log.raw('{"type":"user", this is not json');
  const file = log.write(tmp());

  const session = readSession(file);
  assert.equal(session.id, 's1');
  assert.equal(session.total, 100);
  assert.equal(session.unrecognised, 1);
  assert.equal(session.records.length, 99);
  assert.equal(buildEvents(session).humanMessages.length, 99);

  // the profiler does not fail, and its report says 1 of 100 records was not recognised
  const { r, json } = profileReport([file]);
  assert.match(r.stdout, /^1 of 100 records was not recognised \(1\.0 %\)/m);
  assert.match(r.stdout, /^- Unrecognised records: 1 of 100$/m);
  assert.deepEqual(json.unrecognised, { count: 1, total: 100, share: 0.01 });
});

test('a record of an unknown type is unrecognised; blank lines are not records', () => {
  const log = sessionLog({ id: 's1' }).human('10:00:00').record({ type: 'brand-new-type', timestamp: '2026-01-01T10:00:01Z' });
  log.raw('');
  const session = readSession(log.write(tmp()));
  assert.equal(session.total, 2);
  assert.equal(session.unrecognised, 1);
  assert.equal(session.records.length, 1);
});

// @scenario profiler/session-report :: Split model call counted once
test('a model call split over three records counts its tokens once', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00')
    .model(['10:00:05', '10:00:07', '10:00:09'], { id: 'msg_1', usage: { input: 3, cacheRead: 1000, cacheWrite: 200, output: 900 } });
  const events = buildEvents(readSession(log.write(tmp())));

  assert.equal(events.modelCalls.length, 1);
  const call = events.modelCalls[0];
  assert.deepEqual(call.tokens, { input: 3, cacheRead: 1000, cacheWrite: 200, output: 900 });
  assert.equal(call.context, 1203);
  assert.equal(call.start, T('10:00:00'), 'starts at the record before its first record');
  assert.equal(call.end, T('10:00:09'));
  assert.deepEqual(events.tokens, { input: 3, cacheRead: 1000, cacheWrite: 200, output: 900 });
});

// @scenario profiler/session-report :: Subagent reported
test('a subagent is listed with its type, description and first and last context', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00')
    .model('10:00:05', { tools: [{ id: 'toolu_agent', name: 'Agent', input: { subagent_type: 'task-implementer' } }] });
  log
    .subagent({ id: 'a1', type: 'task-implementer', description: 'Group 2: export', toolUseId: 'toolu_agent' })
    .human('10:00:06', 'the task')
    .model('10:00:10', { usage: { input: 2, cacheRead: 15000, cacheWrite: 5998, output: 100 }, tools: [{ id: 't1', name: 'Read' }] })
    .result('10:00:11', 't1')
    .model('10:05:00', { usage: { input: 2, cacheRead: 139000, cacheWrite: 998, output: 300 } });
  log.result('10:05:01', 'toolu_agent');
  const file = log.write(tmp());

  const events = buildEvents(readSession(file));
  assert.equal(events.subagents.length, 1);
  const agent = events.subagents[0];
  assert.equal(agent.type, 'task-implementer');
  assert.equal(agent.description, 'Group 2: export');
  assert.equal(agent.toolUseId, 'toolu_agent');
  assert.equal(agent.firstContext, 21000);
  assert.equal(agent.lastContext, 140000);
  assert.equal(agent.start, T('10:00:06'));
  assert.equal(agent.end, T('10:05:00'));
  assert.equal(agent.durationMs, T('10:05:00') - T('10:00:06'));
  assert.deepEqual(agent.tokens, { input: 4, cacheRead: 154000, cacheWrite: 6996, output: 400 });
  assert.equal(agent.events.toolCalls.length, 1);
  assert.deepEqual(events.tokens, { input: 2, cacheRead: 0, cacheWrite: 0, output: 10 }, 'main tokens exclude subagents');

  // the report lists that subagent: type, description, starting and final context
  const { r, json } = profileReport([file]);
  assert.equal(json.subagents.length, 1);
  const row = json.subagents[0];
  assert.equal(row.type, 'task-implementer');
  assert.equal(row.description, 'Group 2: export');
  assert.equal(row.firstContext, 21000);
  assert.equal(row.lastContext, 140000);
  const line = r.stdout.split('\n').find((l) => l.startsWith('| s1 | task-implementer |'));
  assert.ok(line, r.stdout);
  const cells = line.split(' | ');
  assert.equal(cells[2], 'Group 2: export');
  assert.equal(cells[5], '21 000');
  assert.equal(cells[6], '140 000');
});

// @scenario profiler/session-report :: Subagent without its description file
test('a subagent without its description file is of type unknown and still counted', () => {
  const log = sessionLog({ id: 's1' }).human('10:00:00');
  log
    .subagent({ id: 'a1', meta: false })
    .human('10:00:06', 'the task')
    .model('10:02:06', { usage: { input: 5, cacheRead: 100, cacheWrite: 50, output: 70 } });
  const file = log.write(tmp());

  const [raw] = readSubagents(file);
  assert.equal(raw.type, 'unknown');
  const agent = buildEvents(readSession(file)).subagents[0];
  assert.equal(agent.type, 'unknown');
  assert.equal(agent.description, null);
  assert.equal(agent.durationMs, 120000);
  assert.deepEqual(agent.tokens, { input: 5, cacheRead: 100, cacheWrite: 50, output: 70 });
});

test('listSessionFiles finds main sessions only; defaultLogsDir follows CLAUDE_CONFIG_DIR', () => {
  const dir = tmp();
  const a = sessionLog({ id: 's1', project: 'p1' }).human('10:00:00');
  a.subagent({ id: 'x' }).human('10:00:01');
  const fileA = a.write(dir);
  const fileB = sessionLog({ id: 's2', project: 'p2' }).human('10:00:00').write(dir);
  writeFileSync(join(dir, 'p1', 'notes.txt'), 'x');
  writeFileSync(join(dir, 'stray.jsonl'), '');
  assert.deepEqual(listSessionFiles(dir), [fileA, fileB].sort());

  const saved = process.env.CLAUDE_CONFIG_DIR;
  try {
    process.env.CLAUDE_CONFIG_DIR = '/cfg';
    assert.equal(defaultLogsDir(), join('/cfg', 'projects'));
    delete process.env.CLAUDE_CONFIG_DIR;
    assert.equal(defaultLogsDir(), join(homedir(), '.claude', 'projects'));
  } finally {
    if (saved === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = saved;
  }
});

test('tool calls carry name, input, start, end, error and timed-out flags', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00')
    .model('10:00:02', {
      tools: [
        { id: 't1', name: 'Read', input: { file_path: '/p/a.txt' } },
        { id: 't2', name: 'Bash', input: { command: 'npm test' } },
      ],
    })
    .result('10:00:04', 't1', { text: 'file body' })
    .result('10:02:02', 't2', { isError: true, text: 'Command timed out after 2m' })
    .model('10:02:05', { tools: [{ id: 't3', name: 'Bash', input: { command: 'ls' } }] });
  const { toolCalls } = buildEvents(readSession(log.write(tmp())));

  assert.deepEqual(
    toolCalls.map((c) => [c.id, c.name, c.start, c.end, c.isError, c.timedOut]),
    [
      ['t1', 'Read', T('10:00:02'), T('10:00:04'), false, false],
      ['t2', 'Bash', T('10:00:02'), T('10:02:02'), true, true],
      ['t3', 'Bash', T('10:02:05'), null, false, false],
    ],
  );
  assert.deepEqual(toolCalls[0].input, { file_path: '/p/a.txt' });
  assert.ok(!JSON.stringify(toolCalls).includes('file body'), 'no result text is kept');
});

test('only typed text is a human message; turn ends, hooks, blocks and API retries are events', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00', 'start')
    .model('10:00:05', { tools: [{ id: 't1', name: 'Write', input: { file_path: '/p/x' } }] })
    .hook('10:00:06', { name: 'PreToolUse:Write', durationMs: 1200 })
    .result('10:00:07', 't1')
    .model('10:00:10', {})
    .hookBlock('10:00:11', { name: 'Stop' })
    .inserted('10:00:12', 'Stop hook feedback: do more', { meta: false })
    .inserted('10:00:13', 'skill text')
    .inserted('10:00:14', '<system-reminder>x</system-reminder>', { meta: false })
    .inserted('10:00:15', '<command-name>/x</command-name>', { meta: false })
    .inserted('10:00:16', '<local-command-stdout>x</local-command-stdout>', { meta: false })
    .apiError('10:00:20', 30000)
    .model('10:01:00', {})
    .human('10:20:00', 'next');
  const e = buildEvents(readSession(log.write(tmp())));

  assert.deepEqual(e.humanMessages.map((m) => m.time), [T('10:00:00'), T('10:20:00')]);
  assert.ok(!JSON.stringify(e.humanMessages).includes('start'), 'no prompt text is kept');
  assert.deepEqual(e.assistantTurnEnds, [T('10:00:10'), T('10:01:00')]);
  assert.deepEqual(e.hookRuns, [{ name: 'PreToolUse:Write', event: 'PreToolUse', durationMs: 1200, start: T('10:00:06') - 1200, end: T('10:00:06') }]);
  assert.deepEqual(e.hookBlocks, [{ hookName: 'Stop', hookEvent: 'Stop', time: T('10:00:11'), toolUseId: 'x', message: 'blocked', source: 'attachment' }]);
  assert.deepEqual(e.apiRetries, [{ start: T('10:00:20'), retryInMs: 30000, end: T('10:00:50') }]);
  assert.equal(e.start, T('10:00:00'));
  assert.equal(e.end, T('10:20:00'));
});

// @scenario profiler/session-report :: Inserted text is not a human
test('interrupt notes, command and task tags and compact summaries are not human messages', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00', 'start')
    .model('10:00:05', {})
    .inserted('10:20:00', '[Request interrupted by user]', { meta: false })
    .inserted('10:20:01', '<command-message>opsx</command-message>', { meta: false })
    .inserted('10:20:02', '<task-notification><task-id>x</task-id></task-notification>', { meta: false })
    .record({
      type: 'user',
      timestamp: new Date(T('10:20:03')).toISOString(),
      message: { role: 'user', content: 'This session is being continued from a previous conversation.' },
      isVisibleInTranscriptOnly: true,
      isCompactSummary: true,
    });
  const e = buildEvents(readSession(log.write(tmp())));
  assert.deepEqual(e.humanMessages.map((m) => m.time), [T('10:00:00')]);
});

test('task notifications are events of their own, not human messages', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00', 'start')
    .model('10:00:05', {})
    .notification('10:25:00')
    .model('10:25:30', {})
    .inserted('10:30:00', '<task-notification><task-id>b</task-id></task-notification>', { meta: false })
    .inserted('10:31:00', '<system-reminder>x</system-reminder>', { meta: false })
    .model('10:31:30', {});
  const e = buildEvents(readSession(log.write(tmp())));
  assert.deepEqual(e.taskNotifications, [
    { time: T('10:25:00'), toolUseId: null, status: 'completed' },
    { time: T('10:30:00'), toolUseId: null, status: null },
  ]);
  assert.deepEqual(e.humanMessages.map((m) => m.time), [T('10:00:00')]);
  assert.ok(!JSON.stringify(e.taskNotifications).includes('task-id'), 'no notification text is kept');
});

test('a task notification keeps its tool-use id and status and no other text', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00', 'start')
    .model('10:00:05', { tools: [{ id: 'tb', name: 'Bash', input: { command: 'npm test', run_in_background: true } }] })
    .result('10:00:06', 'tb', { text: 'Command running in background with ID: b1' })
    .model('10:00:10', {})
    .notification('10:06:00', 'b1', { toolUseId: 'tb', status: 'failed', summary: 'secret summary text' });
  const e = buildEvents(readSession(log.write(tmp())));
  assert.deepEqual(e.taskNotifications, [{ time: T('10:06:00'), toolUseId: 'tb', status: 'failed' }]);
  const text = JSON.stringify(e.taskNotifications);
  assert.ok(!text.includes('secret summary text') && !text.includes('b1'), 'no other notification text is kept');
});

test('a tool call keeps whether it ran in the background', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00')
    .model('10:00:05', {
      tools: [
        { id: 't1', name: 'Bash', input: { command: 'npm test', run_in_background: true } },
        { id: 't2', name: 'Bash', input: { command: 'npm test', run_in_background: false } },
        { id: 't3', name: 'Bash', input: { command: 'ls' } },
      ],
    });
  const { toolCalls } = buildEvents(readSession(log.write(tmp())));
  assert.deepEqual(toolCalls.map((c) => [c.id, c.background]), [['t1', true], ['t2', false], ['t3', false]]);
});

test('the events keep the first working folder of the log, also for subagents', () => {
  const log = sessionLog({ id: 's1', cwd: '/work/app' }).human('10:00:00').model('10:00:05', {});
  log.subagent({ id: 'a1' }).human('10:00:06', 'task').model('10:00:10', {});
  log.record({ type: 'user', cwd: '/work/other', timestamp: new Date(T('10:00:20')).toISOString(), message: { role: 'user', content: 'x' } });
  const e = buildEvents(readSession(log.write(tmp())));
  assert.equal(e.cwd, '/work/app');
  assert.equal(e.subagents[0].events.cwd, '/work/app');
  const none = buildEvents(readSession(sessionLog({ id: 's2' }).human('10:00:00').write(tmp())));
  assert.equal(none.cwd, null);
});

test('an error tool result that starts with a hook error is a hook block with its message', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00')
    .model('10:00:02', {
      tools: [
        { id: 't1', name: 'Bash', input: { command: 'npm test' } },
        { id: 't2', name: 'Write', input: { file_path: '/p/a.js' } },
        { id: 't3', name: 'Bash', input: { command: 'ls' } },
        { id: 't4', name: 'Bash', input: { command: 'cat x' } },
      ],
    })
    .result('10:00:03', 't1', {
      isError: true,
      text: 'PreToolUse:Bash hook error: [node "h/test-run-guard.mjs"]: sdd-kit test-run-guard: no duration\nWrite the duration first',
    })
    .result('10:00:04', 't2', { isError: true, text: 'PostToolUse:Write hook error: [node h.mjs]: check failed' })
    .result('10:00:05', 't3', { isError: true, text: 'Exit code 1\nPreToolUse:Bash hook error: [x]: not at the start' })
    .result('10:00:06', 't4', { text: 'PreToolUse:Bash hook error: [x]: not an error result' })
    .hookBlock('10:00:07', { name: 'PreToolUse:Write', toolUseId: 't9' });
  const e = buildEvents(readSession(log.write(tmp())));
  assert.deepEqual(e.hookBlocks, [
    { hookName: 'PreToolUse:Bash', hookEvent: 'PreToolUse', time: T('10:00:03'), toolUseId: 't1', message: 'sdd-kit test-run-guard: no duration', source: 'result' },
    { hookName: 'PostToolUse:Write', hookEvent: 'PostToolUse', time: T('10:00:04'), toolUseId: 't2', message: 'check failed', source: 'result' },
    { hookName: 'PreToolUse:Write', hookEvent: 'PreToolUse', time: T('10:00:07'), toolUseId: 't9', message: 'blocked', source: 'attachment' },
  ]);
  assert.ok(!JSON.stringify(e).includes('Write the duration first'), 'only the first line of the message is kept');
});

test('readSubagents returns nothing for a session without a subagents folder', () => {
  const dir = tmp();
  const file = sessionLog({ id: 's1' }).human('10:00:00').write(dir);
  assert.deepEqual(readSubagents(file), []);
  mkdirSync(join(dir, 'project-a', 's1', 'subagents'), { recursive: true });
  writeFileSync(join(dir, 'project-a', 's1', 'subagents', 'agent-b.meta.json'), '{not json');
  writeFileSync(join(dir, 'project-a', 's1', 'subagents', 'agent-b.jsonl'), '');
  const [agent] = readSubagents(file);
  assert.equal(agent.id, 'b');
  assert.equal(agent.type, 'unknown');
});
