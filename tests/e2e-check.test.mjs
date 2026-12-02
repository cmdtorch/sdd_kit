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
const caseRef = (cap, name) => `// ${AT}case ${cap} :: ${name}`;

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

/**
 * A temp git project: the open clarify-ai-qa change `add-refunds` with the e2e case "Refund of a paid sale" and its
 * test e2e/refunds.spec.ts, and the archived change whose runs recorded e2e/export.spec.ts and
 * e2e/export-errors.spec.ts.
 */
function project() {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-e2e-check-'));
  write(root, 'openspec/config.yaml', 'schema: spec-driven\n');
  mkdirSync(join(root, 'openspec', 'specs'), { recursive: true });
  write(root, `${O}/.openspec.yaml`, 'schema: clarify-ai-qa\ncreated: 2026-11-25\n');
  write(root, `${O}/test-cases.md`, `# Test Cases\n\n## ${REFUNDS_CAP}\n\n### Scenario: Refund\n\n#### Case: ${REFUND}\nLabels: automated, e2e\n- **Given** a paid sale\n- **When** the clerk refunds it\n- **Then** the sale is refunded\n`);
  write(root, `${O}/e2e.md`, E2E_MD);
  write(root, `${A}/.openspec.yaml`, 'schema: clarify-ai-qa\ncreated: 2026-11-10\n');
  write(root, `${A}/e2e.md`, E2E_MD);
  write(root, 'app/src/refunds.js', 'export const refund = (sale) => ({ ...sale, refunded: true });\n');
  write(root, 'e2e/helpers/sign-in.ts', 'export async function signIn(page) { await page.goto("/"); }\n');
  write(root, 'e2e/playwright.config.ts', 'export default { retries: 0 };\n');
  write(root, `e2e/${SPECS.refunds.file}`, specFile(SPECS.refunds.title, [caseRef(REFUNDS_CAP, REFUND)]));
  write(root, `e2e/${SPECS.errors.file}`, specFile(SPECS.errors.title, [caseRef(EXPORT_CAP, 'Export of an empty month')]));
  write(root, `e2e/${SPECS.export.file}`, specFile(SPECS.export.title, [caseRef(EXPORT_CAP, 'Export of a month with two paid sales')]));
  const recorded = (key, name) => ({ file: `e2e/${SPECS[key].file}`, title: SPECS[key].title, line: 5, refs: { cases: [{ capability: EXPORT_CAP, name }], scenarios: [] }, status: 'passed' });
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
    const other = { runs: [{ at: '2026-11-26T10:00:00.000Z', retries: 0, tests: [{ file: 'e2e/discounts.spec.ts', title: 'applies a discount', line: 5, refs: { cases: [], scenarios: [] }, status: 'passed' }], appState: 'x', testFiles: {} }] };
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

// --- the coverage check applies only before the archive: the ai-qa-good change and a pruned archived change -----
const QA_CHANGE = 'add-sale-export';
const QA_CAP = 'inventory/sale-export';
const TWO = 'Export of a month with two sales';
const EMPTY = 'Export of an empty month';
const TEACHER = 'Export button is hidden for a teacher';
const QA_SPECS = { two: { file: 'two-sales.spec.ts', title: 'exports two sales', line: 5 }, teacher: { file: 'teacher.spec.ts', title: 'hides the export button for a teacher', line: 5 } };

/**
 * The complete ai-qa-good change (its e2e cases "Export of a month with two sales", renamed, and "Export button is
 * hidden for a teacher", each with an E2E test; the first one without when `withTest` is false), the kit's openspec/, and the archived change 2026-11-20-sale-export whose e2e case
 * "Export of an empty month" lost its E2E test in a recorded pruning.
 */
function qaProject({ withTest = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-e2e-check-qa-'));
  cpSync(join(REPO, 'fixtures', 'projects', 'ai-qa-good'), root, { recursive: true });
  cpSync(join(REPO, 'kit', 'openspec'), join(root, 'openspec'), { recursive: true });
  const C = `openspec/changes/${QA_CHANGE}`;
  for (const rel of [`${C}/test-cases.md`, `${C}/verification-plan.md`, 'tests/test_sale_export.py']) {
    const s = readFileSync(join(root, rel), 'utf8');
    assert.ok(s.includes('Export of a month with two paid sales'), `${rel} does not name the case`);
    writeFileSync(join(root, rel), s.replaceAll('Export of a month with two paid sales', TWO));
  }
  writeFileSync(join(root, C, 'e2e.md'), E2E_MD);
  write(root, 'app/src/export.js', 'export const total = (sales) => sales.reduce((a, s) => a + s.amount, 0);\n');
  write(root, 'e2e/helpers/sign-in.ts', 'export async function signIn(page) { await page.goto("/"); }\n');
  write(root, 'e2e/playwright.config.ts', 'export default { retries: 0 };\n');
  if (withTest) write(root, `e2e/${QA_SPECS.two.file}`, specFile(QA_SPECS.two.title, [caseRef(QA_CAP, TWO)]));
  write(root, `e2e/${QA_SPECS.teacher.file}`, specFile(QA_SPECS.teacher.title, [caseRef(QA_CAP, TEACHER)]));
  // the archived change: its e2e case lost its test in the pruning, recorded under "## Pruning"
  write(root, `${A}/.openspec.yaml`, 'schema: clarify-ai-qa\ncreated: 2026-11-10\nx-sdd-kit: 0.8.1\n');
  write(root, `${A}/test-cases.md`, `# Test Cases\n\n## ${QA_CAP}\n\n### Scenario: Empty month\n\n#### Case: ${EMPTY}\nLabels: automated, e2e\n- **Given** no sales in April\n- **When** the accountant exports April\n- **Then** the file has only the header\n`);
  write(root, `${A}/e2e.md`, `${E2E_MD}\n## Pruning\nStatus: done\n- delete: e2e/export-errors.spec.ts :: rejects an empty month — covered by tests/test_sale_export.py:3\n`);
  const runs = { runs: [{ at: '2026-11-18T10:00:00.000Z', retries: 0, tests: [{ file: 'e2e/export-errors.spec.ts', title: 'rejects an empty month', line: 5, refs: { cases: [{ capability: QA_CAP, name: EMPTY }], scenarios: [] }, status: 'passed' }], appState: 'x', testFiles: {} }] };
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

describe('e2e/stage: E2E coverage is checked only before the archive', () => {
  // @scenario e2e/stage :: Archived change after pruning
  test('doctor and the archive gate of another change do not report the pruned archived change', () => {
    const root = qaProject();
    const report = playwrightReport(join(root, 'e2e'), [QA_SPECS.two, QA_SPECS.teacher].map((t) => ({ ...t, status: 'expected' })));
    const run = runE2e(join(root, 'openspec', 'tooling', 'bin', 'e2e-run.mjs'), root, QA_CHANGE, report);
    assert.equal(run.code, 0, run.err);
    const gate = archiveGate(root, QA_CHANGE);
    assert.equal(gate.code, 0, `the archive must not be blocked:\n${gate.stderr}`);
    assert.doesNotMatch(gate.stderr, new RegExp(`${EMPTY}|${ARCHIVED}`));
    const text = doctor(root);
    assert.doesNotMatch(text, new RegExp(`${EMPTY}|${ARCHIVED}|export-errors`));
  });

  // @scenario e2e/stage :: Open change still checked
  test('an open change whose e2e case has no E2E test is still blocked, with a pruned archived change present', () => {
    const root = qaProject({ withTest: false });
    const gate = archiveGate(root, QA_CHANGE);
    assert.equal(gate.code, 2, `expected a block, got exit ${gate.code}: ${gate.stderr}`);
    assert.match(gate.stderr, new RegExp(`E2E case "${TWO}" \\(${QA_CAP}\\) has no E2E test`));
    assert.doesNotMatch(gate.stderr, new RegExp(`${EMPTY}|${ARCHIVED}`));
  });
});
