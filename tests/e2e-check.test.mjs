// check-e2e and pruning (openspec/changes/fewer-e2e-tests): result validity counts the test files recorded by every
// change's runs, active or archived (design D5), so deleting or tagging the tests of an archived change leaves the
// results of an open change valid; and the coverage check applies only before the archive (design D4): doctor and the
// archive gate of another change say nothing about a pruned archived change.
// The validity tests build a temp git project with an open change and an archived change, record the open change's
// runs with e2e-run.mjs and a fake `npx`, and call check-e2e in archive mode. The coverage tests copy a fixture
// project and the kit's openspec/ and run the archive gate and doctor as processes.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { checkE2e } from '../kit/openspec/tooling/checks/check-e2e.mjs';
import { playwrightReport, runE2e } from './helpers/e2e.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const E2E_RUN = join(REPO, 'kit', 'openspec', 'tooling', 'bin', 'e2e-run.mjs');
// The worker limit of e2e-run.mjs reads E2E_WORKERS: a value of the developer's shell must not reach the tests.
delete process.env.E2E_WORKERS;

// `AT` builds the marker keywords at run time, so no line of this file starts with a marker.
const AT = '@';
const OPEN = 'add-refunds';
const O = `openspec/changes/${OPEN}`;
const ARCHIVED = '2026-11-20-sale-export';
const A = `openspec/changes/archive/${ARCHIVED}`;
const REFUNDS_CAP = 'inventory/refunds';
const REFUND = 'Refund of a paid sale';
const EXPORT_CAP = 'inventory/sale-export';
const scenarioRef = (cap, name) => `// ${AT}scenario ${cap} :: ${name}`;

function write(root, rel, content) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), content);
}
/** An E2E spec file whose single test starts on line 5, with `refs` (marker lines) above it. */
function specFile(title, refs) {
  return [`import { test } from '@playwright/test';`, `import { signIn } from './helpers/sign-in';`, '', ...refs, `test('${title}', async ({ page }) => {`, '  await signIn(page);', '});', ''].join('\n');
}
const E2E_MD = '# E2E Stage\n\nMode: real backend\nTests: e2e/\nStart: command `npm run e2e:serve`\n';

// the tests of the open change and of the archived change, by key
const SPECS = {
  refunds: { file: 'refunds.spec.ts', title: 'refunds a paid sale', line: 5 },
  errors: { file: 'export-errors.spec.ts', title: 'rejects an empty month', line: 5 },
  export: { file: 'export.spec.ts', title: 'exports the two paid sales of March 2026', line: 5 },
};

/** The delta spec of one requirement with the scenarios `names`. */
const delta = (names) => `# Spec Delta\n\n## ADDED Requirements\n\n### Requirement: Refunds\nThe system SHALL refund a paid sale.\n\n${names.map((n) => `#### Scenario: ${n}\n- **WHEN** the clerk acts\n- **THEN** it works\n`).join('\n')}`;

/**
 * A temp git project: the open clarify change `add-refunds` with the scenario "Refund of a paid sale" listed for
 * E2E and its test e2e/refunds.spec.ts, and the archived change whose runs recorded e2e/export.spec.ts and
 * e2e/export-errors.spec.ts.
 */
