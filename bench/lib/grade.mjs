// The grade of one bench feature (spec bench/grading): the hidden acceptance tests, the state of the change and the
// verdict, written to `<outDir>/grade.json`.
//
//   gradeFeature({ result, acceptanceDir, outDir, runNode, runPlaywright, log })
//       result: { feature, change, projectDir, stopped } of drive.mjs runFeature; returns the grade and writes
//       grade.json: { feature, change, archived, tasks: { done, total }, stopped, acceptance: { passed, total,
//       failed }, verdict }. `stopped` is the stop reason or `none`; `verdict` is `pass` when the change is archived,
//       every task is done and every acceptance test passes (at least one), otherwise `fail`.
//   runAcceptance({ projectDir, acceptanceDir, runNode, runPlaywright, log })
//       copies `*.test.mjs` into `<project>/.bench-acceptance/` and `*.spec.mjs` into
//       `<project>/e2e/.bench-acceptance/`, runs each file alone, and sums the counts. With the stop reason `setup`
//       gradeFeature does not call it: acceptance is { passed: 0, total: 0, failed: [] }.
//   parseTap(text, file)                   the counts of one `node --test --test-reporter=tap` run of `file`
//   parsePlaywrightReport(report, file)    the counts of one Playwright JSON report of `file`
//
// Each file runs alone, so a file that does not load fails only itself: it counts as one failed test named after
// the file (node reports it as a test named after the path; Playwright reports no test and a top-level error).
// The test runs are injectable (runNode, runPlaywright) so the tests need no browser; Playwright runs only when
// there is a spec file. `log(text)` receives each run's command, exit status and output (for run.log).
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { changeState } from './drive.mjs';

/** A test file of the acceptance tests may run this long before it counts as failed. */
const RUN_TIMEOUT_MS = 10 * 60_000;

/** The environment of a test run: without the test runner's own context, so a bench run inside `node --test` (the
 * repository's tests) does not make the acceptance run talk the runner's internal protocol instead of TAP. */
function testEnv(env = process.env) {
  const out = { ...env };
  delete out.NODE_TEST_CONTEXT;
  return out;
}

/** `node --test --test-reporter=tap <file>` in the project copy. */
export function defaultRunNode(projectDir, file) {
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], {
    cwd: projectDir,
    encoding: 'utf8',
    env: testEnv(),
    timeout: RUN_TIMEOUT_MS,
    maxBuffer: 64 * 1024 * 1024,
  });
  return { status: r.status, output: `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `\n${r.error.message}` : ''}`, tap: r.stdout ?? '' };
}

