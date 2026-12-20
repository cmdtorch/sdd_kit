// Planted-defect tests for the kit checks. Each case copies the good fixture project
// (fixtures/projects/checks-good + kit core), plants exactly one defect, and expects it to be caught.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { checkAnswers } from '../kit/openspec/tooling/checks/check-answers.mjs';
import { checkGrounding } from '../kit/openspec/tooling/checks/check-grounding.mjs';
import { checkSpecs } from '../kit/openspec/tooling/checks/check-specs.mjs';
import { checkTraceability } from '../kit/openspec/tooling/checks/check-traceability.mjs';
import { collectMarkers, parseMarkers } from '../kit/openspec/tooling/lib/markers.mjs';
import { lintKit } from '../kit/openspec/tooling/checks/lint-kit.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHANGE = 'add-sales-export';
const C = `openspec/changes/${CHANGE}`;

/** Fresh copy of the good project with the kit core installed. */
function project() {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-checks-'));
  cpSync(join(REPO, 'fixtures', 'projects', 'checks-good'), root, { recursive: true });
  cpSync(join(REPO, 'kit', 'openspec'), join(root, 'openspec'), { recursive: true });
  return root;
}

/** Replaces `from` with `to` in a project file; fails loudly if `from` is not there. */
function plant(root, file, from, to) {
  const p = join(root, file);
  const s = readFileSync(p, 'utf8');
  assert.ok(s.includes(from), `fixture ${file} does not contain: ${from}`);
  writeFileSync(p, s.replace(from, to));
}

const errors = (r) => r.findings.filter((f) => f.level === 'error');
const warnings = (r) => r.findings.filter((f) => f.level === 'warning');
function assertCaught(report, pattern) {
  assert.equal(report.ok, false, `expected a failure, got: ${JSON.stringify(report.findings)}`);
  assert.ok(errors(report).some((f) => pattern.test(f.message)), `no error matching ${pattern}: ${JSON.stringify(errors(report).map((f) => f.message))}`);
}
const markersOf = (root) => collectMarkers(root);

const run = {
  answers: (root, extra = {}) => checkAnswers({ root, change: CHANGE, ...extra }),
  grounding: (root) => checkGrounding({ root, change: CHANGE }),
  specs: (root) => checkSpecs({ root, change: CHANGE }),
  trace: (root, markers = markersOf(root)) => checkTraceability({ root, change: CHANGE, markers }),
  lint: (root) => lintKit({ root }),
};

describe('good fixture passes every check without findings', () => {
  for (const [name, fn] of Object.entries(run)) {
    test(name, () => {
      const r = fn(project());
      assert.equal(r.ok, true, JSON.stringify(r.findings));
      assert.deepEqual(r.findings, []);
    });
  }
});

