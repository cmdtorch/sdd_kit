// Text tests for change fewer-e2e-tests (design D6, D7): which scenarios get E2E on changes stamped 0.9.0 or later,
// the 1–3 guide, the never-delete rule until the archive, the pruning after the archive (openspec/protocols/e2e.md
// §13) and the command /sdd:e2e-prune. They read the kit text under kit/ and check that each rule is stated where the
// agent reads it.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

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

describe('e2e/pruning: coverage below the interface', () => {
  // @scenario e2e/pruning :: Same behaviour without the reference
  test('only a test outside the Tests: folder with the same @scenario reference covers a test to delete', () => {
    assert.match(pruning(), /Only a test outside the `Tests:` folder that carries the same `@scenario` reference covers it: a backend test of the same behaviour without the reference, or another E2E test with the reference, does not/);
    assert.doesNotMatch(E2E, /@case/);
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
    assert.match(pruning(), /Never change what a kept test checks or its `@scenario` reference/);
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
