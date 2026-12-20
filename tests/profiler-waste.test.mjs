// Hook counts, test-run counts, token totals, waste and the top lists: profiler/lib/waste.mjs. Logs are built by
// tests/helpers/session-log.mjs and read back with logs.mjs and session.mjs, so the events have their real shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sessionLog, toMs } from './helpers/session-log.mjs';
import { readSession } from '../profiler/lib/logs.mjs';
import { buildEvents } from '../profiler/lib/session.mjs';
import { THRESHOLDS, hookStats, hookBlockList, tokenTotals, findWaste, topLists } from '../profiler/lib/waste.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'profiler-waste-'));
const T = (at) => toMs(at);
const eventsOf = (log) => [{ sessionId: log.id, events: buildEvents(readSession(log.write(tmp()))) }];

// A session that makes the given tool calls one after another: each call is one model call with `context` tokens,
// whose result arrives `ms` later; a last model call ends the turn. `growth[i]` is added to the context after call i.
function toolSession(calls, { id = 's1', base = 20000 } = {}) {
  const log = sessionLog({ id }).human('10:00:00');
  let t = T('10:00:01');
  let context = base;
  calls.forEach((c, i) => {
    log.model(t, { id: `m${i}`, usage: { input: 0, cacheRead: context, output: 50 }, tools: [{ id: `t${i}`, name: c.name, input: c.input ?? {} }] });
    t += c.ms ?? 1000;
    log.result(t, `t${i}`, { isError: c.isError ?? false, text: c.text ?? 'ok' });
    t += 1000;
    context += c.growth ?? 0;
  });
  log.model(t, { id: 'last', usage: { input: 0, cacheRead: context, output: 50 } });
  return log;
}

const read = (path, extra = {}, growth = 0) => ({ name: 'Read', input: { file_path: path, ...extra }, growth });
const bash = (command, ms = 1000) => ({ name: 'Bash', input: { command }, ms });

// @scenario profiler/session-report :: Hook run time
test('hook runs are counted with their run time per hook name', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00')
    .hook('10:00:02', { name: 'PostToolUse:Write', durationMs: 1200 })
    .hook('10:00:05', { name: 'PostToolUse:Write', durationMs: 800 })
    .hook('10:00:06', { name: 'Stop', durationMs: 300 });
  const stats = hookStats(eventsOf(log));
  const write = stats.find((h) => h.name === 'PostToolUse:Write');
  assert.deepEqual(write, { name: 'PostToolUse:Write', runs: 2, ms: 2000, blocked: 0, keptTurns: 0 });
  assert.equal(stats[0].name, 'PostToolUse:Write', 'longest run time first');
});

// @scenario profiler/session-report :: A blocked call
test('a PreToolUse hook that blocked a call counts one blocked call for that hook', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00')
    .model('10:00:02', { tools: [{ id: 't-blocked', name: 'Bash', input: { command: 'rm -rf build' } }] })
    .hookBlock('10:00:03', { name: 'PreToolUse:Bash', toolUseId: 't-blocked' });
  const events = eventsOf(log);
  assert.deepEqual(events[0].events.toolCalls.map((t) => [t.id, t.name]), [['t-blocked', 'Bash']]);
  const stats = hookStats(events);
  assert.equal(stats.length, 1);
  assert.deepEqual(stats[0], { name: 'PreToolUse:Bash', runs: 0, ms: 0, blocked: 1, keptTurns: 0 });
});

// @scenario profiler/session-report :: A stop hook kept a turn going
test('a stop hook that blocked the end of a turn twice counts two turns kept going', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00')
    .hook('10:00:01', { name: 'Stop', durationMs: 200 })
    .hookBlock('10:00:02', { name: 'Stop' })
    .hookBlock('10:00:09', { name: 'Stop' });
  const [hook] = hookStats(eventsOf(log));
  assert.deepEqual(hook, { name: 'Stop', runs: 1, ms: 200, blocked: 0, keptTurns: 2 });
});

// @scenario profiler/session-report :: A PostToolUse error in a tool result
test('an error result that starts with a PostToolUse hook error counts one blocked call for that hook', () => {
  const log = toolSession([{ name: 'Write', input: { file_path: 'src/a.js' }, isError: true, text: 'PostToolUse:Write hook error: [node h.mjs]: check failed' }]);
  const stats = hookStats(eventsOf(log));
  assert.deepEqual(stats, [{ name: 'PostToolUse:Write', runs: 0, ms: 0, blocked: 1, keptTurns: 0 }]);
  assert.deepEqual(hookBlockList(eventsOf(log)), [{ hookName: 'PostToolUse:Write', message: 'check failed', count: 1 }]);
});

