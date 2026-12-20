// Grading of a bench feature (spec bench/grading): bench/lib/grade.mjs called directly on a project copy written by
// the test, with acceptance files that pass, fail or throw on import. The Playwright part goes through reports
// recorded from a real Playwright 1.63 run, passed to the parser or returned by an injected runner, so no test needs
// a browser. One test runs the bench with the stub agent to show the acceptance files are hidden during the turns.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { gradeFeature, parsePlaywrightReport, parseTap } from '../bench/lib/grade.mjs';
import { cliSkipReason } from './helpers/openspec.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = (prefix) => mkdtempSync(join(tmpdir(), prefix));

// --- recorded Playwright JSON reports (Playwright 1.63, `--reporter=json`, `config` and result details left out) ---

const testOf = (status, resultStatus) => ({
  timeout: 30000,
  annotations: [],
  expectedStatus: 'passed',
  projectId: 'chromium',
  projectName: 'chromium',
  results: [{ workerIndex: 0, parallelIndex: 0, status: resultStatus, duration: 48, retry: 0, startTime: '2026-12-20T11:44:15.444Z', annotations: [] }],
  status,
});
/** A spec file with one passing test and one failing test inside a describe block. */
const REPORT_ONE_FAILED = {
  suites: [
    {
      title: '.bench-acceptance/done-page.spec.mjs',
      file: '.bench-acceptance/done-page.spec.mjs',
      column: 0,
      line: 0,
      specs: [
        { title: 'lists tasks', ok: true, tags: [], tests: [testOf('expected', 'passed')], id: '970a-31e6', file: '.bench-acceptance/done-page.spec.mjs', line: 2, column: 1 },
      ],
      suites: [
        {
          title: 'counter',
          file: '.bench-acceptance/done-page.spec.mjs',
          line: 3,
          column: 6,
          specs: [
            { title: 'shows 0 of 0 done', ok: false, tags: [], tests: [testOf('unexpected', 'failed')], id: '970a-4be3', file: '.bench-acceptance/done-page.spec.mjs', line: 4, column: 3 },
          ],
        },
      ],
    },
  ],
  errors: [],
  stats: { startTime: '2026-12-20T11:44:14.645Z', duration: 999.8, expected: 1, skipped: 0, unexpected: 1, flaky: 0 },
};
/** A spec file that throws on import: no suite, one error. */
const REPORT_LOAD_ERROR = {
  suites: [],
  errors: [
    {
      message: 'Error: boom',
      stack: 'Error: boom\n    at /work/p/e2e/.bench-acceptance/done-page.spec.mjs:1:7',
      location: { file: '/work/p/e2e/.bench-acceptance/done-page.spec.mjs', column: 7, line: 1 },
      snippet: "   at .bench-acceptance/done-page.spec.mjs:1\n\n> 1 | throw new Error('boom');",
    },
  ],
  stats: { startTime: '2026-12-20T11:44:08.171Z', duration: 220.8, expected: 0, skipped: 0, unexpected: 0, flaky: 0 },
};

// --- acceptance files and project copies ----------------------------------------------------------------------------

const HEAD = "import { test, describe } from 'node:test';\nimport assert from 'node:assert/strict';\n";
const passing = (...names) => names.map((n) => `test(${JSON.stringify(n)}, () => {});`).join('\n');
const failing = (name) => `test(${JSON.stringify(name)}, () => { assert.equal(1, 2); });`;
const THROWS = "throw new Error('the module does not load');\n";