// [description, check, plant(root), expected error pattern, extra options]
const CLAR = `${C}/clarifications.md`;
const DEFECTS = [
  // check-answers
  ['blank answer before proposal', 'answers', (r) => plant(r, CLAR, '[Answer]: A\n\n### Q3.', '[Answer]:\n\n### Q3.'), /Q2 is not answered/, { artifact: 'proposal' }],
  ['underscore answer', 'answers', (r) => plant(r, CLAR, '[Answer]: B\n\n### Q2.', '[Answer]: ___\n\n### Q2.'), /Q1 is not answered/],
  ['summary answered with a letter', 'answers', (r) => plantFirstSummary(r, 'A. Looks correct'), /answer "A. Looks correct" must be exactly "Looks correct"/],
  ['summary says Request changes', 'answers', (r) => plantFirstSummary(r, 'Request changes'), /says "Request changes"/],
  ['summary not confirmed', 'answers', (r) => plantFirstSummary(r, ''), /summary is not confirmed/],
  ['round missing although its artifact exists', 'answers', (r) => plant(r, CLAR, '## Specs round', '## Notes'), /"## Specs round" is missing/],
  ['design round unconfirmed while design.md exists', 'answers', (r) => plant(r, CLAR, '- Build the file with openpyxl in a service; no new dependency\n\nAssumptions I will make (not confirmed by an answer):\n- None.\n\nDoes this all look correct before I continue?\n\n- Looks correct\n- Request changes\n\n[Answer]: Looks correct', '- Build the file with openpyxl in a service; no new dependency\n\nAssumptions I will make (not confirmed by an answer):\n- None.\n\nDoes this all look correct before I continue?\n\n- Looks correct\n- Request changes\n\n[Answer]:'), /"Design" round summary is not confirmed/],
  ['duplicate question number', 'answers', (r) => plant(r, CLAR, '### Q4. What happens', '### Q2. What happens'), /Q2 is defined twice/],
  ['follow-up to a missing question', 'answers', (r) => plant(r, CLAR, '### Q4. What happens when the chosen period has no paid sales?', '### Q4. What happens when the chosen period has no paid sales? (follow-up to Q42)'), /follow-up to Q42, which does not exist/],
  ['requested changes without feedback', 'answers', (r) => plant(r, CLAR, '## Specs round\n', '### Requested changes — Main round #1\n\nWhat should change?\n\n[Answer]:\n\n## Specs round\n'), /requested changes #1 is not answered/],
  // check-grounding
  ['untagged paragraph', 'grounding', (r) => plant(r, `${C}/proposal.md`, '## What Changes\n', '## What Changes\n\nThis will also speed up month-end closing.\n'), /untagged statement/],
  ['unknown question tag', 'grounding', (r) => plant(r, `${C}/proposal.md`, 'may download it [Q1]', 'may download it [Q9]'), /\[Q9\] does not exist/],
  ['unregistered document tag', 'grounding', (r) => plant(r, `${C}/proposal.md`, 'endpoint and service [D1]', 'endpoint and service [D2]'), /\[D2\] is not registered/],
  ['assumption outside its section', 'grounding', (r) => plant(r, `${C}/design.md`, 'there is no export today [desc]', 'there is no export today [assumption]'), /\[assumption\] used outside/],
  ['assumption entry without tag', 'grounding', (r) => plant(r, `${C}/proposal.md`, '- The export period is filtered by the sale date [assumption]', '- The export period is filtered by the sale date'), /not tagged \[assumption\]/],
  ['assumptions section missing', 'grounding', (r) => plant(r, `${C}/design.md`, '## Assumptions & Open Questions\n\nNone.\n', ''), /Assumptions & Open Questions" section is missing/],
  ['tag from an unconfirmed round', 'grounding', (r) => { plant(r, `${C}/design.md`, 'fine for a synchronous response [Q2]', 'fine for a synchronous response [Q4]'); plantSpecsSummary(r, ''); }, /\[Q4\] belongs to the Specs round, which is not confirmed/],
  ['untagged table row', 'grounding', (r) => plant(r, `${C}/proposal.md`, '| `apps/inventory` | new export endpoint and service [D1] |', '| `apps/inventory` | new export endpoint and service [D1] |\n| `frontend` | new button |'), /untagged statement: "\| `frontend`/],
  // check-specs
  ['source tag inside a spec', 'specs', (r) => plant(r, `${C}/specs/inventory/sales-export/spec.md`, 'as an Excel file.\n\n#### Scenario: Successful', 'as an Excel file [Q1].\n\n#### Scenario: Successful'), /"\[Q1\]" in spec text/],
  ['change-local requirement id inside a spec', 'specs', (r) => plant(r, `${C}/specs/inventory/sales-export/spec.md`, '### Requirement: Staff can export paid sales', '### Requirement: FR1 Staff can export paid sales'), /"FR1" in spec text/],
  ['short Purpose of a new capability', 'specs', (r) => plant(r, `${C}/specs/inventory/sales-export/spec.md`, 'Lets accountants and school administrators download paid sales of a period as an Excel file.', 'Sales export.'), /Purpose is 13 characters/],
  ['requirement text over 500 characters', 'specs', (r) => plant(r, `${C}/specs/inventory/sales-export/spec.md`, 'of a chosen period as an Excel file.\n', `of a chosen period as an Excel file. ${'It also does more things. '.repeat(20)}\n`), /text is \d+ characters \(maximum 500\)/],
  ['scenario header without "Scenario:"', 'specs', (r) => plant(r, `${C}/specs/inventory/sales-export/spec.md`, '#### Scenario: Empty period', '#### Empty period'), /is not "#### Scenario: <name>"/],
  ['duplicate scenario name in a delta', 'specs', (r) => plant(r, `${C}/specs/inventory/sales-export/spec.md`, '#### Scenario: Empty period', '#### Scenario: Successful export'), /"Successful export" is already used/],
  ['scenario name taken by the main spec', 'specs', (r) => {
    plant(r, 'openspec/specs/inventory/student-sales/spec.md', '#### Scenario: Teacher cannot record a sale\n', '#### Scenario: Teacher cannot record a sale\n- **THEN** x\n\n### Requirement: Staff can list sales\nThe system SHALL list sales.\n\n#### Scenario: Listing sales\n');
    plant(r, `${C}/specs/inventory/student-sales/spec.md`, '## MODIFIED Requirements', '## ADDED Requirements\n\n### Requirement: Staff can filter sales\nThe system SHALL filter sales.\n\n#### Scenario: Listing sales\n- **THEN** y\n\n## MODIFIED Requirements');
  }, /"Listing sales" is already used by requirement "Staff can list sales" in the main spec/],
  ['### header that OpenSpec skips', 'specs', (r) => plant(r, `${C}/specs/inventory/sales-export/spec.md`, '#### Scenario: Teacher cannot export', '### Notes\n\n#### Scenario: Teacher cannot export'), /"### Notes" in "ADDED Requirements" is not a "### Requirement:" header/],
  // check-traceability
  ['scenario missing from the plan', 'trace', (r) => plant(r, `${C}/verification-plan.md`, '| inventory/sales-export | Staff can export paid sales | Empty period | unit | no | no sales |\n', ''), /"Empty period" \(inventory\/sales-export\) is neither planned nor excluded/],
  ['stale plan row', 'trace', (r) => plant(r, `${C}/verification-plan.md`, '| Empty period | unit |', '| Empty month | unit |'), /planned scenario "Empty month" .* is not in the change's delta specs/],
  ['exclusion without reason', 'trace', (r) => plant(r, `${C}/verification-plan.md`, '| behaviour unchanged, covered by test_record_sale |', '| — |'), /exclusion of "Accountant records a sale" has no reason/],
  ['wrong requirement for a scenario', 'trace', (r) => plant(r, `${C}/verification-plan.md`, '| inventory/sales-export | Staff can export paid sales | Empty period |', '| inventory/sales-export | Staff can export sales | Empty period |'), /belongs to requirement "Staff can export paid sales"/],
  ['requirement without trace row', 'trace', (r) => plant(r, `${C}/verification-plan.md`, '| inventory/student-sales | Staff can record a sale | [desc] |\n', ''), /requirement "Staff can record a sale" .* has no row in "Requirement trace"/],
  ['trace cites a missing question', 'trace', (r) => plant(r, `${C}/verification-plan.md`, '[Q1][Q2][Q4][D1]', '[Q1][Q99]'), /\[Q99\] does not exist/],
  ['unknown level', 'trace', (r) => plant(r, `${C}/verification-plan.md`, '| Empty period | unit |', '| Empty period | e2e |'), /level "e2e"/],
  ['planned scenario without a marked test', 'trace', (r) => plant(r, 'tests/test_export.py', '# @scenario inventory/sales-export :: Empty period\n', ''), /no test carries the marker for "Empty period"/],
  ['marker with a misspelled scenario name', 'trace', (r) => plant(r, 'tests/test_export.py', ':: Empty period', ':: Empty  Period'), /no test carries the marker for "Empty period"/],
  // lint-kit
  ['misspelled artifact field', 'lint', (r) => plant(r, 'openspec/schemas/clarify/schema.yaml', '    requires:\n      - clarifications\n', '    requries:\n      - clarifications\n'), /unknown field "requries" in artifact "proposal"/],
  ['schema name differs from its directory', 'lint', (r) => plant(r, 'openspec/schemas/lean/schema.yaml', 'name: lean', 'name: lean2'), /name "lean2" differs from the directory name "lean"/],
  ['unknown config key', 'lint', (r) => plant(r, 'openspec/config.yaml', 'schema: clarify\n', 'schema: clarify\nrule:\n  proposal:\n    - x\n'), /unknown field "rule" in config\.yaml/],
  ['rules for an unknown artifact', 'lint', (r) => plant(r, 'openspec/config.yaml', 'schema: clarify\n', 'schema: clarify\nrules:\n  proposals:\n    - keep it short\n'), /rules for unknown artifact "proposals"/],
  ['context over 50 KB', 'lint', (r) => plant(r, 'openspec/config.yaml', '  Backend: Python 3.13', `  ${'x'.repeat(52 * 1024)}\n  Backend: Python 3.13`), /OpenSpec drops the whole context above 50 KB/],
  ['missing template', 'lint', (r) => rmSync(join(r, 'openspec/schemas/clarify/templates/verification-plan.md')), /template "verification-plan\.md" not found/],
  ['change uses a schema that does not exist', 'lint', (r) => plant(r, `${C}/.openspec.yaml`, 'schema: clarify', 'schema: clarifyy'), /uses schema "clarifyy", which does not exist/],
  ['unknown operation', 'lint', (r) => plant(r, 'openspec/config.yaml', 'schema: clarify\n', 'schema: clarify\noperations:\n  verify:\n    guidance:\n      - x\n'), /unknown operation "verify"/],
  ['dependency cycle', 'lint', (r) => plant(r, 'openspec/schemas/lean/schema.yaml', '    requires: []\n', '    requires:\n      - tasks\n'), /dependency cycle/],
  ['unknown .openspec.yaml key (X- is not an extension prefix)', 'lint', (r) => plant(r, `${C}/.openspec.yaml`, 'schema: clarify\n', 'schema: clarify\nX-Tracker: AB-1\n'), /unknown field "X-Tracker" in \.openspec\.yaml/],
  ['broken YAML', 'lint', (r) => plant(r, 'openspec/config.yaml', 'schema: clarify\n', 'schema: clarify\nschema: lean\n'), /cannot parse YAML: duplicate key "schema"/],
];

function plantFirstSummary(root, answer) {
  plant(root, CLAR, '- The monthly email is out of scope [Q3]\n\nAssumptions I will make (not confirmed by an answer):\n- The export period is filtered by the sale date\n\nDoes this all look correct before I continue?\n\n- Looks correct\n- Request changes\n\n[Answer]: Looks correct', `- The monthly email is out of scope [Q3]\n\nAssumptions I will make (not confirmed by an answer):\n- The export period is filtered by the sale date\n\nDoes this all look correct before I continue?\n\n- Looks correct\n- Request changes\n\n[Answer]: ${answer}`);
}
function plantSpecsSummary(root, answer) {
  plant(root, CLAR, '- An empty period gives a file with only the header row [Q4]\n\nAssumptions I will make (not confirmed by an answer):\n- None.\n\nDoes this all look correct before I continue?\n\n- Looks correct\n- Request changes\n\n[Answer]: Looks correct', `- An empty period gives a file with only the header row [Q4]\n\nAssumptions I will make (not confirmed by an answer):\n- None.\n\nDoes this all look correct before I continue?\n\n- Looks correct\n- Request changes\n\n[Answer]: ${answer}`);
}

describe('every planted defect is caught', () => {
  for (const [name, check, doPlant, pattern, extra] of DEFECTS) {
    test(`${check}: ${name}`, () => {
      const root = project();
      doPlant(root);
      assertCaught(check === 'answers' ? run.answers(root, extra) : run[check](root), pattern);
    });
  }
});

describe('lint-kit knows the settings of OpenSpec 2.4.1 (docs/openspec-facts.md C1, C8, C11)', () => {
  // the examples of the 2.4.1 reference, docs-lab/reference/configuration/config-yaml.md
  const LIFECYCLE = [
    'lifecycle:',
    '  actions:',
    '    check-requirements:',
    '      title: Check linked requirements before implementation',
    '      instructions: |',
    "        Read the change's planning artifacts.",
    '  triggers:',
    '    - on: change.apply.before',
    '      action: check-requirements',
    '      mode: suggest',
    '',
  ].join('\n');
  const PRESETS = [
    'presets:',
    '  - path: ../../my-presets',
    '    use:',
    '      - team',
    '',
  ].join('\n');

  // @scenario kit/openspec-cli :: A project with lifecycle actions and a preset
  test('a lifecycle block, a presets list and a change preset give no finding', () => {
    const root = project();
    plant(root, 'openspec/config.yaml', 'schema: clarify\n', `schema: clarify\n${LIFECYCLE}${PRESETS}`);
    plant(root, `${C}/.openspec.yaml`, 'schema: clarify\n', 'schema: clarify\npreset: team\n');
    const r = run.lint(root);
    assert.deepEqual(r.findings, []);
    assert.equal(r.ok, true);
  });

  // @scenario kit/openspec-cli :: A store with a dedicated checkout
  test('a store map with id and checkout gives no finding', () => {
    const root = project();
    plant(root, 'openspec/config.yaml', 'schema: clarify\n', 'schema: clarify\nstore:\n  id: plans\n  checkout: dedicated\n');
    const r = run.lint(root);
    assert.deepEqual(r.findings, []);
    assert.equal(r.ok, true);
  });

  test('a store id string gives no finding; a store map with another key or without an id is an error', () => {
    const asString = project();
    plant(asString, 'openspec/config.yaml', 'schema: clarify\n', 'schema: clarify\nstore: plans\n');
    assert.deepEqual(run.lint(asString).findings, []);
    for (const store of ['store:\n  id: plans\n  remote: git@x:y.git\n', 'store:\n  checkout: dedicated\n', 'store:\n  - plans\n']) {
      const root = project();
      plant(root, 'openspec/config.yaml', 'schema: clarify\n', `schema: clarify\n${store}`);
      const r = run.lint(root);
      assert.equal(r.ok, false, store);
      assert.deepEqual(errors(r).map((f) => f.message), ['store must be a store id string or a map with a string `id` and an optional string `checkout`'], store);
    }
  });

  // @scenario kit/openspec-cli :: An unknown key is still reported
  test('an unknown config key is still an error that names it', () => {
    const root = project();
    plant(root, 'openspec/config.yaml', 'schema: clarify\n', 'schema: clarify\nworkflow: fast\n');
    const r = run.lint(root);
    assert.equal(r.ok, false);
    assert.deepEqual(errors(r).map((f) => f.message), ['unknown field "workflow" in config.yaml']);
  });
});

describe('non-failing signals', () => {
  test('marker typo for a scenario of this change is reported as a warning', () => {
    const root = project();
    writeFileSync(join(root, 'tests', 'test_typo.py'), '# @scenario inventory/sales-export :: Sucessful export\ndef test_x(): pass\n');
    const r = run.trace(root);
    assert.equal(r.ok, true);
    assert.ok(warnings(r).some((w) => w.file === 'tests/test_typo.py' && w.line === 1 && /marker names unknown scenario "Sucessful export"/.test(w.message)));
  });

  test('traceability without markers passes with a warning', () => {
    const r = run.trace(project(), null);
    assert.equal(r.ok, true);
    assert.ok(warnings(r).some((w) => /markers were not checked/.test(w.message)));
  });

  test('missing kit block in config context is a warning', () => {
    const root = project();
    plant(root, 'openspec/config.yaml', '  # >>> sdd-kit >>>', '  # sdd-kit');
    const r = run.lint(root);
    assert.equal(r.ok, true);
    assert.ok(warnings(r).some((w) => /no sdd-kit block/.test(w.message)));
  });

  test('MODIFIED requirement over 500 characters is a warning, not an error', () => {
    const root = project();
    plant(root, `${C}/specs/inventory/student-sales/spec.md`, 'quantity and unit price.\n', `quantity and unit price. ${'It also does more things. '.repeat(20)}\n`);
    const r = run.specs(root);
    assert.equal(r.ok, true);
    assert.ok(warnings(r).some((w) => /text is \d+ characters \(maximum 500\)/.test(w.message)));
  });

  test('x- extension keys in .openspec.yaml are not reported (OpenSpec 1.15.0, facts C9)', () => {
    const root = project();
    plant(root, `${C}/.openspec.yaml`, 'schema: clarify\n', 'schema: clarify\nx-goal: G-12\nx-jiraKey: AB-1\n');
    assert.deepEqual(run.lint(root).findings, []);
  });

  test('top-level headings of the 1.15.0 templates (# Proposal, # Spec Delta, ...) pass every check', () => {
    const root = project();
    const titles = { 'proposal.md': 'Proposal', 'design.md': 'Design', 'tasks.md': 'Tasks', 'verification-plan.md': 'Verification Plan', 'specs/inventory/sales-export/spec.md': 'Spec Delta', 'specs/inventory/student-sales/spec.md': 'Spec Delta' };
    for (const [file, title] of Object.entries(titles)) {
      const p = join(root, C, file);
      writeFileSync(p, `# ${title}\n\n${readFileSync(p, 'utf8')}`);
    }
    for (const [name, fn] of Object.entries(run)) {
      const r = fn(root);
      assert.deepEqual(r.findings, [], name);
    }
  });

  test('changes on non-kit schemas are skipped (D11)', () => {
    const root = project();
    plant(root, `${C}/.openspec.yaml`, 'schema: clarify', 'schema: spec-driven');
    for (const fn of [run.answers, run.grounding, run.specs, run.trace]) {
      const r = fn(root);
      assert.equal(r.ok, true);
      assert.equal(r.skipped, true);
    }
  });

  test('check-answers before a round has an artifact only checks format (CI mode)', () => {
    const root = project();
    rmSync(join(root, C, 'verification-plan.md'));
    plant(root, CLAR, '[Answer]: A\n\n### Summary confirmation — Verification round', '[Answer]:\n\n### Summary confirmation — Verification round');
    assert.equal(run.answers(root).ok, true);
    assertCaught(run.answers(root, { artifact: 'verification-plan' }), /Q5 is not answered/);
  });
});

describe('command line', () => {
  const TOOLING = join(REPO, 'kit', 'openspec', 'tooling', 'checks');
  const cli = (root, script, args) => {
    try {
      return { code: 0, out: execFileSync('node', [join(TOOLING, script), ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) };
    } catch (e) {
      return { code: e.status, out: e.stdout, err: e.stderr };
    }
  };
  const scripts = [
    ['check-answers.mjs', ['--change', CHANGE]],
    ['check-grounding.mjs', ['--change', CHANGE]],
    ['check-specs.mjs', ['--change', CHANGE]],
    ['check-traceability.mjs', ['--change', CHANGE, '--markers']],
    ['lint-kit.mjs', []],
  ];
  for (const [script, args] of scripts) {
    test(`${script}: exit 0 and JSON on the good project`, () => {
      const root = project();
      const r = cli(root, script, [...args, '--json']);
      assert.equal(r.code, 0, r.out + r.err);
      const j = JSON.parse(r.out);
      assert.equal(j.ok, true);
      assert.ok(Array.isArray(j.findings));
      assert.match(cli(root, script, args).out, /: OK \(0 error\(s\), 0 warning\(s\)\)/);
    });
  }
  test('exit 1 with readable output on a defect', () => {
    const root = project();
    plantFirstSummary(root, '');
    const r = cli(root, 'check-answers.mjs', ['--change', CHANGE, '--artifact', 'proposal']);
    assert.equal(r.code, 1);
    assert.match(r.out, /ERROR openspec\/changes\/add-sales-export\/clarifications\.md:\d+: "Main" round summary is not confirmed/);
  });
  test('usage errors exit 1', () => {
    const root = project();
    assert.equal(cli(root, 'check-answers.mjs', []).code, 1);
    assert.equal(cli(root, 'check-answers.mjs', ['--change', 'nope']).code, 1);
    const j = cli(root, 'check-specs.mjs', ['--change', 'nope', '--json']);
    assert.equal(j.code, 1);
    assert.match(JSON.parse(j.out).error, /not found/);
  });
  test('--help', () => {
    assert.match(cli(project(), 'lint-kit.mjs', ['--help']).out, /Usage: lint-kit/);
  });
  test('finds the project root from a subdirectory', () => {
    const root = project();
    mkdirSync(join(root, 'apps', 'deep'), { recursive: true });
    const r = execFileSync('node', [join(TOOLING, 'check-specs.mjs'), '--change', CHANGE], { cwd: join(root, 'apps', 'deep'), encoding: 'utf8' });
    assert.match(r, /OK/);
  });
});

describe('scenario markers (any language)', () => {
  test('line comments, block comments and trailing closers', () => {
    // `@S` stands for the marker keyword, so this repository's own marker scan does not count these lines
    const text = [
      '# @S inventory/sales-export :: Successful export',
      '// @S inventory/sales-export :: Empty period',
      '/* @S inventory/sales-export :: Teacher cannot export */',
      '<!-- @S web/sales-page :: Shows the empty state -->',
      '-- @S db/sales :: Totals are rounded   ',
      'no marker here; @S without separator',
    ].join('\n').replaceAll('@S', '@scenario');
    assert.deepEqual(parseMarkers(text), [
      { capability: 'inventory/sales-export', scenario: 'Successful export', line: 1 },
      { capability: 'inventory/sales-export', scenario: 'Empty period', line: 2 },
      { capability: 'inventory/sales-export', scenario: 'Teacher cannot export', line: 3 },
      { capability: 'web/sales-page', scenario: 'Shows the empty state', line: 4 },
      { capability: 'db/sales', scenario: 'Totals are rounded', line: 5 },
    ]);
  });
  test('openspec/ and ignored directories are not scanned', () => {
    const root = project();
    mkdirSync(join(root, 'node_modules', 'x'), { recursive: true });
    writeFileSync(join(root, 'node_modules', 'x', 'a.js'), '// @scenario inventory/sales-export :: Empty period\n');
    const files = new Set(collectMarkers(root).map((m) => m.file));
    assert.deepEqual([...files].sort(), ['tests/test_export.py', 'tests/test_sales.py']);
  });
  test('a marker mentioned in prose or inside a string is not counted', () => {
    const text = [
      'Add `@scenario inventory/sales-export :: Empty period` above the test.',
      "  assert.equal(x, '@scenario inventory/sales-export :: Empty period');",
      "  write(file, '# @scenario inventory/sales-export :: Empty period');",
      '{{!-- @scenario web/sales-page :: Shows the empty state --}}',
    ].join('\n');
    assert.deepEqual(parseMarkers(text).map((m) => m.line), [4]);
  });
  test('paths in openspec/markers-ignore are not scanned', () => {
    const root = project();
    mkdirSync(join(root, 'docs', 'deep', 'examples'), { recursive: true });
    for (const f of ['docs/guide.md', 'docs/deep/examples/a.py', 'NOTES.md', 'tests/fixtures_test.py']) {
      writeFileSync(join(root, f), '# @scenario inventory/sales-export :: Empty period\n');
    }
    const scanned = () => [...new Set(collectMarkers(root).map((m) => m.file))].sort();
    assert.equal(scanned().length, 6);
    writeFileSync(join(root, 'openspec/markers-ignore'), '# examples, not tests\ndocs/\n\n/NOTES.md\ntests/fixtures_*.py\n');
    assert.deepEqual(scanned(), ['tests/test_export.py', 'tests/test_sales.py']);
    writeFileSync(join(root, 'openspec/markers-ignore'), '**/examples\n');
    assert.deepEqual(scanned(), ['NOTES.md', 'docs/guide.md', 'tests/fixtures_test.py', 'tests/test_export.py', 'tests/test_sales.py']);
  });
});

// The clarifications file of a change under the new planning rules (stamped 0.6.0 or later on clarify):
// rounds Main, Technical and Apply without a summary, `Depth:` and `Answer mode:` lines, `Recommended:` lines.
const NEW_RULES_CLAR = `# Clarifications — ${CHANGE}

Depth: medium
Answer mode: file

## Sources

- [desc] Developer description: "Sales export to Excel for accountants"
- [D1] Client request — \`sources/D1.md\`

## Main round

### Q1. Who may download the sales export?
Why this is asked: the file contains prices; this decides the permission rule.
- A. Only accountants
- B. Accountants and school administrators
- C. Not yet defined
- X. Other (please specify)

Recommended: B — the existing export spec in openspec/specs lets accountants and school administrators export

[Answer]: B

### Q2. Which sales go into the file?
Why this is asked: drafts and cancelled sales change the totals.
- A. Only paid sales
- B. All sales with a status column
- C. Not yet defined
- X. Other (please specify)

[Answer]: A

### Q3. Is the monthly email to the director part of this change?
Why this is asked: this is the scope boundary.
- A. Yes
- B. No, later
- C. Not yet defined
- X. Other (please specify)

[Answer]: B

## Technical round

### Q4. What happens when the chosen period has no paid sales?
Why this is asked: an empty file and an error message are different behaviours.
- A. A file with only the header row
- B. An error message, no file
- C. Not yet defined
- X. Other (please specify)

[Answer]: A
`;

/** The good project as a change stamped `stamp` on `schema`, with the new-rules clarifications file. */
function newRulesProject({ stamp = '0.6.0', schema = 'clarify', clar = NEW_RULES_CLAR } = {}) {
  const root = project();
  writeFileSync(join(root, C, '.openspec.yaml'), `schema: ${schema}\ncreated: 2026-10-03\nx-sdd-kit: ${stamp}\n`);
  if (clar !== null) writeFileSync(join(root, CLAR), clar);
  return root;
}
const depthFindings = (r) => r.findings.filter((f) => /Depth/.test(f.message));

describe('new planning rules: the clarifications file (check-answers)', () => {
  test('a new-rules file passes in CI mode and before every artifact, without a summary confirmation', () => {
    const root = newRulesProject();
    for (const extra of [{}, { artifact: 'proposal' }, { artifact: 'specs' }, { artifact: 'design' }, { artifact: 'verification-plan' }, { round: 'Main' }, { round: 'Technical' }]) {
      assert.deepEqual(run.answers(root, extra).findings, [], JSON.stringify(extra));
    }
  });

  test('the specs, the design and the verification plan depend on the Technical round', () => {
    const root = newRulesProject({ clar: NEW_RULES_CLAR.replace(/## Technical round[\s\S]*$/, '') });
    for (const artifact of ['specs', 'design', 'verification-plan']) assertCaught(run.answers(root, { artifact }), /"## Technical round" is missing/);
    assert.equal(run.answers(root, { artifact: 'proposal' }).ok, true);
  });

  test('a blank answer keeps its round open', () => {
    const root = newRulesProject({ clar: NEW_RULES_CLAR.replace('[Answer]: A\n\n### Q3.', '[Answer]:\n\n### Q3.') });
    assertCaught(run.answers(root, { artifact: 'proposal' }), /Q2 is not answered/);
  });

  test('a round with "No questions." is closed; a round with neither a question nor that line is not', () => {
    const none = NEW_RULES_CLAR.replace(/## Technical round[\s\S]*$/, '## Technical round\n\nNo questions.\n');
    assert.deepEqual(run.answers(newRulesProject({ clar: none }), { artifact: 'specs' }).findings, []);
    const empty = NEW_RULES_CLAR.replace(/## Technical round[\s\S]*$/, '## Technical round\n');
    assertCaught(run.answers(newRulesProject({ clar: empty }), { artifact: 'specs' }), /"Technical" round has no question and no "No questions\." line/);
    const both = NEW_RULES_CLAR.replace('## Technical round\n', '## Technical round\n\nNo questions.\n');
    assertCaught(run.answers(newRulesProject({ clar: both })), /"Technical" round has questions and the line "No questions\."/);
  });

  test('the answer mode must be chat, file or discussion', () => {
    for (const mode of ['chat', 'file', 'discussion']) assert.deepEqual(run.answers(newRulesProject({ clar: NEW_RULES_CLAR.replace('Answer mode: file', `Answer mode: ${mode}`) })).findings, [], mode);
    assertCaught(run.answers(newRulesProject({ clar: NEW_RULES_CLAR.replace('Answer mode: file', 'Answer mode: email') })), /Answer mode "email".*chat, file or discussion/);
  });

  test('the rounds of the earlier rules are unknown on a new-rules change', () => {
    const r = run.answers(newRulesProject({ clar: NEW_RULES_CLAR.replace('## Technical round', '## Specs round') }));
    assert.ok(warnings(r).some((w) => /unknown round "Specs" \(expected Main, Technical, Apply\)/.test(w.message)), JSON.stringify(r.findings));
  });

  // @scenario questions/depth :: Missing level line
  test('a missing Depth line is reported with the three levels', () => {
    const r = run.answers(newRulesProject({ clar: NEW_RULES_CLAR.replace('Depth: medium\n', '') }));
    assertCaught(r, /"Depth:" line is missing.*low, medium or high/);
  });

  // @scenario questions/depth :: Unknown level
  test('an unknown level is reported with the three levels', () => {
    const r = run.answers(newRulesProject({ clar: NEW_RULES_CLAR.replace('Depth: medium', 'Depth: extreme') }));
    assertCaught(r, /Depth "extreme".*must be low, medium or high/);
    for (const level of ['low', 'medium', 'high']) assert.deepEqual(depthFindings(run.answers(newRulesProject({ clar: NEW_RULES_CLAR.replace('Depth: medium', `Depth: ${level}`) }))), [], level);
  });

  // @scenario questions/depth :: Older change keeps its depth names
  test('a change stamped 0.5.0 keeps its depth names and its rules', () => {
    const root = newRulesProject({ stamp: '0.5.0', clar: null });
    plant(root, CLAR, 'Depth: Standard', 'Depth: Comprehensive');
    assert.deepEqual(run.answers(root).findings, []);
    for (const artifact of ['proposal', 'specs', 'design', 'verification-plan']) assert.deepEqual(run.answers(root, { artifact }).findings, [], artifact);
    // the earlier rules still need the summary confirmation
    plantFirstSummary(root, '');
    assertCaught(run.answers(root, { artifact: 'proposal' }), /summary is not confirmed/);
  });

  test('an unstamped change keeps its rules', () => {
    const root = project();
    plantFirstSummary(root, '');
    assertCaught(run.answers(root, { artifact: 'proposal' }), /summary is not confirmed/);
  });

  test('a change on a removed test-case schema is no longer checked: only clarify has question rounds', () => {
    for (const schema of ['clarify-qa', 'clarify-ai-qa']) {
      const root = newRulesProject({ schema, clar: null });
      for (const fn of [run.answers, run.grounding]) {
        const r = fn(root);
        assert.equal(r.skipped, true, `${schema}: ${JSON.stringify(r)}`);
        assert.match(r.reason, /only in "clarify"\)$|applies to "clarify"\)$/, schema);
      }
    }
  });

  // @scenario questions/recommendations :: Recommendation in the file
  test('a recommendation line under a question is accepted', () => {
    const root = newRulesProject();
    assert.deepEqual(run.answers(root).findings, []);
    const multi = NEW_RULES_CLAR.replace('[Answer]: A\n\n### Q3.', 'Recommended: A, B — [D1] names paid sales\n\n[Answer]: A\n\n### Q3.');
    assert.deepEqual(run.answers(newRulesProject({ clar: multi })).findings, []);
  });

  // @scenario questions/recommendations :: Recommendation names an unknown option
  test('a recommendation that names an option the question does not have is reported', () => {
    const root = newRulesProject({ clar: NEW_RULES_CLAR.replace('Recommended: B —', 'Recommended: D —') });
    assertCaught(run.answers(root), /Q1: the recommended option D is not an option of the question/);
  });

  test('a recommendation without letters or without a reason is reported', () => {
    for (const line of ['Recommended: accountants only', 'Recommended: B']) {
      const root = newRulesProject({ clar: NEW_RULES_CLAR.replace(/Recommended: B — .*/, line) });
      assertCaught(run.answers(root), /Q1: the recommendation must read "Recommended: <letters> — <reason>"/);
    }
  });
});

describe('new planning rules: a closed round is a valid source (check-grounding)', () => {
  // @scenario questions/rounds :: Answer of a closed round is a valid source
  test('the proposal cites Q3 of a Main round closed without a summary confirmation', () => {
    const root = newRulesProject();
    assert.match(readFileSync(join(root, C, 'proposal.md'), 'utf8'), /\[Q3\]/);
    assert.deepEqual(run.grounding(root).findings, []);
  });

  // @scenario questions/rounds :: Answer of an open round is not a source
  test('the design cites an answered question of a Technical round with a blank answer', () => {
    const open = NEW_RULES_CLAR.concat('\n### Q5. Is the file name localised?\nWhy this is asked: the download name depends on it.\n- A. Yes\n- B. No\n- X. Other (please specify)\n\n[Answer]:\n');
    const root = newRulesProject({ clar: open });
    plant(root, `${C}/design.md`, 'fine for a synchronous response [Q2]', 'fine for a synchronous response [Q4]');
    assertCaught(run.grounding(root), /\[Q4\] belongs to the Technical round, which is not closed/);
  });
});
