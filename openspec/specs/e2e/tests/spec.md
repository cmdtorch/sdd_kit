# e2e/tests Specification

## Purpose
Defines the E2E tests of a change: which listed scenarios get one, how Playwright and the application are set up, where the test data comes from, how each test stays tied to its scenario, and how failing tests are fixed or accepted.

## Requirements

### Requirement: Playwright is installed with permission
E2E tests SHALL be written with Playwright and run in Chromium only. When the project has no Playwright, the AI SHALL ask the developer's permission before installing and configuring it. Without permission the AI SHALL record E2E as skipped with that reason.

#### Scenario: Playwright is installed after permission
- **GIVEN** a web project without Playwright and a change that needs E2E
- **WHEN** the E2E stage starts
- **THEN** the AI asks for permission before installing Playwright and installs it only after the developer allows it

#### Scenario: Permission refused skips E2E
- **GIVEN** a web project without Playwright
- **WHEN** the developer refuses to install it
- **THEN** the AI writes no E2E test and records in `e2e.md` that E2E was skipped because Playwright was not allowed

### Requirement: The application is started as the developer chooses
At the start of the E2E stage of each change the AI SHALL ask once whether the developer starts the application, giving its address, or the AI starts it through Playwright with the project's start command, record the answer in `e2e.md`, and not ask again in that stage. When the project has no start command, the AI SHALL offer to write one into the project and SHALL write it only after the developer agrees.

#### Scenario: The start question is asked once
- **GIVEN** a change in the E2E stage whose first run failed
- **WHEN** the AI runs the tests again after a fix
- **THEN** it does not ask again who starts the application

#### Scenario: Missing start command is offered
- **GIVEN** a project with no command that starts the application, and the developer chose that the AI starts it
- **WHEN** the E2E stage starts
- **THEN** the AI offers to write a start command into the project and writes it only after the developer agrees

#### Scenario: Refused start command falls back to the developer
- **GIVEN** a project with no start command
- **WHEN** the developer refuses the offered start command
- **THEN** the AI asks the developer to start the application and give its address, and records the address in `e2e.md`

### Requirement: Tests prepare their own data
With a real backend, the application SHALL run on a separate empty test database, and each test SHALL create the users and data it needs with the project's own means (fixtures, a script or a service API); through the interface a test SHALL perform only the steps of its case. With a stubbed backend, the data SHALL be set in the stubs. Credentials SHALL NOT be committed to git.

#### Scenario: Test creates its user before the case steps
- **GIVEN** a change with a real backend and the case "Accountant exports March" that starts with a signed-in accountant
- **WHEN** the AI writes its E2E test
- **THEN** the test creates the accountant with the project's means before the steps and signs in, and the interface steps are only those of the case

#### Scenario: Credentials stay out of git
- **GIVEN** an E2E test that signs in with a password
- **WHEN** the AI writes the test
- **THEN** the password is created by the test or read from an environment variable, and no committed file holds it

#### Scenario: Project without a way to create data
- **GIVEN** a change with a real backend and a project with no fixtures, script or service API to create users
- **WHEN** the AI writes the first E2E test
- **THEN** it asks the developer how test data may be created before writing it

### Requirement: A test follows its case
An E2E test SHALL perform the Given, When and Then steps of its case. While fixing a test, the AI MAY change only how a step is performed (selectors, waits); when a case itself seems wrong, the AI SHALL ask the developer instead of changing what the test checks.

#### Scenario: Wrong case is asked about
- **GIVEN** a failing E2E test whose case expects a total of 150.00 while the spec says 145.00
- **WHEN** the AI fixes the failure
- **THEN** it asks the developer which value is right and does not change the expected total by itself

### Requirement: Failing tests are fixed in at most three attempts
Tests SHALL run without automatic retries, and each recorded run keeps the retries setting it was made with; a test that fails once is failing. The AI SHALL fix a failing test, in the code or in how the test performs its steps, at most three attempts per test, and then show it to the developer. The developer MAY accept a case with a reason recorded in the stage record; every other case SHALL pass.

#### Scenario: Automatic retries are reported
- **GIVEN** a recorded E2E run made with Playwright set to `retries: 2`
- **WHEN** `check-e2e` runs on the change
- **THEN** it reports an error that says retries must be 0

#### Scenario: Third failed attempt goes to the developer
- **GIVEN** an E2E test that still fails after the AI's third fix attempt
- **WHEN** the attempt ends
- **THEN** the AI stops fixing it and shows the developer the failure with what it tried

#### Scenario: Accepted case without a reason is reported
- **GIVEN** a stage record that accepts the case "Export of a month with two sales" with no reason
- **WHEN** `check-e2e` runs on the change
- **THEN** it reports an error that names the case and says the reason is missing

### Requirement: Accepted cases stay as skipped tests for QA
The test of an accepted case SHALL stay in the project, marked as skipped, with the reason in a comment. At the end of the stage the AI SHALL list every accepted case as a manual check for QA.

#### Scenario: Accepted case is listed for QA
- **GIVEN** the case "Export of a month with two sales" accepted with the reason "export service sandbox is down"
- **WHEN** the AI finishes the E2E stage
- **THEN** it lists the case as a manual check for QA with that reason, and its test is marked as skipped with the reason in a comment

### Requirement: E2E runs use a limited number of workers
`e2e-run.mjs` SHALL run Playwright with two workers. The environment variable `E2E_WORKERS` SHALL replace that number, and a `--workers` or `-j` argument after `--` SHALL take precedence over both. An `E2E_WORKERS` value that is not a positive whole number or a percentage SHALL end the script with an error before Playwright starts.