/** An acceptance folder with the given files. */
function acceptance(files) {
  const dir = join(tmp('bench-grade-acc-'), 'acceptance');
  mkdirSync(dir, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

const tasksText = (done, total) =>
  `# Tasks\n\n${Array.from({ length: total }, (_, i) => `- [${i < done ? 'x' : ' '}] 1.${i + 1} Task ${i + 1}\n`).join('')}`;

/** A project copy with the change `add-due-dates` archived (or active) and a tasks.md of `done` of `total` tasks. */
function project({ archived = true, tasks = [9, 9] } = {}) {
  const dir = tmp('bench-grade-project-');
  const change = archived ? 'openspec/changes/archive/2026-12-20-add-due-dates' : 'openspec/changes/add-due-dates';
  mkdirSync(join(dir, change), { recursive: true });
  if (tasks) writeFileSync(join(dir, change, 'tasks.md'), tasksText(...tasks));
  return dir;
}

/** Grades a feature `2-due-dates` and returns the grade and the parsed grade.json. */
function grade({ dir, acceptanceDir, stopped = null, archived = true, runPlaywright }) {
  const outDir = join(tmp('bench-grade-out-'), '2-due-dates');
  const result = { feature: '2-due-dates', change: 'add-due-dates', projectDir: dir, stopped, archived };
  const g = gradeFeature({ result, acceptanceDir, outDir, ...(runPlaywright ? { runPlaywright } : {}) });
  const file = JSON.parse(readFileSync(join(outDir, 'grade.json'), 'utf8'));
  return { g, file, outDir };
}

// --- acceptance tests --------------------------------------------------------------------------------------------

describe('acceptance tests', () => {
  // @scenario bench/grading :: Tests run after the feature
  test('a project copy that passes 3 of 4 acceptance tests gets passed 3, total 4 and the failed test by name', () => {
    const dir = project();
    const acc = acceptance({
      'due.test.mjs': `${HEAD}${passing('accepts a due date', 'lists overdue tasks')}\ndescribe('bad input', () => {\n${passing('accepts no due date')}\n${failing('rejects a bad date')}\n});\n`,
    });
    const { file } = grade({ dir, acceptanceDir: acc });
    assert.deepEqual(file.acceptance, { passed: 3, total: 4, failed: ['rejects a bad date'] });
    // the file was copied into the project copy after the feature
    assert.equal(readFileSync(join(dir, '.bench-acceptance', 'due.test.mjs'), 'utf8'), readFileSync(join(acc, 'due.test.mjs'), 'utf8'));
  });

  // @scenario bench/grading :: Tests run after the feature
  test('a Playwright file runs in e2e/.bench-acceptance/ and its report counts with the node tests', () => {
    const dir = project();
    const acc = acceptance({ 'done-api.test.mjs': `${HEAD}${passing('marks a task done', 'marks a task not done')}\n`, 'done-page.spec.mjs': '// a page test\n' });
    const seen = [];
    const runPlaywright = (projectDir, file) => {
      seen.push({ projectDir, file, copied: existsSync(join(projectDir, file)) });
      return { status: 1, output: 'playwright output', report: REPORT_ONE_FAILED };
    };
    const { file } = grade({ dir, acceptanceDir: acc, runPlaywright });
    assert.deepEqual(seen, [{ projectDir: dir, file: 'e2e/.bench-acceptance/done-page.spec.mjs', copied: true }]);
    assert.deepEqual(file.acceptance, { passed: 3, total: 4, failed: ['shows 0 of 0 done'] });
  });

  test('the Playwright report parser counts each test of a recorded report', () => {
    assert.deepEqual(parsePlaywrightReport(REPORT_ONE_FAILED, 'done-page.spec.mjs'), { passed: 1, total: 2, failed: ['shows 0 of 0 done'] });
  });

  test('without a spec file, Playwright is not run', () => {
    const dir = project();
    const acc = acceptance({ 'due.test.mjs': `${HEAD}${passing('one')}\n` });
    let called = 0;
    const { file } = grade({ dir, acceptanceDir: acc, runPlaywright: () => { called += 1; return { status: 0, output: '', report: REPORT_ONE_FAILED }; } });
    assert.equal(called, 0);
    assert.deepEqual(file.acceptance, { passed: 1, total: 1, failed: [] });
  });

  // @scenario bench/grading :: Acceptance file that does not load
  test('a test file that throws on import counts as one failed test named after the file', () => {
    const dir = project();
    const acc = acceptance({ 'due.test.mjs': THROWS, 'ok.test.mjs': `${HEAD}${passing('lists tasks')}\n` });
    const { file } = grade({ dir, acceptanceDir: acc });
    assert.deepEqual(file.acceptance, { passed: 1, total: 2, failed: ['due.test.mjs'] });
  });

  // @scenario bench/grading :: Acceptance file that does not load
  test('a Playwright file that throws on import counts as one failed test named after the file', () => {
    assert.deepEqual(parsePlaywrightReport(REPORT_LOAD_ERROR, 'done-page.spec.mjs'), { passed: 0, total: 1, failed: ['done-page.spec.mjs'] });
    assert.deepEqual(parsePlaywrightReport(null, 'done-page.spec.mjs'), { passed: 0, total: 1, failed: ['done-page.spec.mjs'] });
  });

  test('the TAP parser counts leaf tests, not the suites around them', () => {
    const tap = [
      'TAP version 13',
      '# Subtest: one passes',
      'ok 1 - one passes',
      '# Subtest: group',
      '    # Subtest: inner ok',
      '    ok 1 - inner ok',
      '    # Subtest: inner bad',
      '    not ok 2 - inner bad',
      '      ---',
      '      error: x',
      '      ...',
      'not ok 2 - group',
      '# Subtest: skipped one',
      'ok 3 - skipped one # SKIP',
      '1..3',
    ].join('\n');
    assert.deepEqual(parseTap(tap, 'a.test.mjs'), { passed: 2, total: 4, failed: ['inner bad', 'skipped one'] });
  });
});

describe('the state of the change', () => {
  // @scenario bench/grading :: Stopped feature
  test('a feature stopped by the turn limit with 4 of 9 tasks done is graded, and its acceptance tests still run', () => {
    const dir = project({ archived: false, tasks: [4, 9] });
    const acc = acceptance({ 'due.test.mjs': `${HEAD}${passing('accepts a due date')}\n${failing('lists overdue tasks')}\n` });
    const { file } = grade({ dir, acceptanceDir: acc, stopped: 'turns', archived: false });
    assert.deepEqual(file, {
      feature: '2-due-dates',
      change: 'add-due-dates',
      archived: false,
      tasks: { done: 4, total: 9 },
      stopped: 'turns',
      acceptance: { passed: 1, total: 2, failed: ['lists overdue tasks'] },
      verdict: 'fail',
    });
  });

  test('with the stop reason setup the acceptance tests do not run', () => {
    const dir = tmp('bench-grade-setup-');
    const acc = acceptance({ 'due.test.mjs': `${HEAD}${passing('one')}\n` });
    const { file } = grade({ dir, acceptanceDir: acc, stopped: 'setup', archived: false });
    assert.deepEqual(file, {
      feature: '2-due-dates',
      change: 'add-due-dates',
      archived: false,
      tasks: { done: 0, total: 0 },
      stopped: 'setup',
      acceptance: { passed: 0, total: 0, failed: [] },
      verdict: 'fail',
    });
    assert.equal(existsSync(join(dir, '.bench-acceptance')), false);
  });

  test('a change without tasks.md has tasks 0 of 0', () => {
    const dir = project({ tasks: null });
    const acc = acceptance({ 'due.test.mjs': `${HEAD}${passing('one')}\n` });
    const { file } = grade({ dir, acceptanceDir: acc });
    assert.deepEqual(file.tasks, { done: 0, total: 0 });
    assert.equal(file.stopped, 'none');
  });
});

describe('verdict', () => {
  const four = (failed = 0) => `${HEAD}${passing(...['a', 'b', 'c', 'd'].slice(0, 4 - failed))}\n${failed ? failing('d') : ''}\n`;

  // @scenario bench/grading :: Pass with every task and test
  test('an archived change with 9 of 9 tasks and 4 of 4 tests passes', () => {
    const { file } = grade({ dir: project({ tasks: [9, 9] }), acceptanceDir: acceptance({ 'due.test.mjs': four() }) });
    assert.deepEqual(file.tasks, { done: 9, total: 9 });
    assert.deepEqual(file.acceptance, { passed: 4, total: 4, failed: [] });
    assert.equal(file.archived, true);
    assert.equal(file.stopped, 'none');
    assert.equal(file.verdict, 'pass');
  });

  // @scenario bench/grading :: Fail on one test
  test('an archived change with 3 of 4 tests fails', () => {
    const { file } = grade({ dir: project({ tasks: [9, 9] }), acceptanceDir: acceptance({ 'due.test.mjs': four(1) }) });
    assert.deepEqual(file.acceptance, { passed: 3, total: 4, failed: ['d'] });
    assert.equal(file.verdict, 'fail');
  });

  // @scenario bench/grading :: Fail on an open task
  test('an archived change with 8 of 9 tasks and 4 of 4 tests fails', () => {
    const { file } = grade({ dir: project({ tasks: [8, 9] }), acceptanceDir: acceptance({ 'due.test.mjs': four() }) });
    assert.deepEqual(file.tasks, { done: 8, total: 9 });
    assert.deepEqual(file.acceptance, { passed: 4, total: 4, failed: [] });
    assert.equal(file.verdict, 'fail');
  });
});

// --- hidden while the agent works (through the bench) --------------------------------------------------------------

describe('hidden acceptance tests', { skip: cliSkipReason() }, () => {
  // @scenario bench/grading :: Hidden while the agent works
  test('the stub agent finds no acceptance file in the project copy during its turns; grading copies it afterwards', () => {
    const root = tmp('bench-grade-root-');
    cpSync(join(REPO, 'bench', 'project'), join(root, 'project'), { recursive: true, filter: (src) => basename(src) !== 'node_modules' });
    const feature = join(root, 'features', '2-due-dates');
    mkdirSync(join(feature, 'acceptance'), { recursive: true });
    writeFileSync(join(feature, 'feature.md'), 'Change: add-due-dates\nSchema: clarify\nDepth: medium\n\n## Request\n\nDue dates.\n');
    writeFileSync(join(feature, 'acceptance', 'due.test.mjs'), `${HEAD}${passing('one')}\n`);
    const npm = join(tmp('bench-grade-npm-'), 'npm.mjs');
    writeFileSync(npm, "console.log('npm stub');\n");
    const stubDir = tmp('bench-grade-stub-');
    const calls = join(stubDir, 'calls.jsonl');
    const script = join(stubDir, 'script.json');
    writeFileSync(script, JSON.stringify({ calls, turns: [{ session: 's1', list: true }, { list: true }, { exit: 1, list: true }] }));
    const out = join(tmp('bench-grade-out-'), 'out');
    const r = spawnSync(
      process.execPath,
      [join(REPO, 'bench', 'bench.mjs'), 'run', '--claude', `${process.execPath} ${join(REPO, 'tests', 'helpers', 'bench-stub-claude.mjs')}`, '--out', out, '--work', tmp('bench-grade-work-')],
      {
        cwd: REPO,
        encoding: 'utf8',
        env: { ...process.env, BENCH_ROOT: root, BENCH_NPM: `${process.execPath} ${npm}`, BENCH_STUB_SCRIPT: script, CLAUDE_CONFIG_DIR: tmp('bench-grade-config-'), OPENSPEC_TELEMETRY: '0', DO_NOT_TRACK: '1' },
        timeout: 300_000,
      },
    );
    assert.equal(r.status, 0, r.stderr);
    const list = readFileSync(calls, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(list.length, 3);
    for (const call of list) {
      assert.ok(call.files.length > 0);
      assert.deepEqual(call.files.filter((f) => f.includes('due.test.mjs') || f.includes('.bench-acceptance')), []);
    }
    const projectDir = list[0].cwd;
    assert.equal(existsSync(join(projectDir, '.bench-acceptance', 'due.test.mjs')), true);
    const g = JSON.parse(readFileSync(join(out, '2-due-dates', 'grade.json'), 'utf8'));
    assert.equal(g.stopped, 'agent-error');
    assert.deepEqual(g.acceptance, { passed: 1, total: 1, failed: [] });
  });
});
