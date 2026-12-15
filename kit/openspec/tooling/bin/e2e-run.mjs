#!/usr/bin/env node
// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// Runs the E2E tests of a change and records the run (openspec/protocols/e2e.md). The only way E2E results
// reach the change: check-e2e trusts nothing else.
//   node openspec/tooling/bin/e2e-run.mjs --change <name> [-- <playwright args>]
//   node openspec/tooling/bin/e2e-run.mjs --change <name> --state
// Reads e2e.md of the change (the "Tests:" folder and "Start:"), runs `npx playwright test --reporter=json
// --workers=2 [files] [args]` in the test folder (with E2E_BASE_URL set when the developer starts the application), and appends
// the run to <change>/e2e-runs.json: the result of each test with the @case / @scenario references above it,
// the retries setting, the durations of the run and of each test (written only to the file, never printed),
// and the fingerprints of the project (lib/e2e-runs.mjs). Playwright's exit code is passed through: a run
// with a failing test is still recorded.
// Files: only the change's E2E test files run. Without a file or folder argument after `--` the script selects
// them itself: the files of the test folder that reference (@case / @scenario) an item of the change that needs
// E2E (lib/e2e-items.mjs, the items of check-e2e's coverage), each passed as an exact pattern of its path from
// the project root, `/(?:^|\/)<escaped path>$/` such as `/(?:^|\/)e2e\/export\.spec\.ts$/` (Playwright reads a
// plain name as an unanchored, case-insensitive regular expression, so `export.spec.ts` would also run
// `bulk-export.spec.ts`; the folder keeps `orders/export.spec.ts` out), before the developer's arguments, so
// options such as -g "<title>" or --headed run within them. A file or folder argument after `--` (not an option,
// not the value of an option such as -g <title> or --workers <n>) is the developer's choice: the arguments go to
// Playwright as given, no file added. When no file of the folder references an item of the change, the script
// stops with an error naming the folder and the reference to write: Playwright is not started, no run recorded.
// Workers: two, so a run does not take the whole machine. E2E_WORKERS replaces the number (a positive whole
// number or a percentage such as 50%); a --workers or -j argument after `--` wins over both.
// --state prints the current state id, for "## No new run needed" in e2e.md.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { parseArgs } from '../lib/report.mjs';
import { findRoot, changeDir, changeSchema, readChangeFile } from '../lib/project.mjs';
import { parseE2eRecord, E2E_FILE, SKIPPED, MODES } from '../lib/e2e-record.mjs';
import { normFolder, projectState, stateId, parsePlaywrightReport, withRefs, appendRun } from '../lib/e2e-runs.mjs';
import { e2eItems, e2eTestFiles, refKeyword } from '../lib/e2e-items.mjs';

const NAME = 'sdd-kit e2e-run';
const WORKERS_ENV = 'E2E_WORKERS';
const DEFAULT_WORKERS = '2';
// Playwright options that take the next argument as their value (an `--option=value` form holds it itself);
// -u, --update-snapshots and --only-changed take an optional value, which Playwright reads from the next argument too.
const VALUE_OPTIONS = new Set(['-g', '--grep', '--grep-invert', '-j', '--workers', '--project', '-c', '--config', '--reporter', '--retries', '--timeout', '--global-timeout', '--max-failures', '--repeat-each', '--shard', '--output', '--trace', '--tsconfig', '--ui-host', '--ui-port', '--test-list', '--test-list-invert', '-u', '--update-snapshots', '--update-source-method', '--only-changed']);
const USAGE = `Usage: e2e-run.mjs --change <name> [--root <dir>] [-- <playwright args>]
       e2e-run.mjs --change <name> --state

Runs \`npx playwright test --reporter=json --workers=2\` in the E2E test folder named in ${E2E_FILE} and
records the run in the change's e2e-runs.json. Only the change's E2E test files run: the script selects the
files of the folder that reference (@case / @scenario) a case or scenario of the change that needs E2E and
passes each as an exact pattern of its path from the project root, /(?:^|\\/)<escaped path>$/
(e2e/export.spec.ts: /(?:^|\\/)e2e\\/export\\.spec\\.ts$/), so a file with a similar name or in another
folder does not run, before the arguments after \`--\`. Options after \`--\` (such as -g "<title>" or
--headed) run within those files; a file or folder argument after \`--\` is run as given, with no file
added. Without a file that references the change the script stops before Playwright starts. --state
prints the current state id for "## No new run needed".

Workers: Playwright runs with two workers. The environment variable ${WORKERS_ENV} replaces the number (a
positive whole number or a percentage such as 50%); a --workers or -j argument after \`--\` wins over both.`;

