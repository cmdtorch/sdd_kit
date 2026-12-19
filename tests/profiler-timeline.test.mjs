// Kinds of time: profiler/lib/timeline.mjs (intervals, the priority sweep, test and E2E runs, waiting and breaks,
// the sum of session parts). Logs are built by tests/helpers/session-log.mjs and parsed in memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionLog, toMs } from './helpers/session-log.mjs';
import { parseJsonl } from '../profiler/lib/logs.mjs';
import { buildEvents } from '../profiler/lib/session.mjs';
import { KINDS, classifyCommand, runCommand, runCommands, timeKinds, addKinds } from '../profiler/lib/timeline.mjs';

const T = (at) => toMs(at);
const S = 1000;
const MIN = 60 * S;
const eventsOf = (log) => buildEvents({ ...parseJsonl(log.text()), subagents: [] });
const sumOf = (time) => KINDS.reduce((sum, kind) => sum + time[kind], 0);

// @scenario profiler/session-report :: Parts add up
test('the kinds of time of a 60-minute part add up to 60 minutes', () => {
  const log = sessionLog()
    .human('10:00:00', 'start')
    .model('10:00:30', { tools: [{ id: 't1', name: 'Read', input: { file_path: '/p/a.md' } }, { id: 't2', name: 'Agent', input: { subagent_type: 'x' } }] })
    .result('10:00:34', 't1')
    .hook('10:05:00', { durationMs: 2000 })
    .result('10:10:00', 't2')
    .apiError('10:10:05', 10 * S)
    .model(['10:10:20', '10:11:00'], { tools: [{ id: 't3', name: 'Bash', input: { command: 'npm test' } }] })
    .result('10:14:00', 't3')
    .model('10:15:00')
    .human('10:20:00', 'go on')
    .model('10:21:00', { tools: [{ id: 't4', name: 'Bash', input: { command: 'node openspec/tooling/bin/e2e-run.mjs --change x' } }] })
    .result('10:26:00', 't4')
    .model('10:27:00')
    .human('11:00:00', 'thanks');
  const kinds = timeKinds(eventsOf(log), { start: T('10:00:00'), end: T('11:00:00') });
  assert.equal(kinds.elapsed, 60 * MIN);
  assert.equal(sumOf(kinds.time), 60 * MIN);
  for (const kind of KINDS) assert.ok(kinds.time[kind] >= 0, kind);
  assert.equal(kinds.time.waiting, 5 * MIN);
  assert.equal(kinds.time.breaks, 33 * MIN);
});

test('intervals are clipped to the part and uncovered time is other', () => {
  const log = sessionLog()
    .human('10:00:00')
    .model('10:00:10', { tools: [{ id: 't1', name: 'Read' }] })
    .result('10:00:30', 't1');
  const kinds = timeKinds(eventsOf(log), { start: T('10:00:20'), end: T('10:01:00') });
  assert.equal(kinds.elapsed, 40 * S);
  assert.equal(kinds.time.tools, 10 * S);
  assert.equal(kinds.time.other, 30 * S);
  assert.equal(sumOf(kinds.time), 40 * S);
});

// @scenario profiler/session-report :: A tool call
test('a Read call whose result arrives 4 seconds later counts 4 seconds as tools', () => {
  const log = sessionLog()
    .human('10:00:00')
    .model('10:00:05', { tools: [{ id: 't1', name: 'Read', input: { file_path: '/p/a.md' } }] })
    .result('10:00:09', 't1')
    .model('10:00:20');
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.tools, 4 * S);
  assert.equal(kinds.time.model, 5 * S + 11 * S);
  assert.equal(sumOf(kinds.time), 20 * S);
});

// @scenario profiler/session-report :: Two parallel tool calls
test('two parallel Read calls of 10 and 4 seconds count 10 seconds as tools', () => {
  const log = sessionLog()
    .human('10:00:00')
    .model('10:00:05', { tools: [{ id: 't1', name: 'Read' }, { id: 't2', name: 'Read' }] })
    .result('10:00:09', 't2')
    .result('10:00:15', 't1');
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.tools, 10 * S);
});

// @scenario profiler/session-report :: A subagent call
test('an Agent call of 12 minutes counts as subagents, not as tools', () => {
  const log = sessionLog()
    .human('10:00:00')
    .model('10:00:05', { tools: [{ id: 't1', name: 'Agent', input: { subagent_type: 'task-implementer' } }] })
    .hook('10:06:00', { durationMs: 3000 })
    .result('10:12:05', 't1');
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.subagents, 12 * MIN);
  assert.equal(kinds.time.tools, 0);
  assert.equal(kinds.time.hooks, 0);
});

