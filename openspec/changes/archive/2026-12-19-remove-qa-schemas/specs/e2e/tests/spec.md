# Spec Delta

## ADDED Requirements

### Requirement: Case references are no longer read
The kit SHALL NOT read `@case` references. `e2e-run.mjs` SHALL NOT select a file for them, no check SHALL count them as coverage of a scenario, and no check, hook or `doctor` run SHALL report or warn about them. Tests that carry them and archived changes that hold a test-cases file SHALL stay as they are: the kit SHALL NOT change, move or delete them.

#### Scenario: File with only a case reference is not selected
- **GIVEN** a `clarify` change whose `e2e.md` lists the scenario "Successful export", `e2e/export.spec.ts` with a test under `@scenario` of that scenario, and `e2e/old-export.spec.ts` whose only test carries `@case inventory/sale-export :: Export of an empty month`
- **WHEN** `e2e-run.mjs --change <change>` runs
- **THEN** Playwright gets the exact pattern of `export.spec.ts` (`/(?:^|\/)e2e\/export\.spec\.ts$/`) as its only file argument
- **AND** `old-export.spec.ts` is not run

#### Scenario: Case reference raises no warning
- **GIVEN** a test that carries `@case inventory/sale-export :: Export of an emty period`, a reference that names a test case of no active and no archived change
- **WHEN** `doctor` and the archive gate of another change run
- **THEN** neither reports that reference, and the test file is unchanged

#### Scenario: Case reference does not cover a listed scenario
- **GIVEN** a `clarify` change whose `e2e.md` lists the scenario "Successful export", and the only E2E test for it carries `@case inventory/sale-export :: Successful export` and no `@scenario` reference
- **WHEN** `check-e2e` runs on the change
- **THEN** it reports an error that names "Successful export" as having no E2E test

### Requirement: Every listed scenario gets an E2E test
On `clarify` and `lean`, the AI SHALL list the spec scenarios that need E2E in the stage record and show the list to the developer, and each listed scenario SHALL have an E2E test, a test in the E2E test folder named in `e2e.md`, that references it by `@scenario <capability-path> :: <Scenario name>`.

#### Scenario: Listed scenario without a test blocks the archive
- **GIVEN** a `clarify` change whose stage record lists the scenario "Successful export" for E2E and no E2E test references it
- **WHEN** the change is archived
- **THEN** the archive is blocked with a message that names "Successful export"

#### Scenario: Listed scenario that does not exist is reported
- **GIVEN** a stage record that lists the scenario "Export starts" while no delta spec has a scenario with that name
- **WHEN** `check-e2e` runs on the change
- **THEN** it reports an error that names "Export starts"

#### Scenario: Unit test does not count as E2E coverage
- **GIVEN** a stage record that lists the scenario "Successful export" for E2E, referenced only by a unit test outside the E2E test folder
- **WHEN** `check-e2e` runs on the change
- **THEN** it reports an error that names "Successful export" as having no E2E test

#### Scenario: Scenario that is not listed needs no E2E test
- **GIVEN** a scenario of the change's delta specs that the stage record does not list for E2E and that no E2E test references
- **WHEN** `check-e2e` runs on the change
- **THEN** it reports no E2E coverage error for that scenario

### Requirement: E2E runs select only the change's own test files
Every E2E run of the stage SHALL run only the change's E2E test files. Without file arguments `e2e-run.mjs` SHALL select them itself: the files of the E2E test folder holding an `@scenario` reference to a scenario the change lists for E2E. It SHALL NOT run the whole E2E test folder, so the tests of other changes do not run. Each selected file SHALL be passed as an exact pattern of its project path that matches that file alone.

#### Scenario: Another change's E2E test is not run
- **GIVEN** an E2E test folder `e2e/` with `export.spec.ts`, whose tests reference the change's scenarios, and `login.spec.ts`, whose tests reference only an archived change
- **WHEN** the AI runs `node openspec/tooling/bin/e2e-run.mjs --change <change>`
- **THEN** Playwright gets the exact pattern of `export.spec.ts` (`/(?:^|\/)e2e\/export\.spec\.ts$/`) as its only file argument
- **AND** `login.spec.ts` is not run

