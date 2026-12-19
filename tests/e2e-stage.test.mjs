// The E2E stage (openspec/changes/add-e2e-stage): the parser of the stage record `e2e.md` (design D2) and
// the format checks of check-e2e (design D4).
// Every test builds a small change in a temp project and writes its `e2e.md`.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, appendFileSync, existsSync, realpathSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { parseE2eRecord, E2E_FILE, MODES, SCREEN_RESULTS } from '../kit/openspec/tooling/lib/e2e-record.mjs';
import { checkE2e, E2E_CHECK_MODES } from '../kit/openspec/tooling/checks/check-e2e.mjs';
import { projectState, stateId, parsePlaywrightReport, normFolder, RUNS_FILE } from '../kit/openspec/tooling/lib/e2e-runs.mjs';
import { refsAbove } from '../kit/openspec/tooling/lib/markers.mjs';
import { playwrightReport, runE2e, fakeEnv } from './helpers/e2e.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHANGE = 'add-sale-export';
// The worker limit of e2e-run.mjs reads E2E_WORKERS: a value of the developer's shell must not reach the tests.
delete process.env.E2E_WORKERS;
const C = `openspec/changes/${CHANGE}`;

const GOOD = `# E2E Stage

Mode: real backend
Tests: e2e/
Start: command \`npm run e2e:serve\`
Note: —

## Scenarios
- inventory/sale-export :: Successful export

## Accepted cases
- inventory/sale-export :: Export of a month with two sales — export service sandbox is down

## Screens
| Screenshot | Result | Differences | Reason |
|---|---|---|---|
| 01-orders-list.png | no differences | — | — |
| 02-orders-list-mobile.png | accepted | new header colour | approved by the designer |

## No new run needed
- 7c1e09a2 — typo fix in an export label comment
`;

/** A temp project with one change of `schema`; writes `e2e.md` when `record` is a string. Returns the root. */
function project({ schema = 'clarify', record = GOOD } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-e2e-'));
  mkdirSync(join(root, C), { recursive: true });
  mkdirSync(join(root, 'openspec', 'specs'), { recursive: true });
  writeFileSync(join(root, 'openspec', 'config.yaml'), 'schema: spec-driven\n');
  writeFileSync(join(root, C, '.openspec.yaml'), `schema: ${schema}\ncreated: 2026-10-26\n`);
  if (record !== null) writeFileSync(join(root, C, E2E_FILE), record);
  return root;
}
/** GOOD with `from` replaced by `to`; fails when GOOD does not contain `from`. */
function variant(from, to) {
  assert.ok(GOOD.includes(from), `the good record does not contain: ${from}`);
  return GOOD.replace(from, to);
}
const run = (root, mode) => checkE2e({ root, change: CHANGE, ...(mode ? { mode } : {}) });
const errors = (report) => report.findings.filter((f) => f.level === 'error').map((f) => f.message);
function assertError(report, re) {
  assert.equal(report.ok, false, `expected an error matching ${re}, got none`);
  assert.ok(errors(report).some((m) => re.test(m)), `no error matches ${re}:\n${errors(report).join('\n')}`);
}

describe('e2e.md parser (design D2)', () => {
  test('constants', () => {
    assert.equal(E2E_FILE, 'e2e.md');
    assert.deepEqual(MODES, ['real backend', 'stubbed backend', 'skipped']);
    assert.deepEqual(SCREEN_RESULTS, ['no differences', 'differences', 'accepted']);
    assert.deepEqual(E2E_CHECK_MODES, ['format', 'archive']);
  });

  test('reads every line and section of the record', () => {
    const r = parseE2eRecord(GOOD);
    assert.deepEqual(r.problems, []);
    assert.equal(r.mode, 'real backend');
    assert.equal(r.tests, 'e2e/');
    assert.equal(r.start.kind, 'command');
    assert.equal(r.start.command, 'npm run e2e:serve');
    assert.equal(r.note, null);
    assert.deepEqual(r.scenarios.map(({ capability, scenario }) => ({ capability, scenario })), [{ capability: 'inventory/sale-export', scenario: 'Successful export' }]);
    assert.deepEqual(r.accepted.map(({ capability, name, reason }) => ({ capability, name, reason })), [
      { capability: 'inventory/sale-export', name: 'Export of a month with two sales', reason: 'export service sandbox is down' },
    ]);
    assert.deepEqual(r.screens.map(({ screenshot, result, differences, reason }) => ({ screenshot, result, differences, reason })), [
      { screenshot: '01-orders-list.png', result: 'no differences', differences: '', reason: '' },
      { screenshot: '02-orders-list-mobile.png', result: 'accepted', differences: 'new header colour', reason: 'approved by the designer' },
    ]);
    assert.deepEqual(r.noNewRun.map(({ state, what }) => ({ state, what })), [{ state: '7c1e09a2', what: 'typo fix in an export label comment' }]);
    assert.equal(r.screens[1].line, 18);
  });

  test('developer start with an address, unquoted command, a note', () => {
    const dev = parseE2eRecord(variant('Start: command `npm run e2e:serve`\nNote: —', 'Start: developer at http://localhost:3000\nNote: backend on staging data'));
    assert.deepEqual({ kind: dev.start.kind, url: dev.start.url }, { kind: 'developer', url: 'http://localhost:3000' });
    assert.equal(dev.note, 'backend on staging data');
    const cmd = parseE2eRecord(variant('Start: command `npm run e2e:serve`', 'Start: command pnpm --filter web dev'));
    assert.equal(cmd.start.command, 'pnpm --filter web dev');
  });
});