// @scenario profiler/session-report :: Model time
test('a model call whose last record is 40 seconds after a tool result counts 40 seconds as model', () => {
  const log = sessionLog()
    .human('09:59:40')
    .model('09:59:50', { tools: [{ id: 't1', name: 'Read' }] })
    .result('10:00:00', 't1')
    .model(['10:00:20', '10:00:40']);
  const kinds = timeKinds(eventsOf(log), { start: T('10:00:00'), end: T('10:00:40') });
  assert.equal(kinds.time.model, 40 * S);
  assert.equal(kinds.time.other, 0);
});

// @scenario profiler/session-report :: Hook time
test('a hook record of 3 000 ms counts 3 seconds ending at that record as hooks', () => {
  const log = sessionLog()
    .human('10:00:00')
    .hook('10:00:10', { durationMs: 3000 })
    .model('10:00:20');
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.hooks, 3 * S);
  const clipped = timeKinds(eventsOf(log), { start: T('10:00:00'), end: T('10:00:08') });
  assert.equal(clipped.time.hooks, 1 * S);
});

// @scenario profiler/session-report :: Failed API request
test('an API error with a retry after 30 seconds counts 30 seconds as API retries', () => {
  const log = sessionLog()
    .human('10:00:00')
    .apiError('10:00:05', 30 * S)
    .model('10:00:40');
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.apiRetries, 30 * S);
  assert.equal(kinds.time.model, 5 * S);
  assert.equal(sumOf(kinds.time), 40 * S);
});

// @scenario profiler/session-report :: E2E run
test('an e2e-run.mjs command of 5 minutes counts as E2E runs, with one E2E run', () => {
  const command = 'node openspec/tooling/bin/e2e-run.mjs --change add-export';
  const log = sessionLog()
    .human('10:00:00')
    .model('10:00:10', { tools: [{ id: 't1', name: 'Bash', input: { command } }] })
    .result('10:05:10', 't1');
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.e2e, 5 * MIN);
  assert.equal(kinds.time.tests, 0);
  assert.equal(kinds.time.tools, 0);
  assert.equal(kinds.e2eRuns, 1);
  assert.equal(kinds.e2eRunMs, 5 * MIN);
  assert.equal(kinds.testRuns, 0);
  assert.deepEqual(kinds.runs.map((r) => [r.kind, r.command, r.durationMs]), [['e2e', command, 5 * MIN]]);
});

// @scenario profiler/session-report :: Test run
test('a pytest command inside a compound command of 2 minutes counts as test runs', () => {
  const log = sessionLog()
    .human('10:00:00')
    .model('10:00:10', { tools: [{ id: 't1', name: 'Bash', input: { command: 'cd backend && pytest tests/test_export.py' } }] })
    .result('10:02:10', 't1');
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.tests, 2 * MIN);
  assert.equal(kinds.time.tools, 0);
  assert.equal(kinds.testRuns, 1);
  assert.equal(kinds.testRunMs, 2 * MIN);
});

test('the runner list of the spec is found as words', () => {
  for (const command of [
    'npm test',
    'npm run test -- --watch=false',
    'node --test tests/a.test.mjs',
    'node --import ./tests/helpers/isolate-tmp.mjs --test tests/a.test.mjs',
    'cd backend && pytest tests/test_export.py',
    'python -m pytest -q',
    'npx vitest run',
    'npx jest src',
    'go test ./...',
    'cargo test --all',
  ]) assert.equal(classifyCommand(command), 'test', command);
  assert.equal(classifyCommand('node openspec/tooling/bin/e2e-run.mjs --change x -- -g "title"'), 'e2e');
  assert.equal(classifyCommand('npx playwright test e2e/a.spec.ts'), 'e2e');
  for (const command of ['git status', 'cat jest.config.js', 'ls tests/test_pytest.py', 'npm install', 'npm testing', '', undefined]) {
    assert.equal(classifyCommand(command), null, String(command));
  }
});