// @scenario profiler/session-report :: One block recorded twice
test('a block recorded as an attachment and as an error result of the same call counts once', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00')
    .model('10:00:02', { tools: [{ id: 't-w', name: 'Write', input: { file_path: 'src/a.js' } }] })
    .hookBlock('10:00:03', { name: 'PreToolUse:Write', toolUseId: 't-w' })
    .result('10:00:03', 't-w', { isError: true, text: 'PreToolUse:Write hook error: [node w.mjs]: write outside the plan' })
    .model('10:00:05', {});
  const stats = hookStats(eventsOf(log));
  assert.deepEqual(stats, [{ name: 'PreToolUse:Write', runs: 0, ms: 0, blocked: 1, keptTurns: 0 }]);
  assert.deepEqual(hookBlockList(eventsOf(log)), [{ hookName: 'PreToolUse:Write', message: 'write outside the plan', count: 1 }]);
});

// @scenario profiler/session-report :: The same message twice
test('two blocks with the same hook and message are one row of the block list with the count 2', () => {
  const text = 'PreToolUse:Bash hook error: [node g.mjs]: tests need a duration';
  const log = toolSession([
    { ...bash('npm test'), isError: true, text },
    { ...bash('node --test tests/a.test.mjs'), isError: true, text },
    { ...bash('npm run e2e'), isError: true, text: 'PreToolUse:Bash hook error: [node g.mjs]: other message' },
  ]);
  assert.deepEqual(hookBlockList(eventsOf(log)), [
    { hookName: 'PreToolUse:Bash', message: 'tests need a duration', count: 2 },
    { hookName: 'PreToolUse:Bash', message: 'other message', count: 1 },
  ]);
  assert.equal(hookStats(eventsOf(log))[0].blocked, 3);
});

test('stop hook blocks with the same tool-use id each count; blocks outside the counted part do not', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00')
    .hookBlock('10:00:02', { name: 'Stop' })
    .hookBlock('10:00:09', { name: 'Stop' })
    .hookBlock('11:00:09', { name: 'Stop' });
  const [entry] = eventsOf(log);
  const ranged = [{ ...entry, range: [T('10:00:00'), T('10:30:00')] }];
  assert.equal(hookStats(ranged)[0].keptTurns, 2);
  assert.deepEqual(hookBlockList(ranged), [{ hookName: 'Stop', message: 'blocked', count: 2 }]);
});

test('hook records outside the counted part are not counted', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00')
    .hook('10:00:02', { name: 'Stop', durationMs: 100 })
    .hook('11:00:02', { name: 'Stop', durationMs: 100 });
  const [entry] = eventsOf(log);
  const stats = hookStats([{ ...entry, range: [T('10:00:00'), T('10:30:00')] }]);
  assert.equal(stats[0].runs, 1);
});

// @scenario profiler/session-report :: Total tokens include subagents
test('total tokens include the tokens of the subagents', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00')
    .model('10:00:05', { usage: { output: 6000 } })
    .model('10:00:15', { usage: { output: 4000 } });
  log.subagent({ id: 'a1' }).human('10:00:06', 'task').model('10:00:10', { usage: { output: 4000 } });
  const totals = tokenTotals(eventsOf(log));
  assert.equal(totals.main.output, 10000);
  assert.equal(totals.subagents.output, 4000);
  assert.equal(totals.total.output, 14000);
});

// @scenario profiler/session-report :: Repeated read
test('a second read of an unchanged file is a repeated read that costs the context growth after it', () => {
  const log = toolSession([read('docs/a.md', {}, 1000), read('docs/a.md', {}, 3000)]);
  const { repeatedReads } = findWaste(eventsOf(log));
  assert.equal(repeatedReads.count, 1);
  assert.equal(repeatedReads.cost, 3000);
  assert.equal(repeatedReads.unit, 'tokens');
  assert.equal(repeatedReads.examples[0].label, 'docs/a.md');
  assert.equal(repeatedReads.examples[0].sessionId, 's1');
});

// @scenario profiler/session-report :: What counts as a write
test('a shell command does not count as a write between two reads', () => {
  const log = toolSession([read('docs/a.md'), bash('sed -i s/a/b/ docs/a.md'), read('docs/a.md')]);
  assert.equal(findWaste(eventsOf(log)).repeatedReads.count, 1);
});