describe('check-e2e format checks (design D4)', () => {
  test('the good record passes the format checks', () => {
    const root = project();
    for (const mode of [undefined, 'format']) {
      const r = run(root, mode);
      assert.equal(r.ok, true, `${mode}: ${errors(r).join('\n')}`);
      assert.equal(r.skipped, undefined);
    }
    // archive mode adds the run checks: no folder, no run
    assertError(run(root, 'archive'), /the E2E stage has not run/);
  });

  // @scenario e2e/stage :: Unknown mode is reported
  test('unknown mode names the value and lists the modes', () => {
    const r = run(project({ record: variant('Mode: real backend', 'Mode: staging server') }));
    assertError(r, /"staging server".*"real backend", "stubbed backend", "skipped"|"staging server".*real backend, stubbed backend, skipped/);
    const msg = errors(r).find((m) => m.includes('staging server'));
    for (const m of MODES) assert.ok(msg.includes(m), `"${m}" is not listed in: ${msg}`);
  });

  test('a record without a Mode: line is reported', () => {
    assertError(run(project({ record: variant('Mode: real backend\n', '') })), /no "Mode:" line/);
  });

  // @scenario e2e/stage :: Missing test folder is reported
  test('real backend without a test folder', () => {
    const r = run(project({ record: variant('Tests: e2e/\n', '') }));
    assertError(r, /E2E test folder is missing/);
    const r2 = run(project({ record: variant('Tests: e2e/', 'Tests: —') }));
    assertError(r2, /E2E test folder is missing/);
  });

  test('missing start is reported unless E2E is skipped', () => {
    assertError(run(project({ record: variant('Start: command `npm run e2e:serve`\n', '') })), /how the application is started is missing/);
    const skipped = run(project({ record: '# E2E Stage\n\nMode: skipped\n' }));
    assert.equal(skipped.ok, true, errors(skipped).join('\n'));
  });

  // @scenario e2e/stage :: Developer start without an address is reported
  test('developer start without an address', () => {
    for (const start of ['Start: developer', 'Start: developer at', 'Start: developer at —']) {
      const r = run(project({ record: variant('Start: command `npm run e2e:serve`', start) }));
      assertError(r, /application address is missing/);
    }
  });

  test('a start that is neither a command nor the developer is reported', () => {
    assertError(run(project({ record: variant('Start: command `npm run e2e:serve`', 'Start: docker compose up') })), /"docker compose up".*command <cmd>.*developer at <url>/);
  });

  // @scenario e2e/tests :: Accepted case without a reason is reported
  test('accepted case without a reason names the case', () => {
    for (const line of [
      '- inventory/sale-export :: Export of a month with two sales',
      '- inventory/sale-export :: Export of a month with two sales —',
      '- inventory/sale-export :: Export of a month with two sales — —',
    ]) {
      const r = run(project({ record: variant('- inventory/sale-export :: Export of a month with two sales — export service sandbox is down', line) }));
      assertError(r, /accepted case "Export of a month with two sales".*reason is missing/);
    }
  });

  test('accepted case without its capability is reported', () => {
    assertError(run(project({ record: variant('- inventory/sale-export :: Export of a month', '- Export of a month') })), /"Export of a month with two sales.*<capability-path> :: <name> — <reason>/);
  });

  test('screens row with an unknown result', () => {
    const r = run(project({ record: variant('| 01-orders-list.png | no differences |', '| 01-orders-list.png | looks fine |') }));
    assertError(r, /`01-orders-list.png` has unknown result "looks fine" \(allowed: no differences, differences, accepted\)/);
  });

  // @scenario e2e/visual-check :: Accepted difference without a reason is reported
  test('accepted difference without a reason names the screenshot', () => {
    for (const reason of ['—', '']) {
      const r = run(project({ record: variant('| new header colour | approved by the designer |', `| new header colour | ${reason} |`) }));
      assertError(r, /`02-orders-list-mobile.png`.*reason is missing/);
    }
  });

  test('malformed scenario and no-new-run items are reported', () => {
    assertError(run(project({ record: variant('- inventory/sale-export :: Successful export', '- Successful export') })), /"Successful export".*<capability-path> :: <Scenario name>/);
    assertError(run(project({ record: variant('- 7c1e09a2 — typo fix', '- typo fix') })), /"typo fix in an export label comment".*<state id> — <what changed>/);
  });

  test('no e2e.md: nothing to check in format mode', () => {
    const r = run(project({ record: null }));
    assert.equal(r.ok, true);
    assert.deepEqual(r.findings, []);
  });

  test('skipped on schemas outside the kit', () => {
    const r = run(project({ schema: 'spec-driven', record: variant('Mode: real backend', 'Mode: staging server') }));
    assert.equal(r.skipped, true);
    assert.match(r.reason, /spec-driven/);
  });

  test('unknown check mode is a usage error', () => {
    assert.throws(() => run(project(), 'gate'), /--mode must be one of format, archive/);
  });

  test('command line: exit codes, JSON and text', () => {
    const script = join(REPO, 'kit', 'openspec', 'tooling', 'checks', 'check-e2e.mjs');
    const cli = (root, args) => {
      try {
        return { code: 0, out: execFileSync('node', [script, ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) };
      } catch (e) {
        return { code: e.status, out: e.stdout, err: e.stderr };
      }
    };
    const good = project();
    const ok = cli(good, ['--change', CHANGE, '--json']);
    assert.equal(ok.code, 0, ok.out + ok.err);
    assert.equal(JSON.parse(ok.out).ok, true);
    assert.match(cli(good, ['--change', CHANGE, '--mode', 'format']).out, /check-e2e: OK \(0 error\(s\), 0 warning\(s\)\)/);
    const archive = cli(good, ['--change', CHANGE, '--mode', 'archive']);
    assert.equal(archive.code, 1);
    assert.match(archive.out, /the E2E stage has not run/);
    const bad = cli(project({ record: variant('Mode: real backend', 'Mode: staging server') }), ['--change', CHANGE]);
    assert.equal(bad.code, 1);
    assert.match(bad.out, /ERROR openspec\/changes\/add-sale-export\/e2e\.md:3: .*"staging server"/);
    assert.equal(cli(good, []).code, 1);
    assert.equal(cli(good, ['--change', CHANGE, '--mode', 'gate']).code, 1);
    assert.match(cli(good, ['--help']).out, /Usage: check-e2e/);
  });
});

// ---------------------------------------------------------------------------------------------------------
// Group 2: the run script e2e-run.mjs (design D3) and the archive checks of check-e2e (design D4).
// `AT` builds the marker keywords at run time, so no line of this file starts with a marker.
const AT = '@';
const CAP = 'inventory/sale-export';
const TWO = 'Successful export';
const EMPTY = 'Empty month';
const caseRef = (name, cap = CAP) => `// ${AT}case ${cap} :: ${name}`;
const scenarioRef = (name, cap = CAP) => `// ${AT}scenario ${cap} :: ${name}`;
const E2E_RUN = join(REPO, 'kit', 'openspec', 'tooling', 'bin', 'e2e-run.mjs');

const DELTA = `# Spec Delta

## ADDED Requirements

### Requirement: Sales export
The system SHALL export the sales of a month.

#### Scenario: ${TWO}
- **GIVEN** two sales in March
- **WHEN** the accountant exports March
- **THEN** the file has two rows

#### Scenario: ${EMPTY}
- **GIVEN** no sales in April
- **WHEN** the accountant exports April
- **THEN** the file has only the header
`;

/** The listed scenarios of e2eProject: both scenarios of DELTA. */
const LISTED = [`${CAP} :: ${TWO}`, `${CAP} :: ${EMPTY}`];

/** An e2e.md for the temp projects of group 2; by default both scenarios of DELTA are listed. */
function e2eMd({ mode = 'real backend', start = 'command `npm run e2e:serve`', scenarios = LISTED, accepted = [], noNewRun = [] } = {}) {
  const items = (title, list) => (list.length ? `\n## ${title}\n${list.map((x) => `- ${x}`).join('\n')}\n` : '');
  return `# E2E Stage\n\nMode: ${mode}\nTests: e2e/\nStart: ${start}\n${items('Scenarios', scenarios)}${items('Accepted cases', accepted)}${items('No new run needed', noNewRun)}`;
}

/** An E2E spec file whose single test starts on line 5, with `refs` (marker lines) above it. */
function specFile(title, refs, body = 'await signIn(page);') {
  return [`import { test } from '@playwright/test';`, `import { signIn } from './helpers/sign-in';`, '', ...refs, `test('${title}', async ({ page }) => {`, `  ${body}`, `});`, ''].join('\n');
}

/**
 * A temp git project with a change: app code, the E2E folder e2e/ (a shared sign-in helper, the config and
 * one spec file per scenario), a delta spec with the scenarios TWO and EMPTY, and e2e.md.
 */
function e2eProject({ schema = 'clarify', record = e2eMd() } = {}) {
  const root = project({ schema, record });
  execFileSync('git', ['init', '-q'], { cwd: root });
  const write = (rel, content) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), content);
  };
  write('app/src/export.js', 'export const total = (sales) => sales.reduce((a, s) => a + s.amount, 0);\n');
  write('e2e/helpers/sign-in.ts', 'export async function signIn(page) { await page.goto("/"); }\n');
  write('e2e/playwright.config.ts', 'export default { retries: 0 };\n');
  write(`${C}/specs/${CAP}/spec.md`, DELTA);
  write('e2e/two-sales.spec.ts', specFile('exports two sales', [scenarioRef(TWO)]));
  write('e2e/empty-month.spec.ts', specFile('exports an empty month', [scenarioRef(EMPTY)]));
  return root;
}