// @scenario profiler/session-report :: A command that only names a runner
test('a command that only names a runner is no run', () => {
  for (const command of [
    'sed -n 1,60p openspec/tooling/bin/e2e-run.mjs',
    'grep -rn pytest docs/',
    "cat > notes.md <<'EOF'\nRun npm test before you commit.\nEOF",
    "git commit -F - <<'EOF'\nAdd e2e-run.mjs --change a\nEOF",
    'python3 - <<EOF\nprint("node e2e-run.mjs; pytest")\nEOF',
    'cat <<-END\n\tnpm run test\n\tEND',
    'git log --grep "npm test"',
    'echo pytest',
    'rg -n "go test" docs',
  ]) assert.equal(classifyCommand(command), null, command);

  for (const [command, kind] of [
    ['cd backend && pytest tests/x.py', 'test'],
    ['node openspec/tooling/bin/e2e-run.mjs --change a', 'e2e'],
    ['FOO=1 timeout 600 npx playwright test', 'e2e'],
    ['npm run test -- a', 'test'],
    ['node --import ./tests/helpers/isolate-tmp.mjs --test tests/a.test.mjs', 'test'],
    ['python -m pytest', 'test'],
    ['python3 -m pytest -q', 'test'],
    ['npx vitest run', 'test'],
    ['go test ./...', 'test'],
    ['cargo test', 'test'],
    ['env CI=1 npm test', 'test'],
    ['git status; npm test 2>&1 | tail -20', 'test'],
    ["cat > a.txt <<'EOF'\nhello\nEOF\nnpm test", 'test'],
    ['node --import ./x.mjs openspec/tooling/bin/e2e-run.mjs --change a -- -g "t"', 'e2e'],
  ]) assert.equal(classifyCommand(command), kind, command);
});

// @scenario profiler/session-report :: Package manager and wrapper runs
test('package manager and wrapper runs are test runs', () => {
  for (const command of [
    'pnpm test',
    'yarn test',
    'pnpm run test',
    'yarn run test',
    'npm --prefix web test',
    'uv run pytest',
    'poetry run pytest',
    'npx vitest run',
    'time npm test',
    '/usr/bin/time -v node --test tests/a.test.mjs',
    'time -p pytest -q',
    '/usr/bin/time -f "%e s" -o /tmp/t.txt npm test',
  ]) assert.equal(classifyCommand(command), 'test', command);
  for (const command of ['pnpm install', 'yarn add jest', 'time git status', 'time']) assert.equal(classifyCommand(command), null, command);
});

// @scenario profiler/session-report :: Task runner test
test('a task-runner task named with test is a test run, other tasks are not', () => {
  for (const command of [
    'mise run be:test apps/x/tests/a.py',
    'make test',
    'npm run test:unit',
    'just test',
    'task test',
    'cd backend && mise run be:test',
    'make -C backend test',
    'yarn test:unit',
    'mise r be:tests',
  ]) assert.equal(classifyCommand(command), 'test', command);
  for (const command of ['mise run be:check', 'make build', 'npm run lint', 'just lint', 'task build', 'make latest-image', 'npm run testing']) {
    assert.equal(classifyCommand(command), null, command);
  }

  const log = sessionLog()
    .human('10:00:00')
    .model('10:00:10', { tools: [{ id: 't1', name: 'Bash', input: { command: 'mise run be:test apps/x/tests/a.py' } }] })
    .result('10:03:10', 't1')
    .model('10:03:20', { tools: [{ id: 't2', name: 'Bash', input: { command: 'mise run be:check' } }] })
    .result('10:03:30', 't2');
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.tests, 3 * MIN);
  assert.equal(kinds.time.tools, 10 * S);
  assert.equal(kinds.testRuns, 1);
});

// @scenario profiler/session-report :: A runner inside a loop or a condition
test('a runner after the shell words do, then, else, { and ! is a test run', () => {
  for (const command of [
    'for f in a b; do node --test tests/$f.test.mjs; done',
    'if true; then npm test; fi',
    '! pytest',
    'if false; then echo no; else npm test; fi',
    '{ npm test; } 2>&1 | tail -5',
    'while true; do time npm test; done',
  ]) assert.equal(classifyCommand(command), 'test', command);
  for (const command of ['for f in a b; do echo $f; done', 'if true; then git status; fi', '! grep -q npm test.txt']) {
    assert.equal(classifyCommand(command), null, command);
  }
});

