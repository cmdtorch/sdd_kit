// The pruning script (openspec/changes/fewer-e2e-tests, design D2): `bin/e2e-prune.mjs --change archive/<name>`
// lists the E2E tests an archived change's runs recorded, with their kind, their coverage below the interface and
// the tests left for later because an open change needs their file; `--pending` lists the archived changes to
// prune. It reads only: no test changes a file through it.
// Every test builds a temp git project with archived changes (their e2e.md and e2e-runs.json written as fixtures),
// E2E test files in e2e/ and backend tests outside it, and runs the script as a process.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { listPruning, pendingPruning } from '../kit/openspec/tooling/lib/e2e-prune.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const PRUNE = join(REPO, 'kit', 'openspec', 'tooling', 'bin', 'e2e-prune.mjs');

// `AT` builds the marker keywords at run time, so no line of this file starts with a marker.
const AT = '@';
const caseRef = (cap, name) => `// ${AT}case ${cap} :: ${name}`;
const scenarioRef = (cap, name) => `// ${AT}scenario ${cap} :: ${name}`;

const CAP = 'inventory/sale-export';
const TWO = 'Export of a month with two sales';
const EMPTY = 'Export of an empty month';
const SECOND = 'Second export of the same month';
const REFUNDED = 'Export of a refunded sale';
const OLD = 'Export of nothing';
const REFUND_SCENARIO = 'Export of a refund';

const ARCHIVED = '2026-11-20-sale-export';
const CHANGE = `archive/${ARCHIVED}`;
const OPEN = 'add-refunds';
const E2E_MD = '# E2E Stage\n\nMode: real backend\nTests: e2e/\nStart: command `npm run e2e:serve`\n';
const SKIPPED_MD = '# E2E Stage\n\nMode: skipped\nNote: no screen changes\n';

const T = {
  main: { file: 'e2e/export.spec.ts', title: 'exports the two paid sales of March 2026', line: 4, scenarios: [TWO] },
  empty: { file: 'e2e/export-errors.spec.ts', title: 'rejects an empty month', line: 4, scenarios: [EMPTY] },
  second: { file: 'e2e/export-errors.spec.ts', title: 'rejects a second export of the same month', line: 8, scenarios: [SECOND] },
  snapshot: { file: 'e2e/screens.spec.ts', title: 'snapshot of the orders list', line: 3, scenarios: [] },
  old: { file: 'e2e/old.spec.ts', title: 'exports nothing', line: 4, scenarios: [OLD] },
  refunded: { file: 'e2e/export.spec.ts', title: 'skips a refunded sale', line: 8, scenarios: [REFUNDED] },
};

function write(root, rel, content) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), content);
}

/** A Playwright test file: one block per test, its reference lines above it. */
function specFile(tests) {
  const lines = [`import { test } from '@playwright/test';`, ''];
  for (const t of tests) lines.push(...t.refs, `test('${t.title}', async ({ page }) => {`, '});', '');
  return lines.join('\n');
}

/**
 * The e2e-runs.json of recorded `tests` (T entries), in one or more runs. `cases`: the case references a run of an
 * older kit recorded (refs.cases), kept as old run data.
 */
function runsJson(...runs) {
  return JSON.stringify({
    runs: runs.map((tests, k) => ({
      at: `2026-11-1${k}T10:00:00.000Z`,
      retries: 0,
      tests: tests.map((t) => ({ file: t.file, title: t.title, line: t.line, refs: { cases: (t.cases ?? []).map((name) => ({ capability: CAP, name })), scenarios: (t.scenarios ?? []).map((scenario) => ({ capability: CAP, scenario })) }, status: 'passed' })),
      appState: 'x',
      testFiles: {},
    })),
  }, null, 2);
}

/** An archived change: its .openspec.yaml, e2e.md (null: none) and e2e-runs.json of `runs` (null: none). */
function archived(root, name, { e2e = E2E_MD, runs = null, schema = 'clarify' } = {}) {
  const dir = `openspec/changes/archive/${name}`;
  write(root, `${dir}/.openspec.yaml`, `schema: ${schema}\ncreated: 2026-11-10\nx-sdd-kit: 0.8.1\n`);
  if (e2e !== null) write(root, `${dir}/e2e.md`, e2e);
  if (runs !== null) write(root, `${dir}/e2e-runs.json`, runsJson(...runs));
}