/** The change's E2E test files of e2eProject, as e2e-run.mjs selects them (sorted, relative to e2e/). */
const OWN_FILES = ['/(?:^|\\/)e2e\\/empty-month\\.spec\\.ts$/', '/(?:^|\\/)e2e\\/two-sales\\.spec\\.ts$/'];
const SPECS = { two: { file: 'two-sales.spec.ts', title: 'exports two sales', line: 5 }, empty: { file: 'empty-month.spec.ts', title: 'exports an empty month', line: 5 } };

/** A Playwright JSON report for the e2e/ folder. `results`: {two: 'expected'|'unexpected'|'skipped'|'flaky', empty: ...}. */
const pwReport = (root, results, opts) => playwrightReport(join(root, 'e2e'), Object.entries(results).map(([key, status]) => ({ ...SPECS[key], status })), opts);

/** Runs e2e-run.mjs as a process in `root`; the fake npx prints `report` (an object), if given. */
const e2eRun = (root, report, args = []) => runE2e(E2E_RUN, root, CHANGE, report, args);
/** The same with E2E_WORKERS set to `workers` for that process only. */
function e2eRunWith(workers, root, report, args = []) {
  process.env.E2E_WORKERS = workers;
  try {
    return e2eRun(root, report, args);
  } finally {
    delete process.env.E2E_WORKERS;
  }
}
/** The arguments of the only Playwright call of a run; fails when Playwright was not started exactly once. */
function pwArgsOf(r) {
  assert.equal(r.calls.length, 1, `expected one Playwright call, got ${r.calls.length}: ${r.err}`);
  return r.calls[0].args;
}
const workerArgs = (args) => args.filter((a) => /^(--workers|-j)/.test(a));
const runsOf = (root) => JSON.parse(readFileSync(join(root, C, RUNS_FILE), 'utf8')).runs;
const archive = (root) => run(root, 'archive');
function assertNoError(report, re) {
  const hit = errors(report).filter((m) => re.test(m));
  assert.deepEqual(hit, [], `unexpected error(s) matching ${re}`);
}
/** Appends a line to a project file (a code change). */
const touch = (root, rel) => appendFileSync(join(root, rel), '// changed\n');

describe('e2e-runs library', () => {
  test('normFolder', () => {
    assert.equal(normFolder('e2e/'), 'e2e');
    assert.equal(normFolder('./apps/web/e2e//'), 'apps/web/e2e');
  });

  test('refsAbove reads the markers directly above a test, over comments and blank lines', () => {
    const content = [
      `test('a', () => {});`,
      scenarioRef(EMPTY),
      '',
      scenarioRef(TWO),
      '// selects the March row',
      `test('b', () => {});`,
      `test('c', () => {});`,
    ].join('\n');
    assert.deepEqual(refsAbove(content, 6), { scenarios: [{ capability: CAP, scenario: EMPTY }, { capability: CAP, scenario: TWO }] });
    assert.deepEqual(refsAbove(content, 7), { scenarios: [] });
    assert.deepEqual(refsAbove(content, 1), { scenarios: [] });
  });

  test('refsAbove reads no case reference: a case line above a test is a comment', () => {
    const content = [`test('a', () => {});`, caseRef(TWO), scenarioRef(TWO), `test('b', () => {});`, caseRef(EMPTY), `test('c', () => {});`].join('\n');
    assert.deepEqual(refsAbove(content, 4), { scenarios: [{ capability: CAP, scenario: TWO }] });
    assert.deepEqual(refsAbove(content, 6), { scenarios: [] });
  });

  test('parsePlaywrightReport: statuses, nested titles, project-relative files, retries', () => {
    const root = '/p';
    const report = pwReport(root, { two: 'flaky', empty: 'skipped' }, { retries: 2 });
    report.suites[0].suites = [{ title: 'March', file: 'two-sales.spec.ts', specs: [{ title: 'inner', file: 'two-sales.spec.ts', line: 9, tests: [{ status: 'expected' }] }] }];
    const { retries, tests } = parsePlaywrightReport(report, { root, cwd: '/p/e2e' });
    assert.equal(retries, 2);
    assert.deepEqual(tests, [
      { file: 'e2e/two-sales.spec.ts', title: 'exports two sales', line: 5, status: 'failed', durationMs: 240 },
      { file: 'e2e/two-sales.spec.ts', title: 'March › inner', line: 9, status: 'passed', durationMs: 0 },
      { file: 'e2e/empty-month.spec.ts', title: 'exports an empty month', line: 5, status: 'skipped', durationMs: 120 },
    ]);
    assert.equal(parsePlaywrightReport({ config: {}, suites: [] }, { root, cwd: '/p/e2e' }).retries, null);
    report.config.projects.push({ ...report.config.projects[0], id: 'firefox', name: 'firefox', retries: 0 });
    assert.equal(parsePlaywrightReport(report, { root, cwd: '/p/e2e' }).retries, 2, 'the largest retries of the projects');
  });

  // @scenario e2e/stage :: Project path through a symlink
  test('parsePlaywrightReport: a project opened through a symlink still gets project-relative files', () => {
    const real = realpathSync(mkdtempSync(join(tmpdir(), 'sdd-kit-e2e-real-')));
    mkdirSync(join(real, 'e2e'));
    writeFileSync(join(real, 'e2e', 'two-sales.spec.ts'), "test('a', () => {});\n");
    const link = join(mkdtempSync(join(tmpdir(), 'sdd-kit-e2e-link-')), 'project');
    symlinkSync(real, link, 'dir');
    const report = { config: { projects: [{ retries: 0 }] }, suites: [{ title: 'two-sales.spec.ts', file: join(real, 'e2e', 'two-sales.spec.ts'), specs: [{ title: 'a', file: join(real, 'e2e', 'two-sales.spec.ts'), line: 1, tests: [{ status: 'expected' }] }] }] };
    const { tests } = parsePlaywrightReport(report, { root: link, cwd: join(link, 'e2e') });
    assert.deepEqual(tests.map((t) => t.file), ['e2e/two-sales.spec.ts']);
    const reverse = parsePlaywrightReport({ ...report, suites: [{ ...report.suites[0], specs: [{ ...report.suites[0].specs[0], file: join(link, 'e2e', 'two-sales.spec.ts') }] }] }, { root: real, cwd: join(real, 'e2e') });
    assert.deepEqual(reverse.tests.map((t) => t.file), ['e2e/two-sales.spec.ts'], 'the root by its real path, the file through the link');
  });

  // @scenario e2e/stage :: File outside the project keeps its relative path
  test('parsePlaywrightReport: a test file outside the project keeps its ../ path', () => {
    const base = realpathSync(mkdtempSync(join(tmpdir(), 'sdd-kit-e2e-out-')));
    mkdirSync(join(base, 'project'));
    mkdirSync(join(base, 'other'));
    writeFileSync(join(base, 'other', 'x.spec.ts'), "test('x', () => {});\n");
    const report = { config: { projects: [{ retries: 0 }] }, suites: [{ title: 'x.spec.ts', file: join(base, 'other', 'x.spec.ts'), specs: [{ title: 'x', file: join(base, 'other', 'x.spec.ts'), line: 1, tests: [{ status: 'expected' }] }] }] };
    const { tests } = parsePlaywrightReport(report, { root: join(base, 'project'), cwd: join(base, 'project') });
    assert.deepEqual(tests.map((t) => t.file), ['../other/x.spec.ts']);
  });

  // @scenario e2e/stage :: Test durations of several results are added
  test('parsePlaywrightReport: the duration of a test is the sum of its results', () => {
    const report = playwrightReport('/p/e2e', [{ ...SPECS.two, status: 'flaky', durations: [700, 300] }]);
    const { tests } = parsePlaywrightReport(report, { root: '/p', cwd: '/p/e2e' });
    assert.deepEqual(tests.map((t) => [t.title, t.durationMs]), [['exports two sales', 1000]]);
    report.suites[0].specs[0].tests.push({ ...report.suites[0].specs[0].tests[0], projectId: 'firefox', projectName: 'firefox' });
    assert.equal(parsePlaywrightReport(report, { root: '/p', cwd: '/p/e2e' }).tests[0].durationMs, 2000, 'the results of every project are added');
  });

  // @scenario e2e/stage :: Skipped test without results
  test('parsePlaywrightReport: a skipped test without results has duration 0', () => {
    const report = playwrightReport('/p/e2e', [{ ...SPECS.two, status: 'expected', durations: [1200] }, { ...SPECS.empty, status: 'skipped', durations: [] }]);
    const { tests } = parsePlaywrightReport(report, { root: '/p', cwd: '/p/e2e' });
    assert.deepEqual(tests.map((t) => [t.title, t.status, t.durationMs]), [['exports two sales', 'passed', 1200], ['exports an empty month', 'skipped', 0]]);
  });

  test('projectState: the app state leaves out the test folder; test files are fingerprinted one by one', () => {
    const root = e2eProject();
    const a = projectState(root, 'e2e');
    assert.match(a.appState, /^[0-9a-f]{64}$/);
    assert.deepEqual(Object.keys(a.testFiles).sort(), ['e2e/empty-month.spec.ts', 'e2e/helpers/sign-in.ts', 'e2e/playwright.config.ts', 'e2e/two-sales.spec.ts']);
    touch(root, 'e2e/two-sales.spec.ts');
    mkdirSync(join(root, 'e2e', 'test-results'));
    writeFileSync(join(root, 'e2e', 'test-results', 'trace.zip'), 'x');
    writeFileSync(join(root, C, RUNS_FILE), '{"runs":[]}');
    const b = projectState(root, 'e2e');
    assert.equal(b.appState, a.appState, 'test folder, Playwright output and openspec/ do not change the app state');
    assert.notEqual(b.testFiles['e2e/two-sales.spec.ts'], a.testFiles['e2e/two-sales.spec.ts']);
    assert.equal(b.testFiles['e2e/test-results/trace.zip'], undefined);
    touch(root, 'app/src/export.js');
    assert.notEqual(projectState(root, 'e2e').appState, a.appState);
    assert.equal(stateId(a.appState), a.appState.slice(0, 8));
  });
});