// @scenario profiler/session-report :: Playwright runs are E2E runs
test('Playwright runs and e2e tasks are E2E runs, not test runs', () => {
  const commands = ['npx playwright test', 'playwright test e2e/a.spec.ts', 'npm run test:e2e', 'mise run fe:e2e'];
  for (const command of commands) assert.equal(classifyCommand(command), 'e2e', command);
  for (const command of [
    'pnpm exec playwright test',
    'yarn playwright test --project chromium',
    'pnpm run test:e2e-unit',
    'yarn e2e:ci',
    'make e2e',
    'just e2e',
    'task e2e',
    'make test e2e',
  ]) assert.equal(classifyCommand(command), 'e2e', command);
  for (const command of ['npx playwright install', 'playwright show-report', 'npm run lint', 'cat e2e/a.spec.ts']) {
    assert.notEqual(classifyCommand(command), 'test', command);
  }
  assert.equal(classifyCommand('npx playwright install'), null);
  assert.equal(classifyCommand('cat e2e/a.spec.ts'), null);

  const log = sessionLog().human('10:00:00');
  commands.forEach((command, k) => {
    const at = T('10:00:00') + k * 3 * MIN;
    log.model(at, { tools: [{ id: `p${k}`, name: 'Bash', input: { command } }] }).result(at + 2 * MIN, `p${k}`);
  });
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.e2eRuns, 4);
  assert.equal(kinds.e2eRunMs, 8 * MIN);
  assert.equal(kinds.time.e2e, 8 * MIN);
  assert.equal(kinds.testRuns, 0);
  assert.equal(kinds.time.tests, 0);
});

test('runCommand gives the kind, the runner and the words after the runner and its wrappers', () => {
  const run = (command, options) => {
    const r = runCommand(command, options);
    return r && [r.kind, r.runner, r.words];
  };
  assert.deepEqual(run('npm test'), ['test', 'npm test', []]);
  assert.deepEqual(run('cd web && CI=1 time npm --prefix web test -- a.test.js'), ['test', 'npm test', ['--', 'a.test.js']]);
  assert.deepEqual(run('node --import ./tests/helpers/isolate-tmp.mjs --test tests/a.test.mjs'), [
    'test',
    'node',
    ['--import', './tests/helpers/isolate-tmp.mjs', '--test', 'tests/a.test.mjs'],
  ]);
  assert.deepEqual(run('for f in tests/*.test.mjs; do node --test "$f"; done'), ['test', 'node', ['--test', '$f']]);
  assert.deepEqual(run('uv run pytest tests/test_a.py::test_export'), ['test', 'pytest', ['tests/test_a.py::test_export']]);
  assert.deepEqual(run('python -m pytest -q tests/unit/'), ['test', 'pytest', ['-q', 'tests/unit/']]);
  assert.deepEqual(run('go test ./...'), ['test', 'go test', ['./...']]);
  assert.deepEqual(run('npx playwright test --config e2e/playwright.config.ts'), ['e2e', 'playwright test', ['--config', 'e2e/playwright.config.ts']]);
  assert.deepEqual(run('pnpm exec playwright test e2e/a.spec.ts'), ['e2e', 'playwright test', ['e2e/a.spec.ts']]);
  assert.deepEqual(run('mise run be:test apps/x/tests/a.py'), ['test', 'mise run be:test', ['apps/x/tests/a.py']]);
  assert.deepEqual(run('npm run test:e2e -- --grep x'), ['e2e', 'npm run test:e2e', ['--', '--grep', 'x']]);
  assert.deepEqual(run('node openspec/tooling/bin/e2e-run.mjs --change a -- -g "t"'), ['e2e', 'e2e-run.mjs', ['--change', 'a', '--', '-g', 't']]);
  assert.deepEqual(run('mise run fe:integration integration/a.spec.ts', { testCommands: ['mise run fe:integration'] }), [
    'test',
    'mise run fe:integration',
    ['integration/a.spec.ts'],
  ]);
  assert.deepEqual(run('npm test && node openspec/tooling/bin/e2e-run.mjs --change a'), ['e2e', 'e2e-run.mjs', ['--change', 'a']]);
  assert.equal(runCommand('git status'), null);
  assert.equal(runCommand(undefined), null);
  assert.deepEqual(
    runCommands('npm test; npx playwright test').map((r) => [r.kind, r.runner]),
    [['test', 'npm test'], ['e2e', 'playwright test']],
  );
});

test('a test command prefix makes a matching simple command a test run', () => {
  const options = { testCommands: ['mise run fe:integration'] };
  assert.equal(classifyCommand('mise run fe:integration integration/a.spec.ts'), null);
  assert.equal(classifyCommand('mise run fe:integration integration/a.spec.ts', options), 'test');
  assert.equal(classifyCommand('cd web && CI=1 timeout 600 mise run fe:integration', options), 'test');
  assert.equal(classifyCommand('mise run fe:integration-other', options), null);
  assert.equal(classifyCommand('echo mise run fe:integration', options), null);
  assert.equal(classifyCommand('node openspec/tooling/bin/e2e-run.mjs --change a', options), 'e2e');
  assert.equal(classifyCommand('mise run fe:integration', { testCommands: [] }), null);

  const log = sessionLog()
    .human('10:00:00')
    .model('10:00:10', { tools: [{ id: 't1', name: 'Bash', input: { command: 'mise run fe:integration a.spec.ts' } }] })
    .result('10:02:10', 't1');
  assert.equal(timeKinds(eventsOf(log), options).time.tests, 2 * MIN);
  assert.equal(timeKinds(eventsOf(log)).time.tests, 0);
});