#### Scenario: Protocol forbids a run of the whole folder
- **GIVEN** the installed kit
- **WHEN** the section "Running the tests" of `openspec/protocols/e2e.md` is read
- **THEN** it says that `e2e-run.mjs` runs only the change's E2E test files, which it selects itself, and never the whole E2E test folder

#### Scenario: Title filter stays within the change's files
- **GIVEN** the folder of "Another change's E2E test is not run"
- **WHEN** `e2e-run.mjs --change <change> -- -g "two sales"` runs
- **THEN** Playwright gets the exact pattern of `export.spec.ts` (`/(?:^|\/)e2e\/export\.spec\.ts$/`) and `-g "two sales"`, and not `login.spec.ts`

#### Scenario: Options keep the selection
- **GIVEN** the same folder
- **WHEN** `e2e-run.mjs --change <change> -- --workers 4 --headed` runs
- **THEN** Playwright gets the exact pattern of `export.spec.ts` (`/(?:^|\/)e2e\/export\.spec\.ts$/`), `--workers 4` and `--headed`

#### Scenario: Files named after the separator are run as given
- **GIVEN** the same folder
- **WHEN** `e2e-run.mjs --change <change> -- login.spec.ts` runs
- **THEN** Playwright gets `login.spec.ts` as its only file and no file is added

#### Scenario: The output names the selected files
- **GIVEN** the same folder
- **WHEN** `e2e-run.mjs --change <change>` runs
- **THEN** its first output line shows the Playwright command with the exact pattern of `export.spec.ts` (`/(?:^|\/)e2e\/export\.spec\.ts$/`)

#### Scenario: No E2E test of the change yet
- **GIVEN** a change whose listed scenarios no file of `e2e/` references
- **WHEN** `e2e-run.mjs --change <change>` runs
- **THEN** it exits with an error that names the folder `e2e/` and the reference to write above a test
- **AND** Playwright is not started and no run is recorded in `e2e-runs.json`

#### Scenario: A file with a similar name is not run
- **GIVEN** the folder of "Another change's E2E test is not run" plus `bulk-export.spec.ts` and `export-spec-ts.js`, whose tests reference only an archived change
- **WHEN** `e2e-run.mjs --change <change>` runs
- **THEN** the pattern Playwright gets, read as Playwright reads a `/…/` argument, matches the path of `e2e/export.spec.ts`
- **AND** it matches neither `e2e/bulk-export.spec.ts` nor `e2e/export-spec-ts.js`

#### Scenario: A file in a subfolder keeps its folder
- **GIVEN** a test of the change in `e2e/orders/export.spec.ts` and a test of an archived change in `e2e/export.spec.ts`
- **WHEN** `e2e-run.mjs --change <change>` runs
- **THEN** Playwright gets the pattern `/(?:^|\/)e2e\/orders\/export\.spec\.ts$/`, which does not match `e2e/export.spec.ts`

#### Scenario: A file of the same name in a subfolder is not run
- **GIVEN** a test of the change in `e2e/export.spec.ts` and a test of an archived change in `e2e/orders/export.spec.ts`
- **WHEN** `e2e-run.mjs --change <change>` runs
- **THEN** Playwright gets the pattern `/(?:^|\/)e2e\/export\.spec\.ts$/`, which does not match `e2e/orders/export.spec.ts`

## REMOVED Requirements

### Requirement: Every e2e case gets an E2E test
**Reason**: Replaced by "Every listed scenario gets an E2E test": the same rule without the removed test-case schemas `clarify-ai-qa` and `clarify-qa`.
**Migration**: None for `clarify` and `lean` changes; the rule holds for them as before.

### Requirement: The E2E stage runs only the change's E2E tests
**Reason**: Replaced by "E2E runs select only the change's own test files": the same rule without the removed test-case schemas `clarify-ai-qa` and `clarify-qa`.
**Migration**: None for `clarify` and `lean` changes; the rule holds for them as before.