/** The open clarify change add-refunds: one delta scenario of inventory/sale-export. */
function openChange(root, name = OPEN) {
  const dir = `openspec/changes/${name}`;
  write(root, `${dir}/.openspec.yaml`, 'schema: clarify\ncreated: 2026-11-22\nx-sdd-kit: 0.9.0\n');
  write(root, `${dir}/proposal.md`, '# Proposal\n\n## Why\n\nRefunds.\n');
  write(root, `${dir}/specs/${CAP}/spec.md`, `## ADDED Requirements\n\n### Requirement: Refunds are exported\nThe export SHALL list refunds.\n\n#### Scenario: ${REFUND_SCENARIO}\n- **WHEN** the accountant exports March\n- **THEN** the refund is a line of its own\n`);
}

/**
 * The main project: the archived change 2026-11-20-sale-export whose runs recorded every test of T; T.old's
 * file no longer exists; e2e/login.spec.ts holds a test no run recorded; e2e/export-again.spec.ts (not recorded)
 * references the scenario of T.main; api/tests/export.test.ts covers the empty month with the reference, and
 * api/tests/second.test.ts checks a second export without it. "Export of a refunded sale" is an accepted scenario.
 */
function project({ e2e = `${E2E_MD}\n## Accepted cases\n- ${CAP} :: ${REFUNDED} — the refund screen is not built yet\n` } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-e2e-prune-'));
  write(root, 'openspec/config.yaml', 'schema: spec-driven\n');
  mkdirSync(join(root, 'openspec', 'specs'), { recursive: true });
  write(root, 'e2e/playwright.config.ts', 'export default { retries: 0 };\n');
  write(root, T.main.file, specFile([{ title: T.main.title, refs: [scenarioRef(CAP, TWO)] }, { title: T.refunded.title, refs: [scenarioRef(CAP, REFUNDED)] }]));
  write(root, T.empty.file, specFile([{ title: T.empty.title, refs: [scenarioRef(CAP, EMPTY)] }, { title: T.second.title, refs: [scenarioRef(CAP, SECOND)] }]));
  write(root, T.snapshot.file, specFile([{ title: T.snapshot.title, refs: [] }]));
  write(root, 'e2e/login.spec.ts', specFile([{ title: 'signs in', refs: [] }]));
  write(root, 'e2e/export-again.spec.ts', specFile([{ title: 'exports March again', refs: [scenarioRef(CAP, TWO)] }]));
  write(root, 'api/tests/export.test.ts', ['import { exportMonth } from "../src/export";', '', scenarioRef(CAP, EMPTY), "it('returns only the header for an empty month', () => {", '  expect(exportMonth([])).toBe("date,amount\\n");', '});', ''].join('\n'));
  write(root, 'api/tests/second.test.ts', ['// checks a second export of the same month', "it('rejects a second export of the same month', () => {});", ''].join('\n'));
  archived(root, ARCHIVED, { e2e, runs: [[T.main, T.empty, T.snapshot, T.old], [T.main, T.second, T.refunded]] });
  execFileSync('git', ['init', '-q'], { cwd: root });
  return root;
}

/** The script as a process: { code, out, err, json (parsed stdout with --json) }. */
function prune(root, ...args) {
  const r = spawnSync(process.execPath, [PRUNE, '--root', root, ...args], { cwd: root, encoding: 'utf8' });
  let json = null;
  if (args.includes('--json')) {
    try {
      json = JSON.parse(r.stdout);
    } catch {
      json = null;
    }
  }
  return { code: r.status, out: r.stdout, err: r.stderr, json };
}
const listed = (json) => json.tests.map((t) => `${t.file} :: ${t.title}`);

/** Path and content hash of every file under root (outside .git), to prove no file is changed. */
function snapshot(root) {
  const out = {};
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name === '.git') continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else out[relative(root, p)] = createHash('sha256').update(readFileSync(p)).digest('hex');
    }
  };
  walk(root);
  return out;
}