// @scenario profiler/session-report :: Waiting for background work
test('a pause from a turn end to a task notification counts as background, not as other', () => {
  const log = sessionLog()
    .human('09:59:00')
    .model('10:00:00')
    .notification('10:25:00')
    .model('10:25:30');
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.background, 25 * MIN);
  assert.equal(kinds.time.other, 0);
  assert.equal(kinds.time.waiting, 0);
  assert.equal(kinds.time.breaks, 0);
  assert.ok(KINDS.indexOf('model') < KINDS.indexOf('background') && KINDS.indexOf('background') < KINDS.indexOf('waiting'));
});

test('a human message before the task notification keeps the pause a human pause', () => {
  const log = sessionLog()
    .human('09:59:00')
    .model('10:00:00')
    .human('10:10:00', 'how is it going?')
    .model('10:10:30')
    .notification('10:25:00')
    .model('10:25:30');
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.waiting, 10 * MIN);
  // the notification comes after the turn end of 10:10:30, so that pause is background
  assert.equal(kinds.time.background, 14 * MIN + 30 * S);

  const long = sessionLog().human('09:59:00').model('10:00:00').human('10:40:00', 'next').notification('10:45:00').model('10:45:30');
  const longKinds = timeKinds(eventsOf(long));
  assert.equal(longKinds.time.breaks, 40 * MIN);
  assert.equal(longKinds.time.background, 0);
});

test('only the first task notification after a turn end ends a background pause; a later human pause is as before', () => {
  const log = sessionLog()
    .human('09:59:00')
    .model('10:00:00')
    .notification('10:05:00', 'a')
    .model(['10:05:10', '10:10:00'])
    .notification('10:12:00', 'b')
    .model('10:12:30')
    .human('10:40:00', 'next')
    .model('10:40:30');
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.background, 5 * MIN + 2 * MIN);
  assert.equal(kinds.time.waiting, 27 * MIN + 30 * S);
  assert.equal(kinds.time.breaks, 0);

  const two = sessionLog().human('09:59:00').model('10:00:00').notification('10:05:00', 'a').notification('10:09:00', 'b').model('10:09:30');
  const twoKinds = timeKinds(eventsOf(two));
  assert.equal(twoKinds.time.background, 5 * MIN);
  assert.equal(twoKinds.time.other, 4 * MIN);
});

// @scenario profiler/session-report :: Other command
test('a git status command counts as tools', () => {
  const log = sessionLog()
    .human('10:00:00')
    .model('10:00:10', { tools: [{ id: 't1', name: 'Bash', input: { command: 'git status' } }] })
    .result('10:00:12', 't1');
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.tools, 2 * S);
  assert.equal(kinds.testRuns + kinds.e2eRuns, 0);
});

/** A session whose agent turn ends at 10:00 and whose next human message comes `pauseMs` later. */
const pauseLog = (pauseMs) =>
  sessionLog().human('09:59:00').model('10:00:00').human(T('10:00:00') + pauseMs, 'next').model(T('10:00:00') + pauseMs + 30 * S);

// @scenario profiler/session-report :: Short pause
test('a human message 12 minutes after the last answer counts 12 minutes as waiting', () => {
  const kinds = timeKinds(eventsOf(pauseLog(12 * MIN)));
  assert.equal(kinds.time.waiting, 12 * MIN);
  assert.equal(kinds.time.breaks, 0);
  assert.equal(kinds.breakAfterMs, 30 * MIN);
});

// @scenario profiler/session-report :: Pause of exactly the threshold
test('a pause of exactly 30 minutes counts as waiting', () => {
  const kinds = timeKinds(eventsOf(pauseLog(30 * MIN)));
  assert.equal(kinds.time.waiting, 30 * MIN);
  assert.equal(kinds.time.breaks, 0);
});

// @scenario profiler/session-report :: Long pause
test('a pause of 9 hours counts as a break as a whole', () => {
  const kinds = timeKinds(eventsOf(pauseLog(9 * 60 * MIN)));
  assert.equal(kinds.time.breaks, 9 * 60 * MIN);
  assert.equal(kinds.time.waiting, 0);
});

