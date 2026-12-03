// Text tests for change fewer-e2e-tests (design D6, D7): which scenarios and cases get E2E on changes stamped 0.9.0
// or later, the 1–3 guide, the AI QA reviewer's finding for an unneeded `e2e` label, the never-delete rule until the
// archive, the pruning after the archive (openspec/protocols/e2e.md §13) and the command /sdd:e2e-prune. They read
// the kit text under kit/ and check that each rule is stated where the agent reads it.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkTestCases } from '../kit/openspec/tooling/checks/check-test-cases.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const kit = (...p) => readFileSync(join(REPO, 'kit', ...p), 'utf8');
// collapse line breaks so phrases may wrap
const flat = (s) => s.replace(/\s+/g, ' ');
/** The section `## <n>. <title>` of a protocol up to the next `## <n>.` heading, fenced examples included. */
function section(raw, file, n, title) {
  const m = raw.match(new RegExp(`\\n## ${n}\\. ${title}\\n([\\s\\S]*?)(?=\\n## \\d+\\. |$)`));
  assert.ok(m, `section "${n}. ${title}" not found in ${file}`);
  return flat(m[1]);
}
const E2E = kit('openspec', 'protocols', 'e2e.md');
const e2e = (n, title) => section(E2E, 'e2e.md', n, title);
const TC = kit('openspec', 'protocols', 'test-cases.md');
const labels = () => section(TC, 'test-cases.md', 2, 'Writing test cases');
const REVIEW = flat(kit('openspec', 'protocols', 'review-test-cases.md'));
const AGENT = flat(kit('claude', 'agents', 'test-cases-reviewer.md'));
const pruning = () => e2e(13, 'Pruning after the archive');
const COMMAND_FILE = ['claude', 'commands', 'sdd', 'e2e-prune.md'];

describe('e2e/tests: which scenarios are listed for E2E', () => {
  const what = () => e2e(6, 'Writing the tests');
  const RULE = /On a change stamped 0\.9\.0 or later, list a scenario only when it checks the frontend together with the real backend/;

  // @scenario e2e/tests :: Main path listed
  test('on 0.9.0 or later a scenario is listed only when it joins the frontend and the real backend: the main path', () => {
    assert.match(what(), RULE);
    assert.match(what(), /the main path of the feature/);
  });

  // @scenario e2e/tests :: Field validation not listed
  test('field validation, boundary values, calculation variants, sorting and filters are never listed', () => {
    assert.match(what(), /Never list field validation, boundary values, calculation variants, sorting or filters/);
    assert.match(what(), /tested below the interface/);
    // the E2E question of the Main round names the same rule
    const q = flat(kit('openspec', 'protocols', 'questions.md'));
    assert.match(q, /E2E checks only that the frontend and the real backend work together; everything else is tested below the interface/);
  });

  // @scenario e2e/tests :: Change stamped before 0.9.0
  test('a change stamped below 0.9.0 or unstamped lists every scenario that goes through the interface', () => {
    assert.match(what(), /On a change stamped below 0\.9\.0 or without the stamp, list every scenario that goes through the interface/);
  });

  // @scenario e2e/tests :: Access rights on a screen listed
  test('access rights on a screen are listed', () => {
    assert.match(what(), RULE);
    assert.match(what(), /access rights on a screen/);
  });

  // @scenario e2e/tests :: Data across screens listed
  test('data updated across screens is listed', () => {
    assert.match(what(), RULE);
    assert.match(what(), /data updated across screens/);
  });
});