function project() {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-e2e-check-'));
  write(root, 'openspec/config.yaml', 'schema: spec-driven\n');
  mkdirSync(join(root, 'openspec', 'specs'), { recursive: true });
  write(root, `${O}/.openspec.yaml`, 'schema: clarify\ncreated: 2026-11-25\n');
  write(root, `${O}/specs/${REFUNDS_CAP}/spec.md`, delta([REFUND]));
  write(root, `${O}/e2e.md`, `${E2E_MD}\n## Scenarios\n- ${REFUNDS_CAP} :: ${REFUND}\n`);
  write(root, `${A}/.openspec.yaml`, 'schema: clarify\ncreated: 2026-11-10\n');
  write(root, `${A}/e2e.md`, E2E_MD);
  write(root, 'app/src/refunds.js', 'export const refund = (sale) => ({ ...sale, refunded: true });\n');
  write(root, 'e2e/helpers/sign-in.ts', 'export async function signIn(page) { await page.goto("/"); }\n');
  write(root, 'e2e/playwright.config.ts', 'export default { retries: 0 };\n');
  write(root, `e2e/${SPECS.refunds.file}`, specFile(SPECS.refunds.title, [scenarioRef(REFUNDS_CAP, REFUND)]));
  write(root, `e2e/${SPECS.errors.file}`, specFile(SPECS.errors.title, [scenarioRef(EXPORT_CAP, 'Export of an empty month')]));
  write(root, `e2e/${SPECS.export.file}`, specFile(SPECS.export.title, [scenarioRef(EXPORT_CAP, 'Export of a month with two paid sales')]));
  const recorded = (key, scenario) => ({ file: `e2e/${SPECS[key].file}`, title: SPECS[key].title, line: 5, refs: { scenarios: [{ capability: EXPORT_CAP, scenario }] }, status: 'passed' });
  const archivedRuns = { runs: [{ at: '2026-11-18T10:00:00.000Z', retries: 0, tests: [recorded('export', 'Export of a month with two paid sales'), recorded('errors', 'Export of an empty month')], appState: 'x', testFiles: {} }] };
  write(root, `${A}/e2e-runs.json`, JSON.stringify(archivedRuns, null, 2));
  execFileSync('git', ['init', '-q'], { cwd: root });
  return root;
}
/** Records a run of the open change; `keys`: the tests that ran (all passed); `args`: Playwright arguments. */
function e2eRun(root, keys, args = []) {
  const report = playwrightReport(join(root, 'e2e'), keys.map((k) => ({ ...SPECS[k], status: 'expected' })));
  const r = runE2e(E2E_RUN, root, OPEN, report, args);
  assert.equal(r.code, 0, r.err);
}
const archive = (root) => checkE2e({ root, change: OPEN, mode: 'archive' });
const errors = (report) => report.findings.filter((f) => f.level === 'error').map((f) => f.message);
const ok = (report) => assert.equal(report.ok, true, errors(report).join('\n'));
/** The pruning of the archived change: deletes e2e/export-errors.spec.ts, tags the kept test of e2e/export.spec.ts. */
function prune(root, { tag = true } = {}) {
  rmSync(join(root, 'e2e', SPECS.errors.file));
  if (tag) {
    const p = join(root, 'e2e', SPECS.export.file);
    writeFileSync(p, readFileSync(p, 'utf8').replace(`test('${SPECS.export.title}'`, `test('${SPECS.export.title} ${AT}regression'`));
  }
}

describe('e2e/stage: results stay valid after another change is pruned (design D5)', () => {
  // @scenario e2e/stage :: Another change's test file deleted by pruning
  test('a full green run that also ran the archived change\'s file stays valid after that file is deleted', () => {
    const root = project();
    e2eRun(root, ['refunds', 'errors', 'export']);
    ok(archive(root));
    prune(root, { tag: false });
    ok(archive(root));
  });

  // @scenario e2e/stage :: Pruned file the open change never ran
  test('a run of only the open change\'s own file stays valid after an archived change\'s file is deleted', () => {
    const root = project();
    e2eRun(root, ['refunds'], ['--', SPECS.refunds.file]);
    ok(archive(root));
    prune(root, { tag: false });
    const r = archive(root);
    ok(r);
    assert.deepEqual(errors(r).filter((m) => m.includes('export-errors')), []);
  });

  // @scenario e2e/pruning :: Open change after another change's pruning
  test('deleting one file and tagging a test in another file of an archived change invalidates no result of an open change', () => {
    const root = project();
    e2eRun(root, ['refunds'], ['--', SPECS.refunds.file]);
    ok(archive(root));
    prune(root);
    const r = archive(root);
    ok(r);
    assert.deepEqual(errors(r).filter((m) => /export-errors|export\.spec/.test(m)), []);
  });

  test('a file recorded by another open change counts as a test file too', () => {
    const root = project();
    write(root, 'openspec/changes/add-discounts/.openspec.yaml', 'schema: clarify\ncreated: 2026-11-26\n');
    write(root, 'e2e/discounts.spec.ts', specFile('applies a discount', []));
    const other = { runs: [{ at: '2026-11-26T10:00:00.000Z', retries: 0, tests: [{ file: 'e2e/discounts.spec.ts', title: 'applies a discount', line: 5, refs: { scenarios: [] }, status: 'passed' }], appState: 'x', testFiles: {} }] };
    write(root, 'openspec/changes/add-discounts/e2e-runs.json', JSON.stringify(other));
    e2eRun(root, ['refunds'], ['--', SPECS.refunds.file]);
    appendFileSync(join(root, 'e2e', 'discounts.spec.ts'), '// changed\n');
    ok(archive(root));
  });

  test('a shared helper of the folder still invalidates every result', () => {
    const root = project();
    e2eRun(root, ['refunds'], ['--', SPECS.refunds.file]);
    prune(root);
    appendFileSync(join(root, 'e2e', 'helpers', 'sign-in.ts'), '// changed\n');
    const r = archive(root);
    assert.equal(r.ok, false);
    assert.ok(errors(r).some((m) => /shared E2E file\(s\) e2e\/helpers\/sign-in\.ts/.test(m)), errors(r).join('\n'));
    assert.deepEqual(errors(r).filter((m) => /export-errors|export\.spec/.test(m)), []);
  });

  test('a run file of an archived change that is not JSON is ignored', () => {
    const root = project();
    writeFileSync(join(root, A, 'e2e-runs.json'), '{ not json');
    e2eRun(root, ['refunds'], ['--', SPECS.refunds.file]);
    ok(archive(root));
  });
});

