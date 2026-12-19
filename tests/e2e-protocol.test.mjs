// Text tests for the E2E stage protocol (changes faster-test-stage and own-tests-only): the reuse of a running
// application, the worker limit, which tests run while failing tests are fixed, and that every run runs only the
// change's E2E test files, which e2e-run.mjs selects itself (change e2e-run-own-files). These tests read the kit text of
// openspec/protocols/e2e.md and check that each rule is stated in the section where the agent reads it.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = readFileSync(join(REPO, 'kit', 'openspec', 'protocols', 'e2e.md'), 'utf8');
// collapse line breaks so phrases may wrap
const flat = (s) => s.replace(/\s+/g, ' ');
/** The section `## <n>. <title>` up to the next `## <n>.` heading, fenced examples included. */
const section = (n, title) => {
  const m = RAW.match(new RegExp(`\\n## ${n}\\. ${title}\\n([\\s\\S]*?)(?=\\n## \\d+\\. |$)`));
  assert.ok(m, `section "${n}. ${title}" not found in e2e.md`);
  return flat(m[1]);
};

describe('e2e protocol: a running application is reused', () => {
  // @scenario e2e/tests :: Protocol config reuses the running application
  test('the webServer entry of the Playwright configuration example has reuseExistingServer: true', () => {
    const s = section(3, 'Playwright');
    const web = s.match(/webServer: [^\n]*?\{([^}]*)\}/);
    assert.ok(web, 'the config example has a webServer entry');
    assert.match(web[1], /reuseExistingServer: true/);
    assert.doesNotMatch(s, /reuseExistingServer: false/);
    // the worker limit of the runner is named where the config is described
    assert.match(s, /`e2e-run\.mjs` runs Playwright with two workers, or with the number in the environment variable `E2E_WORKERS`/);
  });

  // @scenario e2e/tests :: Protocol forbids E2E beside another suite
  test('the E2E tests never run at the same time as another test suite', () => {
    assert.match(section(7, 'Running the tests'), /The E2E tests never run at the same time as another test suite/);
  });
});