// @scenario profiler/session-report :: Another range of a file is not a repeat
test('reads of other ranges of a file are not repeats', () => {
  const log = toolSession([read('docs/a.md', { offset: 1, limit: 100 }), read('docs/a.md', { offset: 101, limit: 100 })]);
  assert.equal(findWaste(eventsOf(log)).repeatedReads.count, 0);
});

// @scenario profiler/session-report :: Read after a change is not waste
test('a read after an edit of the file is not a repeat', () => {
  for (const name of ['Write', 'Edit', 'MultiEdit']) {
    const log = toolSession([read('docs/a.md'), { name, input: { file_path: 'docs/a.md' } }, read('docs/a.md')]);
    assert.equal(findWaste(eventsOf(log)).repeatedReads.count, 0, name);
  }
  const nb = toolSession([read('a.ipynb'), { name: 'NotebookEdit', input: { notebook_path: 'a.ipynb' } }, read('a.ipynb')]);
  assert.equal(findWaste(eventsOf(nb)).repeatedReads.count, 0, 'NotebookEdit');
  const other = toolSession([read('docs/a.md'), { name: 'Edit', input: { file_path: 'docs/b.md' } }, read('docs/a.md')]);
  assert.equal(findWaste(eventsOf(other)).repeatedReads.count, 1, 'a write to another file does not reset');
});

// @scenario profiler/session-report :: Repeated test run
test('a second identical test run without a write between is a repeated test run', () => {
  const log = toolSession([bash('npm test', 60000), bash('  npm test ', 4 * 60000)]);
  const { repeatedTests } = findWaste(eventsOf(log));
  assert.equal(repeatedTests.count, 1);
  assert.equal(repeatedTests.cost, 4 * 60000);
  assert.equal(repeatedTests.unit, 'ms');
  assert.equal(repeatedTests.examples[0].label, 'npm test');
});

// @scenario profiler/session-report :: Different test commands are not a repeat
test('different test commands are not a repeat', () => {
  const log = toolSession([bash('npm test'), bash('node --test tests/a.test.mjs')]);
  assert.equal(findWaste(eventsOf(log)).repeatedTests.count, 0);
});

// @scenario profiler/session-report :: A write between runs resets
test('a write between two test runs resets the repeat', () => {
  const log = toolSession([bash('npm test'), { name: 'Edit', input: { file_path: 'src/a.js' } }, bash('npm test')]);
  assert.equal(findWaste(eventsOf(log)).repeatedTests.count, 0);
});

// @scenario profiler/session-report :: Failed tool call
test('a tool result marked as an error is a failed call that costs its time', () => {
  const log = toolSession([{ name: 'Grep', input: { pattern: 'secret' }, ms: 6000, isError: true, text: 'no such dir' }]);
  const { failedCalls } = findWaste(eventsOf(log));
  assert.equal(failedCalls.count, 1);
  assert.equal(failedCalls.cost, 6000);
  assert.equal(failedCalls.unit, 'ms');
  assert.equal(failedCalls.examples[0].name, 'Grep');
  assert.ok(!JSON.stringify(failedCalls).includes('secret'), 'no tool input other than a path or command');
  assert.ok(!JSON.stringify(failedCalls).includes('no such dir'), 'no result text');
});

// @scenario profiler/session-report :: Command cut by the limit
test('a shell error that contains "timed out" is a command cut by the limit', () => {
  const log = toolSession([{ ...bash('npm run slow', 600000), isError: true, text: 'Command timed out after 10m' }]);
  const { timedOut } = findWaste(eventsOf(log));
  assert.equal(timedOut.count, 1);
  assert.equal(timedOut.cost, 600000);
  assert.equal(timedOut.examples[0].label, 'npm run slow');
});

