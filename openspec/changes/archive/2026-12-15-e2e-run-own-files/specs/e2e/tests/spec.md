## MODIFIED Requirements

### Requirement: The E2E stage runs only the change's E2E tests
Every E2E run of the stage SHALL run only the change's E2E test files. Without file arguments `e2e-run.mjs` SHALL select them itself: the files of the E2E test folder holding a reference to a case or scenario of the change that needs E2E. It SHALL NOT run the whole E2E test folder, so the tests of other changes do not run.

#### Scenario: Another change's E2E test is not run
- **GIVEN** an E2E test folder `e2e/` with `export.spec.ts`, whose tests reference the change's scenarios, and `login.spec.ts`, whose tests reference only an archived change
- **WHEN** the AI runs `node openspec/tooling/bin/e2e-run.mjs --change <change>`
- **THEN** Playwright gets `export.spec.ts` as its only file
- **AND** `login.spec.ts` is not run

#### Scenario: Protocol forbids a run of the whole folder
- **GIVEN** the installed kit
- **WHEN** the section "Running the tests" of `openspec/protocols/e2e.md` is read
- **THEN** it says that `e2e-run.mjs` runs only the change's E2E test files, which it selects itself, and never the whole E2E test folder

#### Scenario: Case references select the files
- **GIVEN** a `clarify-ai-qa` change whose case "Export of a month with two sales" is labelled `e2e`, and `e2e/export.spec.ts` with a test under `@case` of that case, and `e2e/login.spec.ts` without a reference to the change
- **WHEN** `e2e-run.mjs --change <change>` runs
- **THEN** Playwright gets `export.spec.ts` as its only file

#### Scenario: Title filter stays within the change's files
- **GIVEN** the folder of "Another change's E2E test is not run"
- **WHEN** `e2e-run.mjs --change <change> -- -g "two sales"` runs
- **THEN** Playwright gets `export.spec.ts` and `-g "two sales"`, and not `login.spec.ts`

#### Scenario: Options keep the selection
- **GIVEN** the same folder
- **WHEN** `e2e-run.mjs --change <change> -- --workers 4 --headed` runs
- **THEN** Playwright gets `export.spec.ts`, `--workers 4` and `--headed`

#### Scenario: Files named after the separator are run as given
- **GIVEN** the same folder
- **WHEN** `e2e-run.mjs --change <change> -- login.spec.ts` runs
- **THEN** Playwright gets `login.spec.ts` as its only file and no file is added

#### Scenario: The output names the selected files
- **GIVEN** the same folder
- **WHEN** `e2e-run.mjs --change <change>` runs
- **THEN** its first output line shows the Playwright command with `export.spec.ts`

#### Scenario: No E2E test of the change yet
- **GIVEN** a change whose listed scenarios no file of `e2e/` references
- **WHEN** `e2e-run.mjs --change <change>` runs
- **THEN** it exits with an error that names the folder `e2e/` and the reference to write above a test
- **AND** Playwright is not started and no run is recorded in `e2e-runs.json`