/** `npx playwright test <file> --reporter=json` in the project copy; the report goes to a temporary file. */
export function defaultRunPlaywright(projectDir, file) {
  const dir = mkdtempSync(join(tmpdir(), 'bench-playwright-'));
  const reportFile = join(dir, 'report.json');
  try {
    const r = spawnSync('npx', ['playwright', 'test', file, '--reporter=json'], {
      cwd: projectDir,
      encoding: 'utf8',
      env: { ...testEnv(), PLAYWRIGHT_JSON_OUTPUT_NAME: reportFile },
      timeout: RUN_TIMEOUT_MS,
      maxBuffer: 64 * 1024 * 1024,
    });
    let report = null;
    try {
      report = JSON.parse(readFileSync(reportFile, 'utf8'));
    } catch {
      // no report: the file counts as one failed test
    }
    return { status: r.status, output: `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `\n${r.error.message}` : ''}`, report };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const loadFailure = (file) => ({ passed: 0, total: 1, failed: [file] });

/**
 * The counts of a TAP run of one file. Only leaf tests count: a test point is a suite when the test point before it
 * is deeper. A test point with a SKIP or TODO directive does not pass. A test point named after the file (node's
 * report of a file that does not load), or a run without any test point, gives one failed test named after the file.
 */
export function parseTap(text, file) {
  const points = [];
  for (const line of String(text ?? '').split('\n')) {
    const m = /^( *)(not ok|ok) \d+(?: - (.*))?$/.exec(line);
    if (!m) continue;
    let name = (m[3] ?? '').trim();
    const directive = /\s+#\s+(SKIP|TODO)\b.*$/i.exec(name);
    if (directive) name = name.slice(0, directive.index);
    name = name.replace(/\\#/g, '#');
    points.push({ depth: m[1].length, ok: m[2] === 'ok' && !directive, name });
  }
  const leaves = points.filter((p, i) => !(i > 0 && points[i - 1].depth > p.depth));
  if (!leaves.length) return loadFailure(file);
  const counts = { passed: 0, total: 0, failed: [] };
  for (const leaf of leaves) {
    const named = leaf.name === file || leaf.name.endsWith(`/${file}`);
    counts.total += 1;
    if (leaf.ok && !named) counts.passed += 1;
    else counts.failed.push(named ? file : leaf.name);
  }
  return counts;
}

/**
 * The counts of a Playwright JSON report of one file: each test of each spec, nested suites included; a test passes
 * with the status `expected` or `flaky`. A report without any test (a file that does not load) or no report gives
 * one failed test named after the file.
 */
export function parsePlaywrightReport(report, file) {
  const counts = { passed: 0, total: 0, failed: [] };
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        counts.total += 1;
        if (t.status === 'expected' || t.status === 'flaky') counts.passed += 1;
        else counts.failed.push(spec.title);
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of report?.suites ?? []) walk(suite);
  return counts.total ? counts : loadFailure(file);
}

const add = (a, b) => ({ passed: a.passed + b.passed, total: a.total + b.total, failed: [...a.failed, ...b.failed] });

/** Copies the acceptance files into the project copy and runs each alone; returns the summed counts. */
export function runAcceptance({ projectDir, acceptanceDir, runNode = defaultRunNode, runPlaywright = defaultRunPlaywright, log = () => {} }) {
  let counts = { passed: 0, total: 0, failed: [] };
  const files = existsSync(acceptanceDir) ? readdirSync(acceptanceDir).sort() : [];
  const nodeFiles = files.filter((f) => f.endsWith('.test.mjs'));
  const specFiles = files.filter((f) => f.endsWith('.spec.mjs'));
  if (nodeFiles.length) mkdirSync(join(projectDir, '.bench-acceptance'), { recursive: true });
  if (specFiles.length) mkdirSync(join(projectDir, 'e2e', '.bench-acceptance'), { recursive: true });
  for (const f of nodeFiles) copyFileSync(join(acceptanceDir, f), join(projectDir, '.bench-acceptance', f));
  for (const f of specFiles) copyFileSync(join(acceptanceDir, f), join(projectDir, 'e2e', '.bench-acceptance', f));
  for (const f of nodeFiles) {
    const rel = `.bench-acceptance/${f}`;
    const r = runNode(projectDir, rel);
    log(`acceptance: node --test --test-reporter=tap ${rel} (exit ${r.status})\n${String(r.output ?? '').trimEnd()}`);
    counts = add(counts, parseTap(r.tap ?? r.output, f));
  }
  for (const f of specFiles) {
    const rel = `e2e/.bench-acceptance/${f}`;
    const r = runPlaywright(projectDir, rel);
    log(`acceptance: npx playwright test ${rel} --reporter=json (exit ${r.status})\n${String(r.output ?? '').trimEnd()}`);
    counts = add(counts, parsePlaywrightReport(r.report, f));
  }
  return counts;
}

/** `pass` when the change is archived, every task is done and every acceptance test passes. */
export function verdictOf({ archived, tasks, acceptance }) {
  const tasksDone = tasks.done === tasks.total;
  const testsPass = acceptance.total > 0 && acceptance.passed === acceptance.total;
  return archived && tasksDone && testsPass ? 'pass' : 'fail';
}

/** Grades a feature after its run and writes `<outDir>/grade.json`. */
export function gradeFeature({ result, acceptanceDir, outDir, runNode, runPlaywright, log }) {
  const dir = result.projectDir;
  const state = dir ? changeState(dir, result.change) : { archived: false, doneTasks: 0, openTasks: 0 };
  const acceptance =
    result.stopped === 'setup' || !dir
      ? { passed: 0, total: 0, failed: [] }
      : runAcceptance({ projectDir: dir, acceptanceDir, runNode, runPlaywright, log });
  const grade = {
    feature: result.feature,
    change: result.change,
    archived: state.archived,
    tasks: { done: state.doneTasks, total: state.doneTasks + state.openTasks },
    stopped: result.stopped ?? 'none',
    acceptance,
  };
  grade.verdict = verdictOf(grade);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'grade.json'), `${JSON.stringify(grade, null, 2)}\n`);
  return grade;
}