function fail(message, code = 1) {
  console.error(`${NAME}: ${message}`);
  process.exit(code);
}

const argv = process.argv.slice(2);
const dash = argv.indexOf('--');
const own = dash === -1 ? argv : argv.slice(0, dash);
const passThrough = dash === -1 ? [] : argv.slice(dash + 1);
const args = parseArgs(own, ['state', 'help']);
if (args.help) {
  console.log(USAGE);
  process.exit(0);
}
if (!args.change) fail(`--change is required\n\n${USAGE}`);

const root = args.root || findRoot();
if (!root) fail('no openspec/ directory found (run inside the project or pass --root)');
if (!existsSync(changeDir(root, args.change))) fail(`change "${args.change}" not found`);

const content = readChangeFile(root, args.change, E2E_FILE);
if (content === null) fail(`the change has no ${E2E_FILE}: record the E2E decision first (openspec/protocols/e2e.md)`);
const record = parseE2eRecord(content);
if (record.mode === SKIPPED) fail(`E2E is skipped for this change (${E2E_FILE}: "Mode: ${SKIPPED}"); nothing to run`);
if (!MODES.includes(record.mode)) fail(`${E2E_FILE} has no valid mode (allowed: ${MODES.join(', ')})`);
if (!record.tests) fail(`${E2E_FILE} names no E2E test folder ("Tests:")`);
const folder = normFolder(record.tests);
const cwd = join(root, folder);
if (!folder || !existsSync(cwd) || !statSync(cwd).isDirectory()) fail(`the E2E test folder "${record.tests}" does not exist`);

if (args.state) {
  console.log(stateId(projectState(root, folder).appState));
  process.exit(0);
}

const env = { ...process.env };
if (record.start?.kind === 'developer') {
  if (!record.start.url) fail(`${E2E_FILE}: the developer starts the application, but the application address is missing`);
  env.E2E_BASE_URL = record.start.url;
}

// Checked before anything is started or created: an invalid value records no run.
const workers = workersSetting();
const files = namesFiles(passThrough) ? [] : changeFiles();

