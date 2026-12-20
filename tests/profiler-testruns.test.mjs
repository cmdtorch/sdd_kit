// Test runs by scope, reruns and red runs: profiler/lib/testruns.mjs. Logs are built by
// tests/helpers/session-log.mjs and read back with logs.mjs and session.mjs, so the events have their real shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sessionLog, toMs } from './helpers/session-log.mjs';
import { readSession } from '../profiler/lib/logs.mjs';
import { buildEvents } from '../profiler/lib/session.mjs';
import { runCommand } from '../profiler/lib/timeline.mjs';
import { SCOPES, scopeOf, isTestFile, testRunStats } from '../profiler/lib/testruns.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'profiler-testruns-'));
const T = (at) => toMs(at);
const MIN = 60000;
const eventsOf = (log) => [{ sessionId: log.id, events: buildEvents(readSession(log.write(tmp()))) }];

/** The scope of a shell command, through the run helper of timeline.mjs. */
const scope = (command) => scopeOf(runCommand(command).words);

// Appends tool calls one after another to `log` from `at`: each call is one model call whose result arrives `ms`
// later (an error result when `isError`). A background call gets its result at once and, with `notify`, a task
// notification `notify.after` ms after its call with `notify.status`. Returns the time after the last call.
function addCalls(log, calls, { at = T('10:00:01'), prefix = 't' } = {}) {
  let t = at;
  calls.forEach((c, i) => {
    const id = `${prefix}${i}`;
    log.model(t, { id: `${prefix}m${i}`, tools: [{ id, name: c.name, input: c.input ?? {} }] });
    if (c.input?.run_in_background) {
      log.result(t + 100, id, { text: 'Command running in background' });
      if (c.notify) log.notification(t + c.notify.after, `task-${id}`, { toolUseId: id, status: c.notify.status });
      t += (c.notify?.after ?? 0) + 1000;
    } else {
      t += c.ms ?? 1000;
      log.result(t, id, { isError: c.isError ?? false, text: c.isError ? 'Exit code 1' : 'ok' });
      t += 1000;
    }
  });
  return t;
}

function session(calls) {
  const log = sessionLog({ id: 's1' }).human('10:00:00');
  const t = addCalls(log, calls);
  log.model(t, { id: 'last' });
  return log;
}

const bash = (command, { ms = 1000, isError = false } = {}) => ({ name: 'Bash', input: { command }, ms, isError });
const edit = (path) => ({ name: 'Edit', input: { file_path: path, old_string: 'a', new_string: 'b' } });
const write = (path) => ({ name: 'Write', input: { file_path: path, content: 'x' } });

// @scenario profiler/session-report :: Runs by scope
test('runs are counted with their minutes by scope', () => {
  const stats = testRunStats(
    eventsOf(
      session([
        bash('npm test', { ms: 4 * MIN }),
        bash('node --test tests/a.test.mjs', { ms: 1 * MIN }),
        bash('pytest tests/unit/', { ms: 2 * MIN }),
        bash('node --test tests/a.test.mjs tests/b.test.mjs', { ms: 1 * MIN }),
      ]),
    ),
  );
  assert.deepEqual(SCOPES, ['full suite', 'one file', 'folder', 'other']);
  assert.equal(stats.test.count, 4);
  assert.equal(stats.test.ms, 8 * MIN);
  assert.deepEqual(stats.test.scopes, {
    'full suite': { count: 1, ms: 4 * MIN },
    'one file': { count: 1, ms: 1 * MIN },
    folder: { count: 1, ms: 2 * MIN },
    other: { count: 1, ms: 1 * MIN },
  });
  assert.equal(stats.e2e.count, 0);
  assert.deepEqual(
    stats.runs.map((r) => [r.kind, r.scope]),
    [
      ['test', 'full suite'],
      ['test', 'one file'],
      ['test', 'folder'],
      ['test', 'other'],
    ],
  );
});