// @scenario profiler/session-report :: Changed threshold
test('a pause of 45 minutes is waiting with a threshold of 60 minutes', () => {
  const events = eventsOf(pauseLog(45 * MIN));
  const kinds = timeKinds(events, { breakAfterMs: 60 * MIN });
  assert.equal(kinds.time.waiting, 45 * MIN);
  assert.equal(kinds.time.breaks, 0);
  assert.equal(kinds.breakAfterMs, 60 * MIN);
  assert.equal(timeKinds(events).time.breaks, 45 * MIN);
});

// @scenario profiler/session-report :: Inserted text is not a human
test('inserted text 20 minutes after the last answer does not end a pause', () => {
  const log = sessionLog()
    .human('09:59:00')
    .model('10:00:00')
    .inserted('10:20:00')
    .inserted('10:20:00', 'Stop hook feedback: tasks left', { meta: false });
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.waiting, 0);
  assert.equal(kinds.time.breaks, 0);
  assert.equal(kinds.time.other, 20 * MIN);

  log.human('10:25:00', 'next');
  const later = timeKinds(eventsOf(log));
  assert.equal(later.time.waiting, 25 * MIN);
});

// @scenario profiler/session-report :: A question through the question tool
test('an AskUserQuestion answered after 10 minutes is waiting, one answered after 3 days is a break, never tools', () => {
  const ask = (id) => ({ tools: [{ id, name: 'AskUserQuestion', input: { questions: [{ question: 'Which one?' }] } }] });
  const short = sessionLog()
    .human('09:59:00')
    .model('10:00:00', ask('q1'))
    .result('10:10:00', 'q1')
    .model('10:10:30');
  const shortKinds = timeKinds(eventsOf(short));
  assert.equal(shortKinds.time.waiting, 10 * MIN);
  assert.equal(shortKinds.time.breaks, 0);
  assert.equal(shortKinds.time.tools, 0);

  const DAY = 24 * 60 * MIN;
  const long = sessionLog()
    .human('09:59:00')
    .model('10:00:00', ask('q2'))
    .result(T('10:00:00') + 3 * DAY, 'q2')
    .model(T('10:00:00') + 3 * DAY + 30 * S);
  const longKinds = timeKinds(eventsOf(long));
  assert.equal(longKinds.time.breaks, 3 * DAY);
  assert.equal(longKinds.time.waiting, 0);
  assert.equal(longKinds.time.tools, 0);
});

test('a human message without a finished agent turn before it is no pause', () => {
  const log = sessionLog().human('10:00:00').human('10:05:00').model('10:05:10');
  const kinds = timeKinds(eventsOf(log));
  assert.equal(kinds.time.waiting, 0);
  assert.equal(kinds.time.other, 5 * MIN);
});

// @scenario profiler/session-report :: Two sessions at the same time
test('two sessions of 60 minutes at the same time add up to 120 minutes', () => {
  const one = sessionLog({ id: 's1' }).human('10:00:00').model('11:00:00');
  const two = sessionLog({ id: 's2' })
    .human('10:00:00')
    .model('10:00:10', { tools: [{ id: 't1', name: 'Bash', input: { command: 'npm test' } }] })
    .result('11:00:00', 't1');
  const total = addKinds(timeKinds(eventsOf(one)), timeKinds(eventsOf(two)));
  assert.equal(total.elapsed, 120 * MIN);
  assert.equal(sumOf(total.time), 120 * MIN);
  assert.equal(total.time.model, 60 * MIN + 10 * S);
  assert.equal(total.testRuns, 1);
  assert.equal(total.runs.length, 1);
});

test('a session without timed records gives zero time', () => {
  const kinds = timeKinds(eventsOf(sessionLog()));
  assert.equal(kinds.elapsed, 0);
  assert.equal(sumOf(kinds.time), 0);
});

// Background runs and the test time inside subagents (change profiler-accuracy, group 4).

/** Events of a main log with its subagent logs, parsed in memory (no files). */
const eventsWithSubagents = (log) =>
  buildEvents({
    ...parseJsonl(log.text()),
    subagents: log.subagents.map((s) => ({ id: s.sidechain.agentId, ...parseJsonl(s.text()), ...s.sidechain.meta })),
  });

/** A session whose model starts the background command `command` (call id `bg`) at 10:00, gets its result at
 * `resultAt`, ends its turn at 10:01 and, when `notifyAt` is given, gets the linked task notification then. */
function backgroundLog(command, { resultAt = '10:00:01', notifyAt = null, status = 'completed' } = {}) {
  const log = sessionLog()
    .human('09:59:00')
    .model('10:00:00', { tools: [{ id: 'bg', name: 'Bash', input: { command, run_in_background: true } }] })
    .result(resultAt, 'bg', { text: 'Command running in background with ID: b1' })
    .model('10:01:00');
  if (notifyAt) log.notification(notifyAt, 'b1', { toolUseId: 'bg', status }).model(T(notifyAt) + 30 * S);
  return log;
}