// The JSON reporter writes to PLAYWRIGHT_JSON_OUTPUT_NAME when set, otherwise to stdout.
const tmp = mkdtempSync(join(tmpdir(), 'sdd-kit-e2e-'));
const reportFile = join(tmp, 'report.json');
env.PLAYWRIGHT_JSON_OUTPUT_NAME = reportFile;
const pwArgs = ['playwright', 'test', '--reporter=json', ...workerArgs(passThrough), ...files, ...passThrough];
console.log(`${NAME}: npx ${pwArgs.join(' ')}  (in ${folder}/)`);
const started = performance.now();
const res = spawnSync('npx', pwArgs, { cwd, env, encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'], maxBuffer: 512 * 1024 * 1024 });
const durationMs = Math.round(performance.now() - started);
if (res.error) {
  rmSync(tmp, { recursive: true, force: true });
  fail(`could not run npx: ${res.error.message}`);
}
const code = res.status ?? 1;

let report = null;
const sources = [existsSync(reportFile) ? readFileSync(reportFile, 'utf8') : null, res.stdout ?? ''];
rmSync(tmp, { recursive: true, force: true });
for (const text of sources) {
  if (!text) continue;
  report = parseJson(text);
  if (report) break;
}
if (!report) {
  if (res.stdout) process.stderr.write(res.stdout.slice(-4000));
  fail(`Playwright produced no JSON report (exit code ${code}); no run recorded`, code || 1);
}

const parsed = parsePlaywrightReport(report, { root, cwd });
for (const e of report.errors ?? []) console.error(`${NAME}: Playwright error: ${firstLine(e.message ?? e.value ?? JSON.stringify(e))}`);
if (!parsed.tests.length) fail(`no test ran (exit code ${code}); no run recorded`, code || 1);

const state = projectState(root, folder);
const run = {
  at: new Date().toISOString(),
  retries: parsed.retries,
  durationMs,
  ...(Number.isFinite(report.stats?.duration) ? { playwrightMs: Math.round(report.stats.duration) } : {}),
  tests: withRefs(root, parsed.tests),
  appState: state.appState,
  testFiles: state.testFiles,
};
const file = appendRun(root, args.change, run);

const count = (s) => run.tests.filter((t) => t.status === s).length;
console.log(
  `${NAME}: ${run.tests.length} test(s): ${count('passed')} passed, ${count('failed')} failed, ${count('skipped')} skipped; retries ${run.retries ?? 'unknown'}; state ${stateId(run.appState)}`,
);
for (const t of run.tests.filter((x) => x.status === 'failed')) console.log(`  FAILED ${t.file}:${t.line} ${t.title}`);
const unreferenced = run.tests.filter((t) => !t.refs.cases.length && !t.refs.scenarios.length);
if (unreferenced.length) console.log(`  ${unreferenced.length} test(s) carry no @case / @scenario reference`);
if (run.retries !== 0) console.log(`  retries must be 0: set "retries: 0" in the Playwright config`);
console.log(`${NAME}: run recorded in ${relative(root, file)}`);
process.exit(code);

/**
 * The change's E2E test files, as exact patterns of their paths from the project root: the files that
 * reference an item of the change that needs E2E. Ends the script when there is none.
 */
function changeFiles() {
  const { items } = e2eItems(root, args.change, record, changeSchema(root, args.change));
  const found = e2eTestFiles(root, folder, items).map((f) => exactPattern(f.file));
  if (found.length) return found;
  const reference = items.length
    ? `"${refKeyword(items[0].kind)} ${items[0].capability} :: ${items[0].name}"`
    : '"@case <capability-path> :: <case name>" or "@scenario <capability-path> :: <Scenario name>" of a case or scenario that needs E2E';
  fail(
    `no test in ${folder}/ references a case or scenario of the change that needs E2E: write the change's E2E tests in ${folder}/ with ${reference} above each test; Playwright was not started and no run is recorded`,
  );
}

/**
 * The exact pattern of a file for Playwright: `/(?:^|\/)<path>$/`, the path from the project root (the test
 * folder, then the path in it) with forward slashes, regular-expression characters escaped and `/` as `\/`.
 * Playwright reads a `/…/` argument as the regular expression itself (any other argument as an unanchored,
 * case-insensitive one), tested on the absolute path: the pattern matches that file alone, neither
 * `bulk-export.spec.ts` nor `orders/export.spec.ts` for `e2e/export.spec.ts`.
 */
function exactPattern(rel) {
  const path = rel.replace(/\\/g, '/').replace(/[\\^$.*+?()[\]{}|]/g, '\\$&').replace(/\//g, '\\/');
  return `/(?:^|\\/)${path}$/`;
}

/** True when the developer's arguments name a file or folder: a positional argument, not an option's value. */
function namesFiles(developerArgs) {
  for (let i = 0; i < developerArgs.length; i++) {
    const a = developerArgs[i];
    if (!a.startsWith('-')) return true;
    if (VALUE_OPTIONS.has(a)) i++;
  }
  return false;
}

/** The worker number for Playwright: E2E_WORKERS when set, otherwise the default. Ends the script on an invalid value. */
function workersSetting() {
  const value = (process.env[WORKERS_ENV] ?? '').trim();
  if (!value) return DEFAULT_WORKERS;
  if (!/^0*[1-9]\d*%?$/.test(value)) {
    fail(`${WORKERS_ENV} is "${value}": it must be a positive whole number or a percentage such as 50%; Playwright was not started and no run is recorded`);
  }
  return value;
}

/** The worker argument to add: none when the developer's arguments already set the workers (--workers, -j). */
function workerArgs(developerArgs) {
  const own = developerArgs.some((a) => a === '--workers' || a.startsWith('--workers=') || /^-j(\d.*)?$/.test(a));
  return own ? [] : [`--workers=${workers}`];
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    const start = text.search(/^\{/m);
    if (start === -1) return null;
    try {
      return JSON.parse(text.slice(start));
    } catch {
      return null;
    }
  }
}

function firstLine(s) {
  return String(s).split('\n')[0];
}