// @scenario profiler/session-report :: Option values are not paths
test('option values are not path words', () => {
  assert.equal(scope('node --import ./tests/helpers/isolate-tmp.mjs --test tests/a.test.mjs'), 'one file');
  assert.equal(scope('npx playwright test --config e2e/playwright.config.ts'), 'full suite');
  assert.equal(scope('npx playwright test --config=e2e/playwright.config.ts --project chromium'), 'full suite');
  assert.equal(scope('npx vitest run -c web/vitest.config.ts --reporter ./r.mjs -t "a name"'), 'full suite');
  assert.equal(scope('pytest -k test_a -m slow tests/test_a.py'), 'one file');
  assert.equal(scope('npx playwright test -g "the export" e2e/export.spec.ts'), 'one file');
  assert.equal(scope('npm test > /tmp/out.log 2>&1'), 'full suite', 'a redirection target is no path word');
  const stats = testRunStats(
    eventsOf(
      session([
        bash('node --import ./tests/helpers/isolate-tmp.mjs --test tests/a.test.mjs'),
        bash('npx playwright test --config e2e/playwright.config.ts'),
      ]),
    ),
  );
  assert.equal(stats.test.scopes['one file'].count, 1);
  assert.equal(stats.e2e.count, 1);
  assert.equal(stats.e2e.scopes['full suite'].count, 1);
});

// @scenario profiler/session-report :: Test names and package patterns
test('a test name suffix and a package pattern keep the scope', () => {
  assert.equal(scope('pytest tests/test_a.py::test_export'), 'one file');
  assert.equal(scope('go test ./...'), 'full suite');
  assert.equal(scope('go test .'), 'full suite');
  assert.equal(scope('npx vitest run src/a.test.ts:12'), 'one file');
  assert.equal(scope('go test ./pkg/export/...'), 'folder');
});

// @scenario profiler/session-report :: A loop variable
test('a run over a loop variable is one run of scope other', () => {
  const command = 'for f in tests/*.test.mjs; do node --test "$f"; done';
  assert.equal(scope(command), 'other');
  assert.equal(scope('node --test tests/*.test.mjs'), 'other', 'a glob is other');
  const stats = testRunStats(eventsOf(session([bash(command)])));
  assert.equal(stats.test.count, 1);
  assert.equal(stats.test.scopes.other.count, 1);
});

test('test files are told apart from code files', () => {
  for (const p of ['src/export.test.mjs', 'test_a.py', 'pkg/a_test.go', 'web/a.spec.ts', 'tests/helpers/x.mjs', 'e2e/pages/a.ts', 'src/__tests__/a.js', 'spec/a.rb', 'test/a.js']) {
    assert.equal(isTestFile(p), true, p);
  }
  for (const p of ['src/export.js', 'docs/testing.md', 'src/contest.js', null]) assert.equal(isTestFile(p), false, String(p));
});

// @scenario profiler/session-report :: Rerun without a write
test('the same run twice without a write is a rerun without a write', () => {
  const stats = testRunStats(eventsOf(session([bash('npm test'), bash('npm test')])));
  assert.equal(stats.test.rerunsWithoutWrite, 1);
  assert.equal(stats.test.rerunsAfterFailure, 0);
  const apart = testRunStats(eventsOf(session([bash('npm test'), edit('/p/src/a.js'), bash('npm test')])));
  assert.equal(apart.test.rerunsWithoutWrite, 0, 'a write between resets it');
});

// @scenario profiler/session-report :: Narrowed rerun after a failure
test('a narrower run after a failed run and a write is a narrowed rerun after a failure', () => {
  const stats = testRunStats(
    eventsOf(session([bash('npm test', { isError: true }), edit('/p/src/a.js'), bash('node --test tests/a.test.mjs')])),
  );
  assert.equal(stats.test.rerunsAfterFailure, 1);
  assert.equal(stats.test.narrowed, 1);
  assert.equal(stats.test.failed, 1);
});

// @scenario profiler/session-report :: Widened rerun after a failure
test('a wider run after a failed run and a write is a rerun after a failure, not narrowed', () => {
  const stats = testRunStats(
    eventsOf(session([bash('node --test tests/a.test.mjs', { isError: true }), edit('/p/src/a.js'), bash('npm test')])),
  );
  assert.equal(stats.test.rerunsAfterFailure, 1);
  assert.equal(stats.test.narrowed, 0);
});

test('a rerun after a failure needs a write between and the same kind', () => {
  const noWrite = testRunStats(eventsOf(session([bash('npm test', { isError: true }), bash('node --test tests/a.test.mjs')])));
  assert.equal(noWrite.test.rerunsAfterFailure, 0);
  const otherKind = testRunStats(
    eventsOf(session([bash('npm test', { isError: true }), edit('/p/src/a.js'), bash('npx playwright test')])),
  );
  assert.equal(otherKind.test.rerunsAfterFailure, 0);
  assert.equal(otherKind.e2e.rerunsAfterFailure, 0);
});