describe('e2e/pruning: a change\'s E2E tests are the tests its runs recorded', () => {
  // @scenario e2e/pruning :: Test recorded by the change
  test('a recorded test whose file still holds it is listed once with its file, whatever the number of runs', () => {
    const root = project();
    const r = prune(root, '--change', CHANGE, '--json');
    assert.equal(r.code, 0, `${r.out}\n${r.err}`);
    assert.equal(r.json.change, CHANGE);
    assert.equal(r.json.folder, 'e2e');
    assert.deepEqual(listed(r.json).filter((t) => t === `${T.main.file} :: ${T.main.title}`), [`${T.main.file} :: ${T.main.title}`]);
    const main = r.json.tests.find((t) => t.title === T.main.title);
    assert.equal(main.file, T.main.file);
    assert.deepEqual(main.refs.map((x) => [x.type, x.capability, x.name]), [['scenario', CAP, TWO]]);
    // the library gives the same list
    assert.deepEqual(listPruning(root, CHANGE).tests.map((t) => `${t.file} :: ${t.title}`), listed(r.json));
  });

  // @scenario e2e/pruning :: Test written outside the kit
  test('a test of the folder that no run recorded is not listed', () => {
    const root = project();
    const r = prune(root, '--change', CHANGE, '--json');
    assert.equal(r.code, 0, `${r.out}\n${r.err}`);
    assert.ok(!r.json.tests.some((t) => t.title === 'signs in' || t.file === 'e2e/login.spec.ts'), listed(r.json).join('\n'));
    assert.ok(!r.json.tests.some((t) => t.title === 'exports March again'));
    assert.doesNotMatch(prune(root, '--change', CHANGE).out, /signs in/);
  });

  // @scenario e2e/pruning :: Test already deleted
  test('a recorded test whose file no longer exists, or no longer holds its title, is not listed', () => {
    const root = project();
    let r = prune(root, '--change', CHANGE, '--json');
    assert.ok(!r.json.tests.some((t) => t.file === T.old.file), listed(r.json).join('\n'));
    // the title deleted from a file that still exists
    write(root, T.empty.file, specFile([{ title: T.second.title, refs: [scenarioRef(CAP, SECOND)] }]));
    r = prune(root, '--change', CHANGE, '--json');
    assert.ok(!r.json.tests.some((t) => t.title === T.empty.title), listed(r.json).join('\n'));
    assert.ok(r.json.tests.some((t) => t.title === T.second.title));
  });
});

describe('e2e/pruning: tests that open changes need are left out', () => {
  // @scenario e2e/pruning :: File shared with an open change
  test('a test whose file holds a test of an open change is left for later with the change, and neither test is listed', () => {
    const root = project();
    openChange(root);
    write(root, T.main.file, specFile([
      { title: T.main.title, refs: [scenarioRef(CAP, TWO)] },
      { title: T.refunded.title, refs: [scenarioRef(CAP, REFUNDED)] },
      { title: 'exports a refund', refs: [scenarioRef(CAP, REFUND_SCENARIO)] },
    ]));
    const before = snapshot(root);
    const r = prune(root, '--change', CHANGE, '--json');
    assert.equal(r.code, 0, `${r.out}\n${r.err}`);
    assert.ok(!r.json.tests.some((t) => t.file === T.main.file), listed(r.json).join('\n'));
    assert.ok(!r.json.tests.some((t) => t.title === 'exports a refund'));
    const later = r.json.later.find((t) => t.title === T.main.title);
    assert.ok(later, JSON.stringify(r.json.later));
    assert.equal(later.file, T.main.file);
    assert.deepEqual(later.changes, [OPEN]);
    assert.ok(!r.json.later.some((t) => t.title === 'exports a refund'), 'the open change\'s own test is no test of the archived change');
    // the other files of the archived change are still listed
    assert.ok(r.json.tests.some((t) => t.title === T.empty.title));
    const text = prune(root, '--change', CHANGE);
    assert.match(text.out, new RegExp(`${T.main.title}.*${OPEN}`));
    assert.deepEqual(snapshot(root), before, 'the script changes no file');
  });
});