describe('e2e protocol: only the change\'s E2E test files run', () => {
  // @scenario e2e/tests :: Protocol forbids a run of the whole folder
  test('e2e-run.mjs runs only the change\'s E2E test files, which it selects itself, and never the whole E2E test folder', () => {
    const s = section(7, 'Running the tests');
    assert.match(s, /`e2e-run\.mjs` runs only the change's E2E test files, which it selects itself, and never the whole E2E test folder, so the tests of other changes do not run/);
    assert.match(s, /It selects the files of the `Tests:` folder that hold an `@scenario` reference to a scenario the change lists for E2E/);
    assert.doesNotMatch(s, /@case|`e2e` cases/);
    assert.match(s, /Files or a title after `--` only narrow a run while failing tests are fixed \(§8\)/);
    // the agent no longer lists the files itself
    assert.doesNotMatch(s, /Every run passes the change's E2E test files after `--`/);
    assert.doesNotMatch(s, /# every test/);
    // the normal run is the bare command; files after `--` appear only as a narrowed rerun
    assert.match(s, /node openspec\/tooling\/bin\/e2e-run\.mjs --change <change> +# the change's E2E test files, selected by the script/);
    const raw = RAW.match(/\n## 7\. Running the tests\n([\s\S]*?)(?=\n## \d+\. |$)/)[1];
    const narrowed = raw.split('\n').filter((l) => /e2e-run\.mjs --change <change> -- +\S/.test(l));
    for (const line of narrowed) assert.match(line, /# while fixing/, `a narrowed run not marked as a fix rerun: ${line}`);
    // a run that names no test file of the change is an error, not a run of the whole folder
    assert.match(s, /When no file of the folder references the change, the script stops with an error that names the folder and the reference to write; no run is recorded/);
  });

  test('the example: the script runs export.spec.ts, which references the change, and not login.spec.ts of an archived change', () => {
    const s = section(7, 'Running the tests');
    assert.match(s, /in the folder `e2e\/`, `export\.spec\.ts` holds tests that reference the change's scenarios and `login\.spec\.ts` only tests of an archived change: the script passes only `export\.spec\.ts` to Playwright, as the exact pattern `\/\(\?:\^\|\\\/\)e2e\\\/export\\\.spec\\\.ts\$\/`, so neither `login\.spec\.ts` nor a `bulk-export\.spec\.ts` nor an `orders\/export\.spec\.ts` is run/);
  });

  // @scenario workflow/test-runs :: E2E only after the end run
  test('e2e.md starts the E2E tests after the end run of the change\'s own tests and every subagent\'s tests', () => {
    const s = section(7, 'Running the tests');
    assert.match(s, /start them only after the run of the change's own test files and the quality checks and every subagent's tests have ended/);
    assert.doesNotMatch(s, /after the full suite/);
  });
});

describe('e2e protocol: reruns while tests are fixed', () => {
  // @scenario e2e/tests :: Protocol limits reruns to the failing tests
  test('while tests are fixed only the failing tests run again, by file or by title, then one run of the change\'s E2E files', () => {
    const s = section(8, 'Failing tests');
    assert.match(s, /After the first run of the change's E2E test files, while tests are fixed, run only the failing tests again, by file or by title/);
    assert.match(s, /When they pass, make one run of the change's E2E test files \(`e2e-run\.mjs --change <change>`, nothing after `--`\): it proves the stage/);
    assert.doesNotMatch(s, /full run/);
    // the section on running the tests no longer lets a single rerun stand in for the run that proves the stage
    assert.doesNotMatch(section(7, 'Running the tests'), /A rerun of only the fixed test is enough/);
  });
});

describe('e2e protocol: the stage works from the scenarios listed in e2e.md', () => {
  test('the stage applies to clarify and lean only, optional on both', () => {
    const intro = flat(RAW.split('\n## 1. ')[0]);
    assert.match(intro, /Applies to changes on the `clarify` and `lean` schemas that need E2E/);
    assert.match(intro, /\| `clarify` \| optional: the Main round E2E question switches it on; no `e2e\.md` means no E2E \|/);
    assert.match(intro, /\| `lean` \| optional: the AI asks before the implementation; no `e2e\.md` means no E2E \|/);
    assert.doesNotMatch(RAW, /clarify-ai-qa|clarify-qa|test-cases|@case|labelled `e2e`/);
  });

  // @scenario e2e/stage :: Accepted case names a listed scenario
  test('an accepted case is a scenario listed under ## Scenarios that ## Accepted cases names with a reason', () => {
    assert.match(section(2, 'The stage record `e2e\\.md`'), /\| `## Accepted cases` \| `- <capability-path> :: <Scenario name> — <reason>`, a scenario listed under `## Scenarios` \(§8\) \|/);
  });

  // @scenario e2e/stage :: Skipped E2E lists the e2e cases for QA
  test('a skip puts every scenario listed for E2E under "Not verified automatically"', () => {
    const s = section(11, 'Skipping E2E');
    assert.match(s, /put every scenario listed for E2E in `e2e\.md` under "Not verified automatically" in `apply-report\.md` \(§12\): at the end of the implementation, or at the end of the stage when E2E is skipped during it/);
    assert.match(s, /tell the developer that E2E was skipped/);
  });

  // @scenario e2e/stage :: Skip before the stage lists the listed scenarios for QA
  test('a skip before the stage lists the scenarios for QA at the end of the implementation and says E2E was skipped', () => {
    const s = section(11, 'Skipping E2E');
    assert.match(s, /set `Mode: skipped`/);
    assert.match(s, /tell the developer that E2E was skipped/);
    assert.match(s, /put every scenario listed for E2E in `e2e\.md` under "Not verified automatically" in `apply-report\.md` \(§12\): at the end of the implementation/);
    assert.match(section(12, 'The report for QA'), /At the end of the stage \(or of the implementation, when E2E is skipped\) update `apply-report\.md`/);
    assert.match(section(12, 'The report for QA'), /when E2E is skipped, every scenario listed for E2E goes there too/);
  });

  // @scenario e2e/stage :: Developer skips E2E on purpose
  test('a skip on purpose sets Mode: skipped, writes no E2E test and tells the developer', () => {
    const s = section(11, 'Skipping E2E');
    assert.match(s, /^ ?When the change does not need E2E, the developer skips it on purpose, or Playwright is not allowed:/);
    assert.match(s, /write no E2E test, set `Mode: skipped`/);
    assert.match(s, /`Note: skipped on purpose by the developer`/);
    assert.match(s, /tell the developer that E2E was skipped/);
  });
});

describe('e2e protocol: each change decides whether it needs E2E', () => {
  const QUESTIONS = flat(readFileSync(join(REPO, 'kit', 'openspec', 'protocols', 'questions.md'), 'utf8'));
  const schema = (name) => flat(readFileSync(join(REPO, 'kit', 'openspec', 'schemas', name, 'schema.yaml'), 'utf8'));

  // @scenario e2e/stage :: Web change in a monorepo gets the E2E question
  test('the Main round of clarify asks a web application in a monorepo whether it needs E2E and against which backend', () => {
    assert.match(QUESTIONS, /\| Main \| `proposal\.md` \| [^|]*on a web application in a monorepo, whether the change needs E2E and against which backend \|/);
    assert.match(QUESTIONS, /On a web application in a monorepo the Main round also asks whether the change needs E2E tests through the web interface and against which backend/);
    assert.match(schema('clarify'), /Write `## Main round` with questions per the protocol [^]*?For a web application in a monorepo, also ask whether the change needs E2E and against which backend \(`openspec\/protocols\/e2e\.md` section 1\)/);
    const s = section(1, 'Does the change need E2E\\?');
    assert.match(s, /\*\*`clarify`\.\*\* The Main round asks it \(`openspec\/protocols\/questions\.md` §3\), one question with the backend choice in its options/);
    assert.match(s, /Ask it on every change of a web application in a monorepo/);
  });

  // @scenario e2e/stage :: Lean change is asked before the implementation
  test('on lean the AI asks before the first task whether the change needs E2E and records the answer in e2e.md', () => {
    assert.match(schema('lean'), /E2E: before the first task ask the developer whether the change needs E2E \(a web application in a monorepo only\) and against which backend, and record the answer in `e2e\.md`/);
    assert.match(section(1, 'Does the change need E2E\\?'), /\*\*`lean`\.\*\* There are no question rounds: before the first task ask the developer the same question and record the answer in `e2e\.md` at once \(§2\)/);
  });
});