// @scenario profiler/session-report :: A background test run
test('a background test run lasts from its call to its linked notification and counts as test runs', () => {
  const kinds = timeKinds(eventsOf(backgroundLog('npm test', { notifyAt: '10:06:00' })), { start: T('10:00:00'), end: T('10:06:00') });
  assert.equal(kinds.time.tests, 6 * MIN);
  assert.equal(kinds.time.background, 0);
  assert.equal(kinds.testRuns, 1);
  assert.equal(kinds.testRunMs, 6 * MIN);
  assert.deepEqual(kinds.runs.map((r) => [r.kind, r.durationMs, r.background, r.toolUseId, r.failed]), [['test', 6 * MIN, true, 'bg', false]]);
  assert.equal(sumOf(kinds.time), kinds.elapsed);

  const failed = timeKinds(eventsOf(backgroundLog('npm test', { notifyAt: '10:06:00', status: 'failed' })));
  assert.equal(failed.runs[0].failed, true);
  // a notification of another call is not linked
  const other = sessionLog()
    .human('09:59:00')
    .model('10:00:00', { tools: [{ id: 'bg', name: 'Bash', input: { command: 'npm test', run_in_background: true } }] })
    .result('10:00:01', 'bg')
    .model('10:01:00')
    .notification('10:06:00', 'b2', { toolUseId: 'zz' });
  assert.equal(timeKinds(eventsOf(other)).testRunMs, 1 * S);
});

// @scenario profiler/session-report :: A background command that is not a run
test('a background command that is not a run keeps its pause as background', () => {
  const kinds = timeKinds(eventsOf(backgroundLog('npm run build', { notifyAt: '10:05:00' })), { start: T('10:00:00'), end: T('10:05:00') });
  assert.equal(kinds.time.background, 4 * MIN);
  assert.equal(kinds.time.tests, 0);
  assert.equal(kinds.testRuns + kinds.e2eRuns, 0);
});

// @scenario profiler/session-report :: A background run without its notification
test('a background run without its notification lasts from its call to its result', () => {
  const kinds = timeKinds(eventsOf(backgroundLog('npm test', { resultAt: '10:00:02' })));
  assert.equal(kinds.testRuns, 1);
  assert.equal(kinds.testRunMs, 2 * S);
  assert.equal(kinds.time.tests, 2 * S);
  assert.equal(kinds.runs[0].failed, false);
});

test('a background E2E run lasts to its notification as E2E runs', () => {
  const kinds = timeKinds(eventsOf(backgroundLog('npx playwright test', { notifyAt: '10:04:00' })), { start: T('10:00:00'), end: T('10:04:00') });
  assert.equal(kinds.time.e2e, 4 * MIN);
  assert.equal(kinds.e2eRunMs, 4 * MIN);
});

/** A part of 20 minutes that is Agent calls from 10:00 to 10:20, one per entry of `subagentRuns`; each subagent
 * runs its command from its `from` to its `to`. */
function agentLog(subagentRuns) {
  const tools = subagentRuns.map((_, k) => ({ id: `ag${k}`, name: 'Agent', input: { subagent_type: 'x' } }));
  const log = sessionLog().human('09:59:00').model('10:00:00', { tools });
  subagentRuns.forEach(({ command, from, to }, k) => {
    log
      .subagent({ id: `a${k}`, toolUseId: `ag${k}` })
      .human('10:00:10', 'task')
      .model(from, { tools: [{ id: `s${k}`, name: 'Bash', input: { command } }] })
      .result(to, `s${k}`)
      .model('10:19:00');
  });
  subagentRuns.forEach((_, k) => log.result('10:20:00', `ag${k}`));
  return log;
}

// @scenario profiler/session-report :: Subagent test time on its own line
test('the test time inside subagents is shown beside the kinds, outside their sum', () => {
  const log = agentLog([{ command: 'npm test', from: '10:05:00', to: '10:08:00' }]);
  const kinds = timeKinds(eventsWithSubagents(log), { start: T('10:00:00'), end: T('10:20:00') });
  assert.equal(kinds.time.subagents, 20 * MIN);
  assert.equal(kinds.time.tests, 0);
  assert.equal(sumOf(kinds.time), 20 * MIN);
  assert.equal(kinds.subagentTestMs, 3 * MIN);
  assert.equal(kinds.subagentE2eMs, 0);
  assert.equal(kinds.testAndE2eMs, 3 * MIN);
  assert.equal(Math.round((kinds.testAndE2eMs / kinds.elapsed) * 100), 15);
  assert.deepEqual(kinds.testIntervals.subagentTests, [{ from: T('10:05:00'), to: T('10:08:00') }]);
  assert.deepEqual(kinds.subagentRuns.map((r) => [r.kind, r.agentId, r.durationMs]), [['test', 'a0', 3 * MIN]]);
});