describe('e2e/pruning: each test to delete names its coverage below the interface', () => {
  // @scenario e2e/pruning :: Covered by a backend test
  test('a backend test outside e2e/ with the same reference is named with its file, line and test', () => {
    const root = project();
    const r = prune(root, '--change', CHANGE, '--json');
    const empty = r.json.tests.find((t) => t.title === T.empty.title);
    assert.equal(empty.kind, 'test');
    assert.deepEqual(empty.refs.map((x) => x.coverage.map((c) => `${c.file}:${c.line}`)), [['api/tests/export.test.ts:3']]);
    assert.match(empty.refs[0].coverage[0].test, /returns only the header for an empty month/);
    const text = prune(root, '--change', CHANGE).out;
    assert.match(text, /rejects an empty month[\s\S]*covered by api\/tests\/export\.test\.ts:3/);
  });

  // @scenario e2e/pruning :: Same behaviour without the reference
  test('a backend test that checks the same behaviour without the reference does not cover the scenario', () => {
    const root = project();
    const r = prune(root, '--change', CHANGE, '--json');
    const second = r.json.tests.find((t) => t.title === T.second.title);
    assert.deepEqual(second.refs.map((x) => x.coverage), [[]]);
    assert.equal(second.covered, false);
    assert.match(prune(root, '--change', CHANGE).out, /rejects a second export of the same month[\s\S]*?not covered/);
  });

  // @scenario e2e/pruning :: Reference only in another E2E test
  test('the same reference in another test inside e2e/ does not cover the scenario', () => {
    const root = project();
    const r = prune(root, '--change', CHANGE, '--json');
    const main = r.json.tests.find((t) => t.title === T.main.title);
    assert.deepEqual(main.refs.map((x) => x.coverage), [[]]);
    assert.equal(main.covered, false);
    const text = prune(root, '--change', CHANGE).out;
    // the main path's entry ends "not covered" on the line under its title: the other E2E test does not cover it
    assert.match(text, /:: exports the two paid sales of March 2026\n[^\n]*:: Export of a month with two sales — not covered/);
    assert.doesNotMatch(text, /covered by e2e\//);
  });

  // @scenario e2e/pruning :: Case reference below the interface does not cover
  test('a case reference of an older run, with the same case reference in a backend test, is not covered', () => {
    const root = project();
    const legacy = { file: 'e2e/legacy.spec.ts', title: 'exports an empty month the old way', line: 4, cases: [EMPTY] };
    write(root, legacy.file, specFile([{ title: legacy.title, refs: [caseRef(CAP, EMPTY)] }]));
    write(root, 'api/tests/legacy.test.ts', [caseRef(CAP, EMPTY), "it('returns only the header for an empty month', () => {});", ''].join('\n'));
    archived(root, ARCHIVED, { runs: [[T.main, T.empty, T.snapshot, T.old], [T.main, T.second, T.refunded, legacy]] });
    const r = prune(root, '--change', CHANGE, '--json');
    assert.equal(r.code, 0, `${r.out}\n${r.err}`);
    const entry = r.json.tests.find((t) => t.title === legacy.title);
    assert.ok(entry, listed(r.json).join('\n'));
    assert.equal(entry.kind, 'test');
    assert.equal(entry.covered, false);
    assert.deepEqual(entry.refs.map((x) => x.coverage), [[]]);
    const text = prune(root, '--change', CHANGE).out;
    assert.match(text, /:: exports an empty month the old way\n[^\n]*:: Export of an empty month — not covered/);
    assert.doesNotMatch(text, /covered by api\/tests\/legacy\.test\.ts/);
  });
});

describe('e2e/pruning: snapshot steps and accepted cases', () => {
  // @scenario e2e/pruning :: Snapshot step of an archived change
  test('a recorded step without a reference is listed as a snapshot step, with no coverage entry', () => {
    const root = project();
    const r = prune(root, '--change', CHANGE, '--json');
    const step = r.json.tests.find((t) => t.title === T.snapshot.title);
    assert.equal(step.kind, 'snapshot step');
    assert.deepEqual(step.refs, []);
    assert.match(prune(root, '--change', CHANGE).out, /snapshot of the orders list[\s\S]*?snapshot step/);
  });

  // @scenario e2e/pruning :: Accepted case during pruning
  test('the test of an accepted case is listed as accepted', () => {
    const root = project();
    const r = prune(root, '--change', CHANGE, '--json');
    assert.equal(r.json.tests.find((t) => t.title === T.refunded.title).kind, 'accepted');
    assert.equal(r.json.tests.find((t) => t.title === T.main.title).kind, 'test');
  });
});

describe('e2e/pruning: accumulated tests are pruned with a command', () => {
  // @scenario e2e/pruning :: Unknown change name
  test('a name no archived change has is an error that names it, and no file changes', () => {
    const root = project();
    const before = snapshot(root);
    for (const name of ['archive/2026-11-20-sale-exprt', '2026-11-20-sale-exprt']) {
      const r = prune(root, '--change', name);
      assert.equal(r.code, 1, `${r.out}\n${r.err}`);
      assert.match(r.err, /no archived change is named "?(archive\/)?2026-11-20-sale-exprt/);
    }
    const j = prune(root, '--change', 'archive/2026-11-20-sale-exprt', '--json');
    assert.equal(j.code, 1);
    assert.match(j.json.error, /no archived change/);
    assert.deepEqual(snapshot(root), before);
  });

  test('the bare name of an archived change is the archived change', () => {
    const r = prune(project(), '--change', ARCHIVED, '--json');
    assert.equal(r.code, 0, `${r.out}\n${r.err}`);
    assert.equal(r.json.change, CHANGE);
  });

  // @scenario e2e/pruning :: Open change named
  test('an open change named is an error saying only archived changes are pruned, and no file changes', () => {
    const root = project();
    openChange(root);
    const before = snapshot(root);
    const r = prune(root, '--change', OPEN);
    assert.equal(r.code, 1, `${r.out}\n${r.err}`);
    assert.match(r.err, /only archived changes are pruned/);
    assert.match(r.err, /add-refunds/);
    assert.deepEqual(snapshot(root), before);
  });

  // @scenario e2e/pruning :: Change already pruned
  test('an archived change whose pruning is done is an error saying it is already pruned, and no file changes', () => {
    const root = project({ e2e: `${E2E_MD}\n## Pruning\nStatus: done\n- keep: ${T.main.file} :: ${T.main.title}\n- delete: ${T.empty.file} :: ${T.empty.title} — covered by api/tests/export.test.ts:3\n` });
    const before = snapshot(root);
    const r = prune(root, '--change', CHANGE);
    assert.equal(r.code, 1, `${r.out}\n${r.err}`);
    assert.match(r.err, /already pruned/);
    assert.deepEqual(snapshot(root), before);
  });

  // @scenario e2e/pruning :: Named change without E2E runs
  test('a skipped archived change, or one without recorded runs, has no E2E tests to prune', () => {
    const root = project();
    archived(root, '2026-11-21-rename-field', { e2e: SKIPPED_MD, schema: 'clarify' });
    archived(root, '2026-11-22-no-runs', { e2e: E2E_MD, schema: 'clarify' });
    const before = snapshot(root);
    for (const name of ['archive/2026-11-21-rename-field', 'archive/2026-11-22-no-runs']) {
      const r = prune(root, '--change', name);
      assert.equal(r.code, 1, `${name}: ${r.out}\n${r.err}`);
      assert.match(r.err, /no E2E tests to prune/);
    }
    assert.deepEqual(snapshot(root), before);
  });

  // @scenario e2e/pruning :: Command without a name
  test('--pending lists the postponed change and the change archived before the pruning, not the pruned one', () => {
    const root = project();
    archived(root, '2026-11-01-orders', { e2e: `${E2E_MD}\n## Pruning\nStatus: done\n- keep: ${T.main.file} :: ${T.main.title}\n`, runs: [[T.main]] });
    archived(root, '2026-11-05-screens', { e2e: `${E2E_MD}\n## Pruning\nStatus: postponed\n`, runs: [[T.snapshot]] });
    const before = snapshot(root);
    const r = prune(root, '--pending', '--json');
    assert.equal(r.code, 0, `${r.out}\n${r.err}`);
    assert.deepEqual(r.json.pending.map((p) => p.change), ['archive/2026-11-05-screens', CHANGE]);
    assert.deepEqual(r.json.pending.map((p) => p.status), ['postponed', null]);
    const text = prune(root, '--pending');
    assert.match(text.out, /archive\/2026-11-05-screens/);
    assert.match(text.out, new RegExp(`e2e-prune\\.mjs --change ${CHANGE}`));
    assert.doesNotMatch(text.out, /2026-11-01-orders/);
    assert.deepEqual(pendingPruning(root).map((p) => p.change), r.json.pending.map((p) => p.change));
    assert.deepEqual(snapshot(root), before);
  });

  // @scenario e2e/pruning :: Tests left for later become free
  test('a done pruning with a test left for later is pending again once the open change is archived, and offers that test', () => {
    const root = project({ e2e: `${E2E_MD}\n## Pruning\nStatus: done\n- delete: ${T.empty.file} :: ${T.empty.title} — covered by api/tests/export.test.ts:3\n- later: ${T.main.file} :: ${T.main.title} — open change ${OPEN}\n` });
    openChange(root);
    write(root, T.main.file, specFile([
      { title: T.main.title, refs: [scenarioRef(CAP, TWO)] },
      { title: 'exports a refund', refs: [scenarioRef(CAP, REFUND_SCENARIO)] },
    ]));
    let r = prune(root, '--pending', '--json');
    assert.deepEqual(r.json.pending, [], 'the file is still needed by the open change');
    assert.match(prune(root, '--change', CHANGE).err, /already pruned/);
    // add-refunds is archived
    mkdirSync(join(root, 'openspec', 'changes', 'archive'), { recursive: true });
    renameSync(join(root, 'openspec', 'changes', OPEN), join(root, 'openspec', 'changes', 'archive', `2026-11-25-${OPEN}`));
    r = prune(root, '--pending', '--json');
    assert.deepEqual(r.json.pending.map((p) => [p.change, p.status]), [[CHANGE, 'done']]);
    assert.match(r.json.pending[0].reason, /left for later/);
    const list = prune(root, '--change', CHANGE, '--json');
    assert.equal(list.code, 0, `${list.out}\n${list.err}`);
    assert.deepEqual(listed(list.json), [`${T.main.file} :: ${T.main.title}`]);
    assert.deepEqual(list.json.later, []);
  });

  // @scenario e2e/pruning :: Nothing to prune
  test('--pending with every archived change pruned or without runs says there is nothing to prune', () => {
    const root = project({ e2e: `${E2E_MD}\n## Pruning\nStatus: done\n- keep: ${T.main.file} :: ${T.main.title}\n` });
    archived(root, '2026-11-21-rename-field', { e2e: SKIPPED_MD, schema: 'clarify', runs: [[]] });
    archived(root, '2026-11-22-no-runs', { e2e: E2E_MD, schema: 'clarify' });
    const before = snapshot(root);
    const r = prune(root, '--pending');
    assert.equal(r.code, 0, `${r.out}\n${r.err}`);
    assert.match(r.out, /nothing to prune/i);
    assert.deepEqual(prune(root, '--pending', '--json').json.pending, []);
    assert.deepEqual(snapshot(root), before);
  });
});

describe('the pruning script: usage and the record check', () => {
  test('without --change or --pending it is a usage error', () => {
    const r = prune(project());
    assert.equal(r.code, 1);
    assert.match(r.err, /--change archive\/<name>.*--pending|Usage/s);
  });

  test('the text list names the change, says it changes no file and points to e2e.md §13', () => {
    const r = prune(project(), '--change', CHANGE);
    assert.equal(r.code, 0, `${r.out}\n${r.err}`);
    assert.match(r.out, new RegExp(CHANGE));
    assert.match(r.out, /no file is changed/i);
    assert.match(r.out, /openspec\/protocols\/e2e\.md §13/);
  });

  test('errors of the archived record are printed by check-e2e in format mode, and the exit code is 1', () => {
    const root = project({ e2e: `${E2E_MD}\n## Pruning\nStatus: later\n- keep: ${T.main.file} :: ${T.main.title}\n` });
    const r = prune(root, '--change', CHANGE);
    assert.equal(r.code, 1, `${r.out}\n${r.err}`);
    assert.match(`${r.out}\n${r.err}`, /unknown pruning status "later"/);
    assert.match(r.out, /rejects an empty month/, 'the list is still printed');
    const j = prune(root, '--change', CHANGE, '--json');
    assert.ok(j.json.recordErrors.some((e) => /unknown pruning status "later"/.test(e.message)));
  });
});