describe('e2e-run.mjs (design D3)', () => {
  test('runs Playwright in the test folder and records the run', () => {
    const root = e2eProject();
    const r = e2eRun(root, pwReport(root, { two: 'expected', empty: 'unexpected' }), ['--', '--project', 'chromium']);
    assert.equal(r.code, 1, 'the exit code of Playwright passes through');
    assert.deepEqual(r.calls.map(({ cwd, args, baseUrl }) => ({ cwd, args, baseUrl })), [
      // a child process reports its working folder by the real path (macOS: /var → /private/var)
      { cwd: realpathSync(join(root, 'e2e')), args: ['playwright', 'test', '--reporter=json', '--workers=2', ...OWN_FILES, '--project', 'chromium'], baseUrl: null },
    ]);
    const runs = runsOf(root);
    assert.equal(runs.length, 1);
    const [one] = runs;
    assert.match(one.at, /^\d{4}-\d\d-\d\dT/);
    assert.equal(one.retries, 0);
    assert.deepEqual(one.tests, [
      { file: 'e2e/two-sales.spec.ts', title: 'exports two sales', line: 5, refs: { scenarios: [{ capability: CAP, scenario: TWO }] }, status: 'passed', durationMs: 120 },
      { file: 'e2e/empty-month.spec.ts', title: 'exports an empty month', line: 5, refs: { scenarios: [{ capability: CAP, scenario: EMPTY }] }, status: 'failed', durationMs: 120 },
    ]);
    const now = projectState(root, 'e2e');
    assert.equal(one.appState, now.appState);
    assert.deepEqual(one.testFiles, now.testFiles);
    assert.match(r.out, /2 test\(s\): 1 passed, 1 failed, 0 skipped/);
    assert.match(r.out, /FAILED e2e\/empty-month\.spec\.ts:5 exports an empty month/);

    const again = e2eRun(root, pwReport(root, { two: 'expected' }));
    assert.equal(again.code, 0);
    assert.equal(runsOf(root).length, 2, 'every run is appended');

    const retried = e2eRun(root, pwReport(root, { two: 'expected' }, { retries: 2 }));
    assert.equal(runsOf(root).at(-1).retries, 2, 'the retries setting of the Playwright config is recorded');
    assert.match(retried.out, /retries 2;/);
    assert.match(retried.out, /retries must be 0/);
  });

  // @scenario e2e/stage :: Run and tests carry their durations
  test('records the durations of the run and of each test', () => {
    const root = e2eProject();
    const report = playwrightReport(join(root, 'e2e'), [{ ...SPECS.two, status: 'expected', durations: [1200] }], { stats: { duration: 987654 } });
    const r = e2eRun(root, report);
    assert.equal(r.code, 0, r.err);
    const [one] = runsOf(root);
    assert.equal(one.playwrightMs, 987654);
    assert.ok(Number.isInteger(one.durationMs) && one.durationMs >= 0 && one.durationMs < 60000, `durationMs is ${one.durationMs}`);
    assert.notEqual(one.durationMs, one.playwrightMs, 'durationMs is the wall clock, not stats.duration');
    assert.deepEqual(one.tests.map((t) => [t.title, t.durationMs]), [['exports two sales', 1200]]);

    const failing = e2eRun(root, playwrightReport(join(root, 'e2e'), [{ ...SPECS.two, status: 'unexpected', durations: [800] }], { stats: { duration: 1500 } }));
    assert.equal(failing.code, 1);
    const last = runsOf(root).at(-1);
    assert.equal(last.playwrightMs, 1500, 'a failing run carries its durations too');
    assert.ok(Number.isInteger(last.durationMs) && last.durationMs >= 0);
    assert.equal(last.tests[0].durationMs, 800);

    e2eRun(root, playwrightReport(join(root, 'e2e'), [{ ...SPECS.two, status: 'expected', durations: [100] }], { stats: { duration: 5000.6 } }));
    assert.equal(runsOf(root).at(-1).playwrightMs, 5001, 'a fractional stats.duration is rounded to whole milliseconds');
  });

  // @scenario e2e/stage :: Report without a run time
  test('a report without stats records durationMs and no playwrightMs', () => {
    const root = e2eProject();
    const r = e2eRun(root, playwrightReport(join(root, 'e2e'), [{ ...SPECS.two, status: 'expected' }], { stats: null }));
    assert.equal(r.code, 0, r.err);
    const [one] = runsOf(root);
    assert.ok(Number.isInteger(one.durationMs) && one.durationMs >= 0 && one.durationMs < 60000, `durationMs is ${one.durationMs}`);
    assert.equal('playwrightMs' in one, false);
  });

  // @scenario e2e/stage :: Console output has no durations
  test('the console output states no duration', () => {
    const root = e2eProject();
    const report = playwrightReport(join(root, 'e2e'), [{ ...SPECS.two, status: 'expected', durations: [1200] }, { ...SPECS.empty, status: 'expected', durations: [800] }], { stats: { duration: 5000 } });
    const r = e2eRun(root, report);
    assert.equal(r.code, 0, r.err);
    const lines = r.out.trimEnd().split('\n');
    assert.equal(lines.length, 3, r.out);
    assert.equal(lines[0], `sdd-kit e2e-run: npx playwright test --reporter=json --workers=2 ${OWN_FILES.join(' ')}  (in e2e/)`);
    assert.match(lines[1], /^sdd-kit e2e-run: 2 test\(s\): 2 passed, 0 failed, 0 skipped; retries 0; state [0-9a-f]{8}$/);
    assert.equal(lines[2], `sdd-kit e2e-run: run recorded in ${C}/${RUNS_FILE}`);
    // the state id is hex and could contain the digits of a duration by chance
    for (const line of lines) assert.doesNotMatch(line.replace(/state [0-9a-f]{8}$/, 'state'), /\d+\s*(ms|s)\b|duration|5000|1200|800/i);
  });

  test('sets E2E_BASE_URL when the developer starts the application', () => {
    const root = e2eProject({ record: e2eMd({ start: 'developer at http://localhost:4100' }) });
    const r = e2eRun(root, pwReport(root, { two: 'expected', empty: 'expected' }));
    assert.equal(r.code, 0, r.err);
    assert.equal(r.calls[0].baseUrl, 'http://localhost:4100');
  });

  test('--state prints the state id and records nothing', () => {
    const root = e2eProject();
    const r = e2eRun(root, null, ['--state']);
    assert.equal(r.code, 0, r.err);
    assert.equal(r.out.trim(), stateId(projectState(root, 'e2e').appState));
    assert.match(r.out.trim(), /^[0-9a-f]{8}$/);
    assert.deepEqual(r.calls, []);
    assert.equal(existsSync(join(root, C, RUNS_FILE)), false);
  });

  test('refuses without e2e.md, with skipped E2E, or a missing test folder', () => {
    const none = e2eProject({ record: null });
    assert.match(e2eRun(none, pwReport(none, { two: 'expected' })).err, /no e2e\.md/);
    const skipped = e2eProject({ record: '# E2E Stage\n\nMode: skipped\n' });
    const r = e2eRun(skipped, pwReport(skipped, { two: 'expected' }));
    assert.equal(r.code, 1);
    assert.match(r.err, /E2E is skipped/);
    assert.deepEqual(r.calls, []);
    const nofolder = e2eProject({ record: e2eMd().replace('Tests: e2e/', 'Tests: web/e2e/') });
    assert.match(e2eRun(nofolder, pwReport(nofolder, { two: 'expected' })).err, /"web\/e2e\/" does not exist/);
  });

  // @scenario e2e/tests :: Two workers by default
  test('Playwright gets --workers=2 when E2E_WORKERS is not set', () => {
    const root = e2eProject();
    const r = e2eRun(root, pwReport(root, { two: 'expected', empty: 'expected' }));
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(pwArgsOf(r), ['playwright', 'test', '--reporter=json', '--workers=2', ...OWN_FILES]);
    assert.equal(runsOf(root).length, 1);
  });

  test('an empty E2E_WORKERS counts as not set', () => {
    const root = e2eProject();
    const r = e2eRunWith('', root, pwReport(root, { two: 'expected', empty: 'expected' }));
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(workerArgs(pwArgsOf(r)), ['--workers=2']);
  });

  // @scenario e2e/tests :: Worker number from the environment
  test('E2E_WORKERS replaces the two workers', () => {
    const root = e2eProject();
    const r = e2eRunWith('4', root, pwReport(root, { two: 'expected', empty: 'expected' }));
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(pwArgsOf(r), ['playwright', 'test', '--reporter=json', '--workers=4', ...OWN_FILES]);
    assert.equal(pwArgsOf(r).includes('--workers=2'), false);

    const percent = e2eProject();
    const p = e2eRunWith('50%', percent, pwReport(percent, { two: 'expected', empty: 'expected' }));
    assert.equal(p.code, 0, p.err);
    assert.deepEqual(workerArgs(pwArgsOf(p)), ['--workers=50%']);
  });

  // @scenario e2e/tests :: Worker argument of the developer wins
  test('a --workers argument after -- wins over E2E_WORKERS and the default', () => {
    const root = e2eProject();
    const r = e2eRunWith('4', root, pwReport(root, { two: 'expected', empty: 'expected' }), ['--', '--workers=1']);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(pwArgsOf(r), ['playwright', 'test', '--reporter=json', ...OWN_FILES, '--workers=1']);

    const spaced = e2eProject();
    const s = e2eRun(spaced, pwReport(spaced, { two: 'expected', empty: 'expected' }), ['--', '--workers', '3', 'two-sales.spec.ts']);
    assert.equal(s.code, 0, s.err);
    assert.deepEqual(pwArgsOf(s), ['playwright', 'test', '--reporter=json', '--workers', '3', 'two-sales.spec.ts']);
  });

  // @scenario e2e/tests :: Short worker argument wins
  test('a -j argument after -- wins: no --workers is added', () => {
    const root = e2eProject();
    const r = e2eRun(root, pwReport(root, { two: 'expected', empty: 'expected' }), ['--', '-j', '1']);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(pwArgsOf(r), ['playwright', 'test', '--reporter=json', ...OWN_FILES, '-j', '1']);
    assert.deepEqual(pwArgsOf(r).filter((a) => a.startsWith('--workers')), []);

    const joined = e2eProject();
    const j = e2eRunWith('4', joined, pwReport(joined, { two: 'expected', empty: 'expected' }), ['--', '-j1']);
    assert.equal(j.code, 0, j.err);
    assert.deepEqual(pwArgsOf(j), ['playwright', 'test', '--reporter=json', ...OWN_FILES, '-j1']);
  });

  // @scenario e2e/tests :: Invalid worker number is refused
  test('an invalid E2E_WORKERS ends with an error before Playwright starts', () => {
    for (const value of ['many', '0', '-1', '1.5', '0%', '2 workers']) {
      const root = e2eProject();
      const r = e2eRunWith(value, root, pwReport(root, { two: 'expected', empty: 'expected' }));
      assert.notEqual(r.code, 0, `E2E_WORKERS=${value} was accepted`);
      assert.notEqual(r.code, null);
      assert.ok(r.err.includes('E2E_WORKERS'), `the error does not name E2E_WORKERS: ${r.err}`);
      assert.ok(r.err.includes(`"${value}"`), `the error does not name the value "${value}": ${r.err}`);
      assert.deepEqual(r.calls, [], 'Playwright was started');
      assert.equal(existsSync(join(root, C, RUNS_FILE)), false, 'a run was recorded');
    }
  });

  test('--help names the worker limit', () => {
    const r = spawnSync('node', [E2E_RUN, '--help'], { encoding: 'utf8' });
    assert.equal(r.status, 0);
    assert.match(r.stdout, /--workers=2/);
    assert.match(r.stdout, /E2E_WORKERS/);
  });

  test('a report that is not JSON records no run', () => {
    const root = e2eProject();
    const env = fakeEnv(root);
    writeFileSync(env.FAKE_PW_REPORT, 'Error: Cannot find module @playwright/test');
    const res = spawnSync('node', [E2E_RUN, '--change', CHANGE], { cwd: root, encoding: 'utf8', env });
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /no JSON report/);
    assert.equal(existsSync(join(root, C, RUNS_FILE)), false);
  });
});