#### Scenario: Two workers by default
- **GIVEN** a change in the E2E stage and no `E2E_WORKERS` variable
- **WHEN** `e2e-run.mjs --change <change>` runs
- **THEN** Playwright is started with the argument `--workers=2`

#### Scenario: Worker number from the environment
- **GIVEN** `E2E_WORKERS=4`
- **WHEN** `e2e-run.mjs --change <change>` runs
- **THEN** Playwright is started with `--workers=4` and without `--workers=2`

#### Scenario: Worker argument of the developer wins
- **GIVEN** `E2E_WORKERS=4`
- **WHEN** `e2e-run.mjs --change <change> -- --workers=1` runs
- **THEN** Playwright is started with `--workers=1` and with no other `--workers` argument

#### Scenario: Short worker argument wins
- **GIVEN** no `E2E_WORKERS` variable
- **WHEN** `e2e-run.mjs --change <change> -- -j 1` runs
- **THEN** Playwright is started with `-j 1` and with no `--workers` argument

#### Scenario: Invalid worker number is refused
- **GIVEN** `E2E_WORKERS=many`
- **WHEN** `e2e-run.mjs --change <change>` runs
- **THEN** it exits with a non-zero code and an error that names `E2E_WORKERS` and the value `many`, Playwright is not started and no run is recorded

### Requirement: A running application is reused
The Playwright configuration the AI writes SHALL reuse an application that already answers at the start address instead of starting a second one, and the AI SHALL NOT run the E2E tests at the same time as another test suite.

#### Scenario: Protocol config reuses the running application
- **GIVEN** the installed kit
- **WHEN** the Playwright configuration example of `openspec/protocols/e2e.md` is read
- **THEN** its `webServer` entry has `reuseExistingServer: true`

#### Scenario: Protocol forbids E2E beside another suite
- **GIVEN** the installed kit
- **WHEN** the section "Running the tests" of `openspec/protocols/e2e.md` is read
- **THEN** it says that the E2E tests never run at the same time as another test suite

### Requirement: Only the failing tests run while they are fixed
After the first E2E run of a change, the AI SHALL rerun only the failing tests while they are fixed, and SHALL make one run of the change's E2E test files after they pass.

#### Scenario: Protocol limits reruns to the failing tests
- **GIVEN** the installed kit
- **WHEN** the section "Failing tests" of `openspec/protocols/e2e.md` is read
- **THEN** it says that while tests are fixed only the failing tests are run again, by file or by title, and that one run of the change's E2E test files follows when they pass

### Requirement: Only scenarios that join the frontend and the real backend are listed for E2E
On `clarify` and `lean` changes stamped 0.9.0 or later, the AI SHALL list a scenario for E2E only when it checks the frontend together with the real backend: the main path of the feature, access rights on a screen, or data updated across screens. Field validation, boundary values, calculation variants, sorting and filters SHALL NOT be listed. On earlier changes every scenario that goes through the interface is listed.

#### Scenario: Main path listed
- **GIVEN** a `clarify` change stamped 0.9.0 that needs E2E, with the scenario "Successful export" that exports the paid sales of a month through the screen
- **WHEN** the AI lists the scenarios for E2E
- **THEN** "Successful export" is listed

#### Scenario: Field validation not listed
- **GIVEN** the same change with the scenario "Export period longer than a year is rejected"
- **WHEN** the AI lists the scenarios for E2E
- **THEN** "Export period longer than a year is rejected" is not listed

#### Scenario: Change stamped before 0.9.0
- **GIVEN** a `clarify` change stamped 0.8.1 that needs E2E, with the scenario "Export period longer than a year is rejected" that shows an error message on the export screen
- **WHEN** the AI lists the scenarios for E2E
- **THEN** "Export period longer than a year is rejected" is listed

#### Scenario: Access rights on a screen listed
- **GIVEN** a `clarify` change stamped 0.9.0 that needs E2E, with the scenario "Storekeeper does not see the export button"
- **WHEN** the AI lists the scenarios for E2E
- **THEN** "Storekeeper does not see the export button" is listed

#### Scenario: Data across screens listed
- **GIVEN** the same change with the scenario "Exported month is marked on the sales list"
- **WHEN** the AI lists the scenarios for E2E
- **THEN** "Exported month is marked on the sales list" is listed

### Requirement: More than three E2E items in a capability are explained
On `clarify` and `lean` changes stamped 0.9.0 or later, when more than three scenarios of one capability are listed for E2E, the AI SHALL show the developer that capability's list with the reason each scenario needs E2E, before it writes the E2E tests.

#### Scenario: Four listed scenarios
- **GIVEN** a change stamped 0.9.0 with four scenarios of `inventory/sale-export` listed for E2E
- **WHEN** the AI shows the list before writing the tests
- **THEN** each of the four scenarios is shown with the reason it needs E2E

#### Scenario: Three listed scenarios
- **GIVEN** a change stamped 0.9.0 with three scenarios of `inventory/sale-export` listed for E2E
- **WHEN** the AI shows the list before writing the tests
- **THEN** it shows the list without a reason per scenario

### Requirement: E2E tests are deleted only by pruning
Until its change is archived, the AI SHALL NOT delete, skip or weaken an E2E test that is not accepted. After the archive, the AI SHALL delete an E2E test only in the pruning of that change, with the developer's consent.

#### Scenario: Test of an open change
- **GIVEN** an open change whose E2E test "rejects a second export of the same month" fails
- **WHEN** the AI fixes the failure
- **THEN** the test stays in the project, not skipped, with what it checks unchanged

#### Scenario: Test of an archived change deleted in pruning
- **GIVEN** an archived change whose pruning list puts "rejects a second export of the same month" under delete, covered by a backend test
- **WHEN** the developer agrees to the list
- **THEN** the AI deletes the test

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