// @scenario profiler/session-report :: Logs are apart
test('a subagent run after a failed main run is no rerun after a failure', () => {
  const log = sessionLog({ id: 's1' }).human('10:00:00');
  const t = addCalls(log, [bash('npm test', { isError: true })]);
  log.model(t, { id: 'spawn', tools: [{ id: 'agent1', name: 'Agent', input: { description: 'fix' } }] });
  const agent = log.subagent({ id: 'a1', toolUseId: 'agent1' });
  agent.human(t + 1000, 'task text');
  const end = addCalls(agent, [edit('/p/src/a.js'), bash('npm test')], { at: t + 2000, prefix: 'a' });
  agent.model(end, { id: 'a-last' });
  log.result(end + 1000, 'agent1');
  log.model(end + 2000, { id: 'last' });
  const stats = testRunStats(eventsOf(log));
  assert.equal(stats.test.count, 2, 'subagent runs count');
  assert.equal(stats.test.rerunsAfterFailure, 0);
  assert.equal(stats.test.rerunsWithoutWrite, 0);
  assert.deepEqual(stats.runs.map((r) => r.agentId), [null, 'a1']);
});

// @scenario profiler/session-report :: A failed background run
test('a background run whose notification failed is a failed run, timed to its notification', () => {
  const stats = testRunStats(
    eventsOf(
      session([
        { name: 'Bash', input: { command: 'npm test', run_in_background: true }, notify: { after: 3 * MIN, status: 'failed' } },
        edit('/p/src/a.js'),
        bash('npm test'),
      ]),
    ),
  );
  assert.equal(stats.test.failed, 1);
  assert.equal(stats.test.rerunsAfterFailure, 1);
  assert.equal(stats.runs[0].background, true);
  assert.equal(stats.runs[0].ms, 3 * MIN, 'from the call to its notification');
  const passed = testRunStats(
    eventsOf(
      session([
        { name: 'Bash', input: { command: 'npm test', run_in_background: true }, notify: { after: MIN, status: 'completed' } },
        edit('/p/src/a.js'),
        bash('npm test'),
      ]),
    ),
  );
  assert.equal(passed.test.failed, 0);
  assert.equal(passed.test.rerunsAfterFailure, 0);
});

// @scenario profiler/session-report :: A red run
test('a failed run after writes only to test files is a red run', () => {
  const stats = testRunStats(
    eventsOf(session([write('/p/src/export.test.mjs'), bash('node --test src/export.test.mjs', { isError: true })])),
  );
  assert.equal(stats.test.red, 1);
  assert.equal(stats.runs[0].red, true);
});

// @scenario profiler/session-report :: A failure after a code write is not red
test('a failed run after a test file write and a code write is not red', () => {
  const stats = testRunStats(
    eventsOf(
      session([write('/p/tests/export.test.mjs'), edit('/p/src/export.js'), bash('node --test tests/export.test.mjs', { isError: true })]),
    ),
  );
  assert.equal(stats.test.red, 0);
});

// @scenario profiler/session-report :: A passing run is not red
test('a passing run after a test file write is not red', () => {
  const stats = testRunStats(eventsOf(session([write('/p/tests/export.test.mjs'), bash('node --test tests/export.test.mjs')])));
  assert.equal(stats.test.red, 0);
  const noWrite = testRunStats(eventsOf(session([bash('npm test'), bash('npm test', { isError: true })])));
  assert.equal(noWrite.test.red, 0, 'a failed run without a write since the run before is not red');
});

test('only runs inside the counted part count, and --test-command prefixes are runs', () => {
  const log = session([bash('npm test'), bash('./run-tests.sh unit/a.py'), bash('npm test')]);
  const events = buildEvents(readSession(log.write(tmp())));
  const all = testRunStats([{ sessionId: 's1', events }], { testCommands: ['./run-tests.sh'] });
  assert.equal(all.test.count, 3);
  assert.equal(all.runs[1].scope, 'one file');
  const part = testRunStats([{ sessionId: 's1', events, range: [T('10:00:00'), T('10:00:02')] }]);
  assert.equal(part.test.count, 1);
  const spans = testRunStats([{ sessionId: 's1', events, ranges: [[T('10:00:00'), T('10:00:02')], [T('10:00:05'), T('10:01:00')]] }]);
  assert.equal(spans.test.count, 2, 'several spans');
  const tested = testRunStats([{ sessionId: 's1', events, range: [0, Infinity], inRange: (t) => t >= T('10:00:05') }]);
  assert.equal(tested.test.count, 1, 'an inRange test replaces the range');
});