// @scenario profiler/session-report :: Small task with a large context
test('a subagent with little output and a large starting context is a small task', () => {
  const log = sessionLog({ id: 's1' }).human('10:00:00');
  log
    .subagent({ id: 'a1', type: 'task-implementer', description: 'Group 3' })
    .human('10:00:05', 'task')
    .model('10:00:10', { usage: { input: 0, cacheRead: 45000, output: 300 } })
    .model('10:00:20', { usage: { input: 0, cacheRead: 74200, output: 500 } });
  log.subagent({ id: 'a2' }).human('10:00:05', 'task').model('10:00:10', { usage: { input: 0, cacheRead: 45000, output: 2500 } });
  const { smallTasks } = findWaste(eventsOf(log));
  assert.equal(smallTasks.count, 1);
  assert.equal(smallTasks.cost, 120000);
  assert.equal(smallTasks.unit, 'tokens');
  assert.equal(smallTasks.examples[0].name, 'task-implementer');
  assert.equal(smallTasks.examples[0].label, 'Group 3');
  assert.equal(THRESHOLDS.smallTaskOutput, 2000);
  assert.equal(THRESHOLDS.smallTaskContext, 30000);
  assert.match(smallTasks.threshold, /2 ?000/);
  assert.match(smallTasks.threshold, /30 ?000/);
});

// @scenario profiler/session-report :: Slow call with little output
test('a model call over 2 minutes with under 200 output tokens is a slow call', () => {
  const log = sessionLog({ id: 's1' })
    .human('10:00:00')
    .model('10:03:00', { usage: { output: 150 } })
    .human('10:04:00')
    .model('10:07:00', { usage: { output: 900 } })
    .human('10:08:00')
    .model('10:08:30', { usage: { output: 10 } });
  const { slowCalls } = findWaste(eventsOf(log));
  assert.equal(slowCalls.count, 1);
  assert.equal(slowCalls.cost, 180000);
  assert.equal(slowCalls.unit, 'ms');
  assert.equal(THRESHOLDS.slowCallMs, 120000);
  assert.equal(THRESHOLDS.slowCallOutput, 200);
  assert.match(slowCalls.threshold, /2 min/);
  assert.match(slowCalls.threshold, /200/);
});

// @scenario profiler/session-report :: Large context growth
test('a tool result after which the context grows by over 20 000 tokens is listed', () => {
  const log = toolSession([read('big.log', {}, 25000), read('small.md', {}, 20000)]);
  const { contextGrowth } = findWaste(eventsOf(log));
  assert.equal(contextGrowth.count, 1);
  assert.equal(contextGrowth.cost, 25000);
  assert.equal(contextGrowth.examples[0].label, 'big.log');
  assert.equal(THRESHOLDS.contextGrowth, 20000);
  assert.match(contextGrowth.threshold, /20 ?000/);
});

test('each kind of waste keeps at most ten examples, largest first', () => {
  const calls = [];
  for (let i = 0; i < 12; i += 1) calls.push({ name: 'Glob', ms: 1000 + i * 100, isError: true });
  const { failedCalls } = findWaste(eventsOf(toolSession(calls)));
  assert.equal(failedCalls.count, 12);
  assert.equal(failedCalls.examples.length, THRESHOLDS.examples);
  assert.equal(failedCalls.examples[0].cost, 2100);
});

// @scenario profiler/session-report :: Top list by time
test('the time list holds the ten longest tool calls, longest first', () => {
  const calls = [];
  for (let i = 0; i < 30; i += 1) calls.push(bash(`cmd ${i}`, 1000 * ((i * 7) % 30 + 1)));
  const { byTime } = topLists(eventsOf(toolSession(calls)));
  assert.equal(byTime.length, 10);
  assert.deepEqual(byTime.map((x) => x.ms), [30, 29, 28, 27, 26, 25, 24, 23, 22, 21].map((s) => s * 1000));
  assert.equal(byTime[0].kind, 'tool');
  assert.equal(byTime[0].name, 'Bash');
  assert.equal(byTime[0].sessionId, 's1');
  assert.match(byTime[0].label, /^cmd \d+$/);
});

// @scenario profiler/session-report :: Top list by tokens
test('the token list shows a large subagent before a tool call with a smaller context growth', () => {
  const log = toolSession([read('big.log', {}, 40000)]);
  log
    .subagent({ id: 'a1', type: 'task-implementer', description: 'Group 1' })
    .human('10:00:02', 'task')
    .model('10:00:03', { usage: { input: 0, cacheRead: 299000, output: 1000 } });
  const { byTokens } = topLists(eventsOf(log));
  assert.equal(byTokens.length, 2);
  assert.deepEqual(byTokens.map((x) => [x.kind, x.tokens]), [['subagent', 300000], ['tool', 40000]]);
  assert.equal(byTokens[0].name, 'task-implementer');
  assert.equal(byTokens[0].label, 'Group 1');
  assert.equal(byTokens[1].label, 'big.log');
});