// @scenario profiler/session-report :: Parallel subagents counted once
test('parallel subagent runs at the same time count once', () => {
  const log = agentLog([
    { command: 'npm test', from: '10:05:00', to: '10:08:00' },
    { command: 'npm test', from: '10:05:00', to: '10:08:00' },
  ]);
  const kinds = timeKinds(eventsWithSubagents(log), { start: T('10:00:00'), end: T('10:20:00') });
  assert.equal(kinds.subagentTestMs, 3 * MIN);
  assert.equal(kinds.testAndE2eMs, 3 * MIN);
  const tests = kinds.subagentRuns.filter((r) => r.kind === 'test');
  assert.equal(tests.length, 2);
  assert.equal(tests.reduce((sum, r) => sum + r.durationMs, 0), 6 * MIN);
});

// @scenario profiler/session-report :: A subagent E2E run
test('a subagent E2E run counts as E2E inside subagents, E2E before tests', () => {
  const log = agentLog([{ command: 'npx playwright test', from: '10:05:00', to: '10:10:00' }]);
  const kinds = timeKinds(eventsWithSubagents(log), { start: T('10:00:00'), end: T('10:20:00') });
  assert.equal(kinds.subagentE2eMs, 5 * MIN);
  assert.equal(kinds.subagentTestMs, 0);

  const both = agentLog([
    { command: 'npx playwright test', from: '10:05:00', to: '10:10:00' },
    { command: 'npm test', from: '10:08:00', to: '10:12:00' },
  ]);
  const bothKinds = timeKinds(eventsWithSubagents(both), { start: T('10:00:00'), end: T('10:20:00') });
  assert.equal(bothKinds.subagentE2eMs, 5 * MIN);
  assert.equal(bothKinds.subagentTestMs, 2 * MIN);
  assert.equal(bothKinds.testAndE2eMs, 7 * MIN);
});

test('subagent run moments that the kinds give to test runs are not counted again, and runs are clipped to the part', () => {
  // a main background test run 10:00–10:06 (kind tests) while a subagent ran npm test 10:04–10:09 outside an Agent call
  const log = backgroundLog('npm test', { notifyAt: '10:06:00' });
  log.subagent({ id: 'a0' }).human('10:03:00', 'task').model('10:04:00', { tools: [{ id: 's0', name: 'Bash', input: { command: 'npm test' } }] }).result('10:09:00', 's0');
  const kinds = timeKinds(eventsWithSubagents(log), { start: T('10:00:00'), end: T('10:08:00') });
  assert.equal(kinds.time.tests, 6 * MIN);
  assert.equal(kinds.subagentTestMs, 2 * MIN); // 10:06–10:08, clipped at the end of the part
  assert.equal(kinds.testAndE2eMs, 8 * MIN);
  assert.deepEqual(kinds.testIntervals.tests, [{ from: T('10:00:00'), to: T('10:06:00') }]);
  // the subagents of the option replace those of the events
  assert.equal(timeKinds(eventsWithSubagents(log), { start: T('10:00:00'), end: T('10:08:00'), subagents: [] }).subagentTestMs, 0);
});

test('addKinds carries the test time inside subagents and its intervals', () => {
  const one = timeKinds(eventsWithSubagents(agentLog([{ command: 'npm test', from: '10:05:00', to: '10:08:00' }])), { start: T('10:00:00'), end: T('10:20:00') });
  const two = timeKinds(eventsWithSubagents(agentLog([{ command: 'npx playwright test', from: '10:05:00', to: '10:10:00' }])), { start: T('10:00:00'), end: T('10:20:00') });
  const total = addKinds(one, two);
  assert.equal(total.subagentTestMs, 3 * MIN);
  assert.equal(total.subagentE2eMs, 5 * MIN);
  assert.equal(total.testAndE2eMs, 8 * MIN);
  assert.equal(total.subagentRuns.length, 2);
  assert.equal(total.testIntervals.subagentTests.length + total.testIntervals.subagentE2e.length, 2);
  const empty = addKinds({ time: {} }, one);
  assert.equal(empty.testAndE2eMs, 3 * MIN);
});