// The selection of the change's E2E test files by e2e-run.mjs (openspec/changes/e2e-run-own-files).
const LOGIN_CAP = 'auth/login';
const ARCHIVED_LOGIN = 'openspec/changes/archive/2026-11-02-add-login';

/**
 * A temp git project whose E2E folder e2e/ holds export.spec.ts (a test of the change's listed scenario) and
 * login.spec.ts (a test of an archived change only).
 */
function ownFilesProject({ schema = 'lean', exportRefs } = {}) {
  const root = e2eProject({ schema, record: e2eMd({ scenarios: [`${CAP} :: Successful export`] }) });
  const write = (rel, content) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), content);
  };
  for (const f of ['two-sales.spec.ts', 'empty-month.spec.ts']) rmSync(join(root, 'e2e', f));
  write('e2e/export.spec.ts', specFile('exports two sales', exportRefs ?? [scenarioRef('Successful export')]));
  write('e2e/login.spec.ts', specFile('signs in', [scenarioRef('Successful login', LOGIN_CAP)]));
  write(`${ARCHIVED_LOGIN}/.openspec.yaml`, 'schema: lean\ncreated: 2026-11-02\n');
  write(`${ARCHIVED_LOGIN}/specs/${LOGIN_CAP}/spec.md`, '# Spec Delta\n\n## ADDED Requirements\n\n### Requirement: Login\nThe system SHALL sign the user in.\n\n#### Scenario: Successful login\n- **WHEN** the user signs in\n- **THEN** the dashboard opens\n');
  return root;
}
/** A report of the one export test. */
const exportReport = (root) => playwrightReport(join(root, 'e2e'), [{ file: 'export.spec.ts', title: 'exports two sales', line: 5, status: 'expected' }]);
/** The arguments after `playwright test --reporter=json` of the only Playwright call. */
const afterReporter = (r) => pwArgsOf(r).slice(3);
/** The exact pattern e2e-run.mjs passes for e2e/export.spec.ts (its path from the project root). */
const EXPORT_PATTERN = '/(?:^|\\/)e2e\\/export\\.spec\\.ts$/';
/**
 * A file argument read as Playwright 1.63 reads it (parseLocationArg, then forceRegExp): a trailing
 * `:line[:col]` is stripped; `/…/flags` becomes that regular expression, anything else `new RegExp(arg, 'gi')`.
 * Returns a test of an absolute file path.
 */