describe('e2e/tests: more than three E2E items in a capability', () => {
  // @scenario e2e/tests :: Four listed scenarios
  test('more than three listed scenarios of one capability are shown with the reason each needs E2E, before the tests', () => {
    assert.match(e2e(6, 'Writing the tests'), /When more than three scenarios of one capability are listed, show the developer that capability's list with the reason each scenario needs E2E, before writing the tests/);
  });

  // @scenario e2e/tests :: Three listed scenarios
  test('three or fewer are shown without a reason per scenario', () => {
    assert.match(e2e(6, 'Writing the tests'), /With three or fewer, show the list without a reason per scenario/);
  });
});

describe('e2e/tests: E2E tests are deleted only by pruning', () => {
  // @scenario e2e/tests :: Test of an open change
  test('until the archive a test that is not accepted is never skipped, deleted or weakened', () => {
    assert.match(e2e(8, 'Failing tests'), /Until the change is archived, never skip, delete or weaken a test that is not accepted/);
    assert.match(e2e(8, 'Failing tests'), /Change only how a step is performed\*\* \(selectors, waits\), never what the test checks/);
    const t = flat(kit('openspec', 'protocols', 'testing.md'));
    assert.match(t, /An E2E test of an archived change is deleted only in the pruning of that change, with the developer's consent \(`openspec\/protocols\/e2e\.md` §13\)/);
  });

  // @scenario e2e/tests :: Test of an archived change deleted in pruning
  test('after the archive an E2E test is deleted only in the pruning of its change, after the developer agrees', () => {
    assert.match(e2e(8, 'Failing tests'), /After the archive an E2E test is deleted only in the pruning of its change, with the developer's consent \(§13\)/);
    assert.match(pruning(), /When the developer agrees, delete the agreed tests/);
  });
});

describe('test-cases/document: the e2e label', () => {
  const RULE = /On a change stamped 0\.9\.0 or later a case carries `e2e` only when it checks the frontend together with the real backend: the main path of the feature, access rights on a screen, or data updated across screens/;

  // @scenario test-cases/document :: Main path labelled e2e
  test('on 0.9.0 or later the main path through the screen is labelled e2e', () => {
    assert.match(labels(), RULE);
    assert.match(labels(), /Labels: automated, e2e/);
  });

  // @scenario test-cases/document :: Boundary value labelled automated only
  test('field validation, boundary values, calculation variants, sorting and filters are labelled automated without e2e', () => {
    assert.match(labels(), /Field validation, boundary values, calculation variants, sorting and filters are labelled `automated` without `e2e`/);
  });

  // @scenario test-cases/document :: Change stamped before 0.9.0
  test('a change stamped below 0.9.0 keeps the earlier rule, and the check does not judge the e2e label', () => {
    assert.match(labels(), /On a change stamped below 0\.9\.0 or without the stamp, `e2e` marks every case whose path goes through the interface/);
    assert.match(labels(), /no check judges whether a case needs `e2e`/);
    // check-test-cases on a clarify-ai-qa change stamped 0.8.1 with a boundary case labelled automated, e2e
    const root = mkdtempSync(join(tmpdir(), 'sdd-kit-prune-tc-'));
    cpSync(join(REPO, 'fixtures', 'projects', 'ai-qa-good'), root, { recursive: true });
    cpSync(join(REPO, 'kit', 'openspec'), join(root, 'openspec'), { recursive: true });
    const dir = join(root, 'openspec', 'changes', 'add-sale-export');
    writeFileSync(join(dir, '.openspec.yaml'), 'schema: clarify-ai-qa\ncreated: 2026-10-20\nx-sdd-kit: 0.8.1\n');
    const tcFile = join(dir, 'test-cases.md');
    const anchor = '#### Case: Draft sale is left out\n';
    const tc = readFileSync(tcFile, 'utf8');
    assert.ok(tc.includes(anchor), 'fixture test-cases.md has the case "Draft sale is left out"');
    const boundary = '#### Case: Export period of exactly 366 days is rejected\nLabels: automated, e2e\n- **Given** an accountant on the export screen\n- **When** the accountant exports the 366 days from 2026-01-01 to 2027-01-01\n- **Then** the export screen shows the message "The period is longer than a year"\n\n';
    // a stamped change needs a manual reason on the fixture's manual case
    const manual = '#### Case: Long file name is shown in full\nLabels: manual\n';
    assert.ok(tc.includes(manual), 'fixture test-cases.md has the manual case "Long file name is shown in full"');
    writeFileSync(tcFile, tc.replace(anchor, boundary + anchor).replace(manual, `${manual}Manual reason: cannot be automated: a person judges how the name wraps\n`));
    const r = checkTestCases({ root, change: 'add-sale-export' });
    const about = r.findings.filter((f) => f.message.includes('Export period of exactly 366 days is rejected'));
    assert.deepEqual(about, [], JSON.stringify(about));
    assert.equal(r.ok, true, JSON.stringify(r.findings.filter((f) => f.level === 'error')));
  });
});

describe('test-cases/document: more than three e2e cases in a capability', () => {
  // @scenario test-cases/document :: Four e2e cases
  test('more than three e2e cases of one capability are shown with their reasons before the stage is complete', () => {
    assert.match(labels(), /When more than three cases of one capability are labelled `e2e` after the AI review loop, show the developer that capability's `e2e` cases with the reason each one needs E2E, before the stage is complete/);
  });

  // @scenario test-cases/document :: Three e2e cases
  test('three or fewer e2e cases need no such list', () => {
    assert.match(labels(), /With three or fewer there is no such list/);
  });
});

describe('test-cases/review: the AI QA reviewer reports an unneeded e2e label', () => {
  // @scenario test-cases/review :: Validation case labelled e2e
  test('on 0.9.0 or later an e2e label on a case without the frontend and the real backend is a major finding', () => {
    assert.match(REVIEW, /\*\*Unneeded `e2e` label\*\* \(changes stamped 0\.9\.0 or later\)/);
    assert.match(REVIEW, /a case labelled `e2e` that does not check the frontend together with the real backend \(field validation, a boundary value, a calculation variant, sorting or a filter\) is a `major` finding; suggest the label `automated` without `e2e`/);
    assert.match(REVIEW, /`major` — [^.]*an unneeded `e2e` label/);
    // the reviewer reads the stamp
    assert.match(REVIEW, /`openspec\/changes\/<change>\/\.openspec\.yaml` — the kit version stamp `x-sdd-kit`/);
    assert.match(AGENT, /on a change stamped 0\.9\.0 or later an unneeded `e2e` label is a major finding/);
  });

  // @scenario test-cases/review :: Label removed in the review loop
  test('the main agent fixes the finding by removing e2e and keeping automated', () => {
    assert.match(REVIEW, /For an unneeded `e2e` label, remove `e2e` and keep `automated`/);
  });

  // @scenario test-cases/review :: Main path labelled e2e
  test('a case of the main path, access rights on a screen or data across screens keeps its label without a finding', () => {
    assert.match(REVIEW, /A case of the main path, of access rights on a screen or of data updated across screens keeps its `e2e` label: no finding/);
  });

  // @scenario test-cases/review :: Change stamped before 0.9.0
  test('on a change stamped below 0.9.0 the reviewer does not judge the e2e label', () => {
    assert.match(REVIEW, /On a change stamped below 0\.9\.0 or without the stamp, do not judge the `e2e` label/);
  });

  // @scenario ui-sources/coverage :: Only e2e case of a UI scenario is not reported
  test('the only e2e case of a scenario that a built element names is not reported', () => {
    assert.match(REVIEW, /Never report the `e2e` label of the only `e2e` case of a scenario that an `in scope` or `mock` element of `ui-inventory\.md` names: the test-case check requires it/);
    assert.match(REVIEW, /`openspec\/changes\/<change>\/ui-inventory\.md` — in UI mode/);
    assert.match(AGENT, /except the only `e2e` case of a scenario that a built UI element names/);
    // the UI rule says the same, by stamp
    const ui = flat(kit('openspec', 'protocols', 'ui-inventory.md'));
    assert.match(ui, /on a change stamped 0\.9\.0 or later at least one test case under a scenario that a built element names carries the `e2e` label/);
    assert.match(ui, /on a change stamped below 0\.9\.0 or without the stamp every test case under such a scenario carries it/i);
    for (const schema of ['clarify-ai-qa', 'clarify-qa']) {
      const instr = flat(kit('openspec', 'schemas', schema, 'schema.yaml'));
      assert.match(instr, /on a change stamped 0\.9\.0 or later at least one case under a scenario that an `in scope` or `mock` element of `ui-inventory\.md` names carries `e2e`/, schema);
    }
  });
});

describe('e2e/pruning: keep and delete', () => {
  // @scenario e2e/pruning :: Access-rights test not on the main path
  test('keep is the main path of each capability; an access-rights test off the main path goes under delete with its coverage', () => {
    assert.match(pruning(), /\*\*keep\*\*: the tests of the main path of each capability, usually one to three per capability/);
    assert.match(pruning(), /\*\*delete\*\*: every other test/);
    assert.match(pruning(), /An access-rights or cross-screen test that is not the main path goes under delete with its coverage/);
  });

  // @scenario e2e/pruning :: Keep and delete shown together
  test('both groups are shown in one message before any file changes', () => {
    assert.match(pruning(), /Show the developer both groups, keep and delete, in one message before any file changes/);
  });
});

describe("e2e/pruning: the developer's consent", () => {
  // @scenario e2e/pruning :: Developer agrees to the covered tests only
  test('a "not covered" test the developer says nothing about is kept', () => {
    assert.match(pruning(), /Delete nothing before the developer agrees to the list/);
    assert.match(pruning(), /When the developer agrees to the list and says nothing about a "not covered" test, keep it/);
  });

  // @scenario e2e/pruning :: Developer agrees to an uncovered test by name
  test('a "not covered" test is deleted only on an explicit agreement to delete that test', () => {
    assert.match(pruning(), /A "not covered" test is deleted only when the developer explicitly agrees to delete that test/);
    assert.match(pruning(), /record the developer's words as its consent/);
  });

  // @scenario e2e/pruning :: Developer declines
  test('a declined pruning changes no file, tags no test and is recorded as postponed', () => {
    assert.match(pruning(), /When the developer declines or says "not now", change no test file, tag no test, and record `Status: postponed`/);
  });
});

describe('e2e/pruning: what is deleted and how', () => {
  // @scenario e2e/pruning :: Snapshot step of an archived change
  test('snapshot steps are always under delete, with no coverage entry and no separate consent', () => {
    assert.match(pruning(), /Snapshot steps of the visual check \(§9\) are always under delete, without a coverage entry and without a separate consent: they are deleted together with the agreed tests/);
  });

  // @scenario e2e/pruning :: Last test of a file deleted
  test('a file left with no test is removed and no deleted test is copied anywhere', () => {
    assert.match(pruning(), /A file left with no test is removed/);
    assert.match(pruning(), /Never copy a deleted test into the archived change or any other folder: git history keeps it/);
  });

  // @scenario e2e/pruning :: Run record kept
  test("the archived change's e2e-runs.json stays unchanged", () => {
    assert.match(pruning(), /Leave the archived `e2e-runs\.json` unchanged/);
  });

  // @scenario e2e/pruning :: Main-path test kept
  test('every kept test gets the @regression tag, keeping what it checks and its reference', () => {
    assert.match(pruning(), /Every kept test gets the Playwright tag `@regression`, in its title or in its `tag` option/);
    assert.match(pruning(), /a test that already carries it is left as it is/);
    assert.match(pruning(), /Never change what a kept test checks or its `@case` \/ `@scenario` reference/);
    assert.match(pruning(), /\{ tag: '@regression' \}/);
  });

  // @scenario e2e/pruning :: Uncovered test the developer keeps
  test('a test the developer does not let go is kept and tagged too', () => {
    assert.match(pruning(), /A test the developer does not let go is kept and tagged too/);
  });

  // @scenario e2e/pruning :: Accepted case during pruning
  test('the skipped test of an accepted case is in neither group', () => {
    assert.match(pruning(), /The skipped test of an accepted case \(§8\) is in neither group: neither deleted nor tagged/);
  });
});

describe('e2e/pruning: the record of a finished pruning', () => {
  /** The subsection `### 13.7 Record` of e2e.md, up to the next `### ` heading. */
  const record = () => {
    const m = pruning().match(/### 13\.7 Record (.*?)(?= ### |$)/);
    assert.ok(m, 'subsection "13.7 Record" not found in e2e.md §13');
    return m[1];
  };

  // @scenario e2e/pruning :: Finished pruning recorded
  test('§13.7: the AI writes a ## Pruning section in the archived e2e.md with the kept, deleted and later tests', () => {
    const r = record();
    assert.match(r, /Write a `## Pruning` section at the end of the archived change's `e2e\.md` \(`openspec\/changes\/archive\/<name>\/e2e\.md`\)/);
    assert.match(r, /`Status:` is `done` or `postponed`/);
    assert.match(r, /Entries are `keep`, `delete` or `later`, each `<file> :: <title>` as the script prints it/);
    assert.match(r, /A `delete` entry ends with `covered by <file>:<line>\[, …\]`, `not covered — consent: <the developer's words>`, or `snapshot step`/);
    // the example shows a finished pruning: one kept test, deleted tests with coverage and with consent
    assert.match(r, /## Pruning Status: done - keep: \S+ :: [^-]+ - delete: \S+ :: .+? — covered by \S+:\d+ - delete: \S+ :: .+? — not covered — consent: /);
    // a decline is recorded as postponed (§13.4)
    assert.match(pruning(), /record `Status: postponed`/);
  });

  // @scenario e2e/pruning :: Finished pruning recorded
  test('the command ends each change with the ## Pruning record in the archived e2e.md', () => {
    const cmd = flat(kit(...COMMAND_FILE));
    assert.match(cmd, /3\. For each change: .*?, and write the `## Pruning` record in the archived `e2e\.md`/);
    assert.match(cmd, /Change only the E2E test files of the pruning and the archived `e2e\.md`/);
  });
});

describe('e2e/pruning: the command /sdd:e2e-prune', () => {
  // @scenario e2e/pruning :: Command with a name
  test('with a name the command prunes only that archived change, following e2e.md §13', () => {
    const raw = kit(...COMMAND_FILE);
    assert.match(raw, /^---\ndescription: [^\n]+\nargument-hint: "\[archived-change\]"\n---\n<!-- sdd-kit: managed file\./);
    const cmd = flat(raw);
    assert.match(cmd, /With a name, prune only that archived change/);
    assert.match(cmd, /node openspec\/tooling\/bin\/e2e-prune\.mjs --change archive\/<name>/);
    assert.match(cmd, /Without a name, run `node openspec\/tooling\/bin\/e2e-prune\.mjs --pending` and prune the listed changes one at a time/);
    assert.match(cmd, /Follow `openspec\/protocols\/e2e\.md` §13/);
    assert.match(pruning(), /`\/sdd:e2e-prune \[<archived change>\]`/);
  });
});
