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
    assert.match(s, /the files of the `Tests:` folder that hold a test referencing a case or scenario of the change \(an `@case` of its `e2e` cases or an `@scenario` of its listed scenarios\)/);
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