function playwrightFileFilter(arg) {
  const location = arg.match(/^(.*?):(\d+):?(\d+)?$/);
  const file = location ? location[1] : arg;
  const m = file.match(/^\/(.*)\/([gi]*)$/);
  const re = m ? new RegExp(m[1], m[2]) : new RegExp(file, 'gi');
  return (path) => {
    re.lastIndex = 0;
    return re.test(path);
  };
}

describe('e2e-run.mjs selects the change\'s E2E test files', () => {
  // @scenario e2e/tests :: Another change's E2E test is not run
  test("only the file that references the change's scenario is run", () => {
    const root = ownFilesProject();
    const r = e2eRun(root, exportReport(root));
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(afterReporter(r), ['--workers=2', EXPORT_PATTERN]);
    assert.equal(pwArgsOf(r).includes('login.spec.ts'), false);
    assert.equal(runsOf(root).length, 1);
  });

  // @scenario e2e/tests :: File with only a case reference is not selected
  test('a file whose only test carries a case reference is not run', () => {
    const root = ownFilesProject({ schema: 'clarify' });
    writeFileSync(join(root, 'e2e', 'old-export.spec.ts'), specFile('exports an empty month', [caseRef('Export of an empty month')]));
    const r = e2eRun(root, exportReport(root));
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(afterReporter(r), ['--workers=2', EXPORT_PATTERN]);
    assert.equal(pwArgsOf(r).some((a) => a.includes('old-export')), false);
  });

  // @scenario e2e/tests :: Title filter stays within the change's files
  test('a title filter after -- runs within the change\'s files', () => {
    const root = ownFilesProject();
    const r = e2eRun(root, exportReport(root), ['--', '-g', 'two sales']);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(afterReporter(r), ['--workers=2', EXPORT_PATTERN, '-g', 'two sales']);
    assert.equal(pwArgsOf(r).includes('login.spec.ts'), false);
  });

  // @scenario e2e/tests :: Options keep the selection
  test('options after -- keep the selection', () => {
    const root = ownFilesProject();
    const r = e2eRun(root, exportReport(root), ['--', '--workers', '4', '--headed']);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(afterReporter(r), [EXPORT_PATTERN, '--workers', '4', '--headed']);
    const project = e2eRun(root, exportReport(root), ['--', '--project=chromium', '--retries', '0']);
    assert.deepEqual(project.calls.at(-1).args.slice(3), ['--workers=2', EXPORT_PATTERN, '--project=chromium', '--retries', '0']);
  });

  // @scenario e2e/tests :: Files named after the separator are run as given
  test('a file after -- is run as given, with no file added', () => {
    const root = ownFilesProject();
    const report = playwrightReport(join(root, 'e2e'), [{ file: 'login.spec.ts', title: 'signs in', line: 5, status: 'expected' }]);
    const r = e2eRun(root, report, ['--', 'login.spec.ts']);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(afterReporter(r), ['--workers=2', 'login.spec.ts']);
    const withOption = e2eRun(root, report, ['--', '-g', 'signs in', 'login.spec.ts']);
    assert.deepEqual(withOption.calls.at(-1).args.slice(3), ['--workers=2', '-g', 'signs in', 'login.spec.ts']);
  });

  // @scenario e2e/tests :: The output names the selected files
  test('the first output line shows the Playwright command with the selected file', () => {
    const root = ownFilesProject();
    const r = e2eRun(root, exportReport(root));
    assert.equal(r.code, 0, r.err);
    assert.equal(r.out.split('\n')[0], `sdd-kit e2e-run: npx playwright test --reporter=json --workers=2 ${EXPORT_PATTERN}  (in e2e/)`);
  });

  // @scenario e2e/tests :: A file with a similar name is not run
  test('the exact pattern matches export.spec.ts and no file with a similar name', () => {
    const root = ownFilesProject();
    for (const f of ['bulk-export.spec.ts', 'export-spec-ts.js']) writeFileSync(join(root, 'e2e', f), specFile('signs in', [scenarioRef('Successful login', LOGIN_CAP)]));
    const r = e2eRun(root, exportReport(root));
    assert.equal(r.code, 0, r.err);
    const files = afterReporter(r).filter((a) => !a.startsWith('-'));
    assert.deepEqual(files, [EXPORT_PATTERN]);
    const matches = playwrightFileFilter(files[0]);
    assert.equal(matches(join(root, 'e2e', 'export.spec.ts')), true);
    assert.equal(matches(join(root, 'e2e', 'bulk-export.spec.ts')), false);
    assert.equal(matches(join(root, 'e2e', 'export-spec-ts.js')), false);
    // the reading the pattern replaces: the plain name also ran the files with a similar name
    const plain = playwrightFileFilter('export.spec.ts');
    assert.equal(plain(join(root, 'e2e', 'bulk-export.spec.ts')), true);
    assert.equal(plain(join(root, 'e2e', 'export-spec-ts.js')), true);
  });

  // @scenario e2e/tests :: A file in a subfolder keeps its folder
  test('a file in a subfolder is passed with its folder', () => {
    const root = ownFilesProject({ exportRefs: [scenarioRef('Successful login', LOGIN_CAP)] });
    mkdirSync(join(root, 'e2e', 'orders'));
    writeFileSync(join(root, 'e2e', 'orders', 'export.spec.ts'), specFile('exports two sales', [scenarioRef('Successful export')]));
    const report = playwrightReport(join(root, 'e2e'), [{ file: 'orders/export.spec.ts', title: 'exports two sales', line: 5, status: 'expected' }]);
    const r = e2eRun(root, report);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(afterReporter(r), ['--workers=2', '/(?:^|\\/)e2e\\/orders\\/export\\.spec\\.ts$/']);
    const matches = playwrightFileFilter(afterReporter(r)[1]);
    assert.equal(matches(join(root, 'e2e', 'orders', 'export.spec.ts')), true);
    assert.equal(matches(join(root, 'e2e', 'export.spec.ts')), false);
  });

  // @scenario e2e/tests :: A file of the same name in a subfolder is not run
  test('the pattern of e2e/export.spec.ts does not match e2e/orders/export.spec.ts', () => {
    const root = ownFilesProject();
    mkdirSync(join(root, 'e2e', 'orders'));
    writeFileSync(join(root, 'e2e', 'orders', 'export.spec.ts'), specFile('signs in', [scenarioRef('Successful login', LOGIN_CAP)]));
    const r = e2eRun(root, exportReport(root));
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(afterReporter(r), ['--workers=2', EXPORT_PATTERN]);
    const matches = playwrightFileFilter(EXPORT_PATTERN);
    assert.equal(matches(join(root, 'e2e', 'export.spec.ts')), true);
    assert.equal(matches(join(root, 'e2e', 'orders', 'export.spec.ts')), false);
  });

  // @scenario e2e/tests :: No E2E test of the change yet
  test('no file references the change: an error names the folder and the reference, Playwright is not started', () => {
    const root = ownFilesProject({ exportRefs: [] });
    const r = e2eRun(root, exportReport(root));
    assert.equal(r.code, 1, r.out + r.err);
    assert.match(r.err, /e2e\//);
    assert.ok(r.err.includes(`${AT}scenario ${CAP} :: Successful export`), r.err);
    assert.deepEqual(r.calls, [], 'Playwright was started');
    assert.equal(existsSync(join(root, C, RUNS_FILE)), false, 'a run was recorded');
    assert.equal(r.err.includes(`${AT}case`), false, r.err);
  });
});

describe('check-e2e archive checks (design D4)', () => {
  test('a change that needs E2E and has no run: the E2E stage has not run', () => {
    const r = archive(e2eProject());
    assertError(r, /the E2E stage has not run/);
  });

  test('skipped E2E has no archive checks', () => {
    const r = archive(e2eProject({ record: '# E2E Stage\n\nMode: skipped\n' }));
    assert.equal(r.ok, true, errors(r).join('\n'));
  });

  test('a green full run passes; a failing latest result names the case', () => {
    const root = e2eProject();
    e2eRun(root, pwReport(root, { two: 'expected', empty: 'expected' }));
    const ok = archive(root);
    assert.equal(ok.ok, true, errors(ok).join('\n'));
    e2eRun(root, pwReport(root, { two: 'unexpected' }));
    assertError(archive(root), new RegExp(`"${TWO}".*latest E2E result is failed`));
  });

  // @scenario e2e/stage :: Accepted case names a listed scenario
  test('an accepted listed scenario needs its test but no passing result', () => {
    const root = e2eProject({ record: e2eMd({ accepted: [`${CAP} :: ${TWO} — export service sandbox is down`] }) });
    const format = run(root, 'format');
    assert.equal(format.ok, true, errors(format).join('\n'));
    e2eRun(root, pwReport(root, { two: 'skipped', empty: 'expected' }));
    const r = archive(root);
    assert.equal(r.ok, true, errors(r).join('\n'));
    assertNoError(r, new RegExp(TWO));
  });

  test('a skipped test of a case that is not accepted is reported', () => {
    const root = e2eProject();
    e2eRun(root, pwReport(root, { two: 'skipped', empty: 'expected' }));
    assertError(archive(root), new RegExp(`"${TWO}".*skipped.*not under "## Accepted cases"`));
  });

  test('project files changed after the latest run; the no-new-run decision for that state', () => {
    const root = e2eProject();
    e2eRun(root, pwReport(root, { two: 'expected', empty: 'expected' }));
    touch(root, 'app/src/export.js');
    assertError(archive(root), /project files changed after the latest E2E run/);
    const id = stateId(projectState(root, 'e2e').appState);
    writeFileSync(join(root, C, E2E_FILE), e2eMd({ noNewRun: [`${id} — comment typo in the export`] }));
    const r = archive(root);
    assert.equal(r.ok, true, errors(r).join('\n'));
  });

  test('a run file that is not JSON is reported', () => {
    const root = e2eProject();
    writeFileSync(join(root, C, RUNS_FILE), '{ not json');
    assertError(archive(root), /e2e-runs\.json is not valid JSON/);
  });

  // @scenario e2e/tests :: Listed scenario that does not exist is reported
  test('a listed scenario that is not in the delta specs is named', () => {
    const root = e2eProject({ schema: 'clarify', record: e2eMd({ scenarios: [`${CAP} :: Successful export`, `${CAP} :: Export starts`] }) });
    const r = archive(root);
    assertError(r, /listed scenario "Export starts" \(inventory\/sale-export\) is not a scenario of the change's delta specs/);
    assertNoError(r, /"Successful export".*(not a scenario|no E2E test)/);
  });

  // @scenario e2e/tests :: Unit test does not count as E2E coverage
  test('a listed scenario referenced only by a unit test outside the E2E folder has no E2E test', () => {
    const root = e2eProject();
    writeFileSync(join(root, 'e2e', 'two-sales.spec.ts'), specFile('exports two sales', []));
    mkdirSync(join(root, 'tests'));
    writeFileSync(join(root, 'tests', 'export.test.mjs'), [scenarioRef(TWO), `test('two sales', () => {});`, ''].join('\n'));
    const r = archive(root);
    assertError(r, new RegExp(`E2E scenario "${TWO}" \\(inventory/sale-export\\) has no E2E test`));
    assertNoError(r, new RegExp(`"${EMPTY}".*no E2E test`));
  });

  // @scenario e2e/tests :: Scenario that is not listed needs no E2E test
  test('a delta scenario that e2e.md does not list needs no E2E test', () => {
    const root = e2eProject({ record: e2eMd({ scenarios: [`${CAP} :: ${TWO}`] }) });
    rmSync(join(root, 'e2e', 'empty-month.spec.ts'));
    e2eRun(root, pwReport(root, { two: 'expected' }));
    const r = archive(root);
    assertNoError(r, new RegExp(EMPTY));
    assert.equal(r.ok, true, errors(r).join('\n'));
  });

  // @scenario e2e/tests :: Case reference does not cover a listed scenario
  test('a listed scenario whose only E2E test carries a case reference has no E2E test', () => {
    const root = e2eProject();
    writeFileSync(join(root, 'e2e', 'two-sales.spec.ts'), specFile('exports two sales', [caseRef(TWO)]));
    const r = archive(root);
    assertError(r, new RegExp(`E2E scenario "${TWO}" \\(inventory/sale-export\\) has no E2E test`));
    assertNoError(r, new RegExp(`"${EMPTY}".*no E2E test`));
  });

  test('a listed scenario without a test in the folder is named (clarify)', () => {
    const root = e2eProject({ schema: 'clarify', record: e2eMd({ scenarios: [`${CAP} :: Successful export`] }) });
    writeFileSync(join(root, 'e2e', 'two-sales.spec.ts'), specFile('exports two sales', []));
    assertError(archive(root), /E2E scenario "Successful export" \(inventory\/sale-export\) has no E2E test/);
  });

  test('a listed scenario covered and green passes (lean)', () => {
    const root = e2eProject({ schema: 'lean', record: e2eMd({ scenarios: [`${CAP} :: Successful export`] }) });
    e2eRun(root, pwReport(root, { two: 'expected' }));
    const r = archive(root);
    assert.equal(r.ok, true, errors(r).join('\n'));
  });

  // @scenario e2e/tests :: Automatic retries are reported
  test('a recorded run made with retries: 2 is reported', () => {
    const root = e2eProject({ record: e2eMd({ scenarios: [`${CAP} :: ${TWO}`] }) });
    const now = projectState(root, 'e2e');
    const runs = {
      runs: [
        {
          at: '2026-10-26T10:00:00.000Z',
          retries: 2,
          tests: [{ file: 'e2e/two-sales.spec.ts', title: 'exports two sales', line: 5, refs: { scenarios: [{ capability: CAP, scenario: TWO }] }, status: 'passed' }],
          appState: now.appState,
          testFiles: now.testFiles,
        },
      ],
    };
    writeFileSync(join(root, C, RUNS_FILE), JSON.stringify(runs, null, 2));
    assertError(archive(root), /the E2E run of 2026-10-26T10:00:00\.000Z was made with retries: 2; retries must be 0/);
    runs.runs[0].retries = 0;
    writeFileSync(join(root, C, RUNS_FILE), JSON.stringify(runs, null, 2));
    const ok = archive(root);
    assert.equal(ok.ok, true, errors(ok).join('\n'));
  });

  // @scenario e2e/stage :: Old run without durations passes
  test('a run recorded without durations passes the archive checks', () => {
    const root = e2eProject({ record: e2eMd({ scenarios: [`${CAP} :: ${TWO}`] }) });
    const now = projectState(root, 'e2e');
    const runs = {
      runs: [
        {
          at: '2026-10-26T10:00:00.000Z',
          retries: 0,
          tests: [{ file: 'e2e/two-sales.spec.ts', title: 'exports two sales', line: 5, refs: { scenarios: [{ capability: CAP, scenario: TWO }] }, status: 'passed' }],
          appState: now.appState,
          testFiles: now.testFiles,
        },
      ],
    };
    writeFileSync(join(root, C, RUNS_FILE), JSON.stringify(runs, null, 2));
    const r = archive(root);
    assert.equal(r.ok, true, errors(r).join('\n'));
    assertNoError(r, /2026-10-26T10:00:00\.000Z|duration/i);
  });

  // @scenario e2e/stage :: Rerun of a test fixed in its own file completes the stage
  test('a rerun of only the test fixed in its own file completes the stage', () => {
    const root = e2eProject();
    e2eRun(root, pwReport(root, { two: 'unexpected', empty: 'expected' }));
    assertError(archive(root), new RegExp(`"${TWO}".*latest E2E result is failed`));
    writeFileSync(join(root, 'e2e', 'two-sales.spec.ts'), specFile('exports two sales', [scenarioRef(TWO)], "await page.getByRole('button', { name: 'Export' }).click();"));
    assertError(archive(root), new RegExp(`"${TWO}".*after the change of its test file e2e/two-sales\\.spec\\.ts`));
    const rerun = e2eRun(root, pwReport(root, { two: 'expected' }), ['--', 'two-sales.spec.ts']);
    assert.equal(rerun.code, 0, rerun.err);
    const r = archive(root);
    assert.equal(r.ok, true, errors(r).join('\n'));
  });

  // @scenario e2e/stage :: Shared E2E helper change needs every test again
  test('a change of a shared helper in the E2E folder needs every test again', () => {
    const root = e2eProject();
    e2eRun(root, pwReport(root, { two: 'expected', empty: 'expected' }));
    touch(root, 'e2e/helpers/sign-in.ts');
    e2eRun(root, pwReport(root, { two: 'expected' }), ['--', 'two-sales.spec.ts']);
    const r = archive(root);
    assertError(r, new RegExp(`"${EMPTY}".*has no valid E2E result after the change of the shared E2E file\\(s\\) e2e/helpers/sign-in\\.ts`));
    assertNoError(r, new RegExp(`"${TWO}"`));
  });

  // @scenario e2e/stage :: Application fix needs every test again
  test('an application fix needs every test again', () => {
    const root = e2eProject();
    e2eRun(root, pwReport(root, { two: 'unexpected', empty: 'expected' }));
    touch(root, 'app/src/export.js');
    e2eRun(root, pwReport(root, { two: 'expected' }), ['--', 'two-sales.spec.ts']);
    const r = archive(root);
    assertError(r, new RegExp(`"${EMPTY}".*has no valid E2E result after the latest application change`));
    assertNoError(r, new RegExp(`"${TWO}"`));
    assertNoError(r, /project files changed after the latest E2E run/);
    e2eRun(root, pwReport(root, { two: 'expected', empty: 'expected' }));
    const ok = archive(root);
    assert.equal(ok.ok, true, errors(ok).join('\n'));
  });
});