// --- the coverage check applies only before the archive: the checks-good change and a pruned archived change -------
const DONE_CHANGE = 'add-sales-export';
const DONE_CAP = 'inventory/sales-export';
const SUCCESS = 'Successful export';
const TEACHER = 'Teacher cannot export';
const EMPTY = 'Export of an empty month';
const DONE_SPECS = { success: { file: 'export.spec.ts', title: 'exports a period', line: 5 }, teacher: { file: 'teacher.spec.ts', title: 'hides the export button for a teacher', line: 5 } };

/**
 * The complete checks-good change (clarify) with "Successful export" and "Teacher cannot export" listed for E2E,
 * each with an E2E test (the first one without when `withTest` is false), the kit's openspec/, and the archived
 * change 2026-11-20-sale-export whose listed scenario "Export of an empty month" lost its E2E test in a recorded
 * pruning.
 */
function doneProject({ withTest = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-e2e-check-done-'));
  cpSync(join(REPO, 'fixtures', 'projects', 'checks-good'), root, { recursive: true });
  cpSync(join(REPO, 'kit', 'openspec'), join(root, 'openspec'), { recursive: true });
  const C = `openspec/changes/${DONE_CHANGE}`;
  writeFileSync(join(root, C, 'e2e.md'), `${E2E_MD}\n## Scenarios\n- ${DONE_CAP} :: ${SUCCESS}\n- ${DONE_CAP} :: ${TEACHER}\n`);
  write(root, 'app/src/export.js', 'export const total = (sales) => sales.reduce((a, s) => a + s.amount, 0);\n');
  write(root, 'e2e/helpers/sign-in.ts', 'export async function signIn(page) { await page.goto("/"); }\n');
  write(root, 'e2e/playwright.config.ts', 'export default { retries: 0 };\n');
  if (withTest) write(root, `e2e/${DONE_SPECS.success.file}`, specFile(DONE_SPECS.success.title, [scenarioRef(DONE_CAP, SUCCESS)]));
  write(root, `e2e/${DONE_SPECS.teacher.file}`, specFile(DONE_SPECS.teacher.title, [scenarioRef(DONE_CAP, TEACHER)]));
  // the archived change: its listed scenario lost its test in the pruning, recorded under "## Pruning"
  write(root, `${A}/.openspec.yaml`, 'schema: clarify\ncreated: 2026-11-10\nx-sdd-kit: 0.8.1\n');
  write(root, `${A}/specs/${EXPORT_CAP}/spec.md`, delta([EMPTY]));
  write(root, `${A}/e2e.md`, `${E2E_MD}\n## Scenarios\n- ${EXPORT_CAP} :: ${EMPTY}\n\n## Pruning\nStatus: done\n- delete: e2e/export-errors.spec.ts :: rejects an empty month — covered by tests/test_export.py:3\n`);
  const runs = { runs: [{ at: '2026-11-18T10:00:00.000Z', retries: 0, tests: [{ file: 'e2e/export-errors.spec.ts', title: 'rejects an empty month', line: 5, refs: { scenarios: [{ capability: EXPORT_CAP, scenario: EMPTY }] }, status: 'passed' }], appState: 'x', testFiles: {} }] };
  write(root, `${A}/e2e-runs.json`, JSON.stringify(runs, null, 2));
  execFileSync('git', ['init', '-q'], { cwd: root });
  return root;
}
/** Runs the project's archive gate like Claude Code does on `openspec archive <change>`. */
function archiveGate(root, change) {
  const input = { session_id: 's', cwd: root, permission_mode: 'default', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: `openspec archive ${change} --yes` } };
  const r = spawnSync(process.execPath, [join(root, 'openspec', 'tooling', 'hooks', 'archive-gate.mjs')], { cwd: root, input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
  return { code: r.status, stderr: r.stderr };
}
/** The project's doctor as the developer runs it, with its own HOME and XDG_CONFIG_HOME. */
function doctor(root) {
  const env = { ...process.env, HOME: mkdtempSync(join(tmpdir(), 'sdd-kit-home-')), XDG_CONFIG_HOME: mkdtempSync(join(tmpdir(), 'sdd-kit-xdg-')), OPENSPEC_TELEMETRY: '0' };
  for (const k of ['XDG_DATA_HOME', 'XDG_CACHE_HOME', 'XDG_STATE_HOME', 'OPENSPEC_BIN']) delete env[k];
  const r = spawnSync(process.execPath, [join(root, 'openspec', 'tooling', 'bin', 'doctor.mjs')], { cwd: root, env, encoding: 'utf8' });
  return `${r.stdout}\n${r.stderr}`;
}

/** The last line of a full doctor run: its summary. */
const DOCTOR_END = /\n(Ready\.|\d+ problem\(s\) to fix before working with sdd-kit\.)\n/;

/** Records a green run of both E2E tests of doneProject with the project's installed e2e-run.mjs. */
function greenRun(root) {
  const report = playwrightReport(join(root, 'e2e'), [DONE_SPECS.success, DONE_SPECS.teacher].map((t) => ({ ...t, status: 'expected' })));
  const run = runE2e(join(root, 'openspec', 'tooling', 'bin', 'e2e-run.mjs'), root, DONE_CHANGE, report);
  assert.equal(run.code, 0, run.err);
}

describe('e2e/stage: E2E coverage is checked only before the archive', () => {
  // @scenario e2e/stage :: Archived change after pruning
  test('doctor and the archive gate of another change do not report the pruned archived change', () => {
    const root = doneProject();
    greenRun(root);
    const gate = archiveGate(root, DONE_CHANGE);
    assert.equal(gate.code, 0, `the archive must not be blocked:\n${gate.stderr}`);
    assert.doesNotMatch(gate.stderr, new RegExp(`${EMPTY}|${ARCHIVED}`));
    const text = doctor(root);
    assert.match(text, DOCTOR_END, `doctor did not run to its end:\n${text}`);
    assert.doesNotMatch(text, new RegExp(`${EMPTY}|${ARCHIVED}|export-errors`));
  });

  // @scenario e2e/stage :: Open change still checked
  test('an open change whose listed scenario has no E2E test is still blocked, with a pruned archived change present', () => {
    const root = doneProject({ withTest: false });
    const gate = archiveGate(root, DONE_CHANGE);
    assert.equal(gate.code, 2, `expected a block, got exit ${gate.code}: ${gate.stderr}`);
    assert.match(gate.stderr, new RegExp(`E2E scenario "${SUCCESS}" \\(${DONE_CAP}\\) has no E2E test`));
    assert.doesNotMatch(gate.stderr, new RegExp(`${EMPTY}|${ARCHIVED}`));
  });
});

describe('e2e/tests: case references are no longer read', () => {
  // @scenario e2e/tests :: Case reference raises no warning
  test('a case reference of no change is reported by neither doctor nor the archive gate, and its file is unchanged', () => {
    const root = doneProject();
    const typo = 'Export of an emty period';
    const rel = 'tests/test_old_export.py';
    const content = ['import pytest', '', '', `# ${AT}case ${EXPORT_CAP} :: ${typo}`, 'def test_old_export():', '    assert True', ''].join('\n');
    write(root, rel, content);
    greenRun(root);
    const gate = archiveGate(root, DONE_CHANGE);
    assert.equal(gate.code, 0, `the archive must not be blocked:\n${gate.stderr}`);
    assert.doesNotMatch(gate.stderr, /emty period|case reference|test_old_export/);
    const text = doctor(root);
    assert.match(text, DOCTOR_END, `doctor did not run to its end:\n${text}`);
    assert.doesNotMatch(text, /emty period|case reference|test_old_export/);
    assert.equal(readFileSync(join(root, rel), 'utf8'), content);
  });
});
