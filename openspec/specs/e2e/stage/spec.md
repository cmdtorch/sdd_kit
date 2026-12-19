# e2e/stage Specification

## Purpose
Defines the E2E stage of a change: when a change needs it, where it sits in each kit workflow, how it is recorded, when it is complete, and how it gates the archive.

## Requirements

### Requirement: Each change decides whether it needs E2E
On `clarify` the Main round SHALL ask whether the change needs E2E and against which backend the tests run; on `lean` the AI SHALL ask before the implementation. E2E applies only to a web application in a monorepo. The decision SHALL be recorded in the stage record `e2e.md` as `real backend`, `stubbed backend` or `skipped`; a change without `e2e.md` does not use E2E.

#### Scenario: Web change in a monorepo gets the E2E question
- **GIVEN** a `clarify` change of a web application in a monorepo
- **WHEN** the AI writes the Main round questions
- **THEN** the round has a question whether the change needs E2E and against which backend the tests run

#### Scenario: Lean change is asked before the implementation
- **GIVEN** a `lean` change of a web application whose planning artifacts are done
- **WHEN** the AI starts the implementation
- **THEN** it first asks the developer whether the change needs E2E and records the answer in `e2e.md`

#### Scenario: Unknown mode is reported
- **GIVEN** an `e2e.md` whose mode is "staging server"
- **WHEN** the E2E check `check-e2e` runs on the change
- **THEN** it reports an error that names "staging server" and lists the modes `real backend`, `stubbed backend` and `skipped`

### Requirement: The stage record names the E2E tests and the application
Unless E2E is skipped, `e2e.md` SHALL name the folder of the project that holds the change's E2E tests and how the application is started: by the AI with a start command, or by the developer at a recorded address. Only tests in that folder count as E2E tests.

#### Scenario: Missing test folder is reported
- **GIVEN** an `e2e.md` with the mode `real backend` and no test folder
- **WHEN** `check-e2e` runs on the change
- **THEN** it reports an error that says the E2E test folder is missing

#### Scenario: Developer start without an address is reported
- **GIVEN** an `e2e.md` that records that the developer starts the application and no address
- **WHEN** `check-e2e` runs on the change
- **THEN** it reports an error that says the application address is missing

### Requirement: Test results stay valid until the code they tested changes
Each recorded run SHALL keep its result per E2E test and the fingerprints of the project files outside `openspec/` (files git tracks or would track). A later change to a test folder file that a test recorded by any change's run lives or lived in makes only that file's results invalid; any other changed file makes every earlier result invalid, unless the developer's decision that no new run is needed is recorded for it. An accepted case stays accepted.

#### Scenario: Rerun of a test fixed in its own file completes the stage
- **GIVEN** a full run where only "Export of a month with two sales" failed, a fix of a selector in that test's file only, and a later run of only that test that passed
- **WHEN** the change is archived
- **THEN** the archive is not blocked by the E2E stage

#### Scenario: Shared E2E helper change needs every test again
- **GIVEN** a full green run, then a change to a shared sign-in helper in the E2E test folder, and a later run of only "Export of a month with two sales"
- **WHEN** the change is archived
- **THEN** the archive is blocked with a message that says the other E2E tests have no valid result

#### Scenario: Application fix needs every test again
- **GIVEN** a full run where only "Export of a month with two sales" failed, a fix in the application code, and a later run of only that test that passed
- **WHEN** the change is archived
- **THEN** the archive is blocked with a message that says the other E2E tests have no result after the latest application change

#### Scenario: Another change's test file deleted by pruning
- **GIVEN** a full green run of an open change that also ran the tests of `e2e/export-errors.spec.ts`, a file of an archived change, and the later pruning that deletes that file
- **WHEN** the open change is archived
- **THEN** the archive is not blocked by the E2E stage

#### Scenario: Pruned file the open change never ran
- **GIVEN** an open change whose runs ran only its own file `e2e/refunds.spec.ts`, and the later pruning of an archived change that deletes `e2e/export-errors.spec.ts`, a file its runs recorded
- **WHEN** the open change is archived
- **THEN** the archive is not blocked by the E2E stage

### Requirement: Skipped E2E is marked and listed for QA
When a change does not need E2E, the developer skips it on purpose, or Playwright is not allowed, no E2E test SHALL be written, `e2e.md` SHALL hold the mode `skipped` and MAY hold a note, the AI SHALL show the developer that E2E was skipped, and every scenario listed for E2E in `e2e.md` SHALL be listed as a manual check for QA at the end of the implementation, or at the end of the stage when E2E is skipped during it. The archive SHALL NOT be blocked by the stage.

#### Scenario: Skipped E2E does not block the archive
- **GIVEN** a `clarify` change whose `e2e.md` has the mode `skipped` and no note
- **WHEN** the change is archived
- **THEN** the archive is not blocked by the E2E stage

#### Scenario: Developer skips E2E on purpose
- **GIVEN** a change that needs E2E with the mode `real backend`
- **WHEN** the developer tells the AI to skip E2E for this change
- **THEN** the AI sets the mode to `skipped`, writes no E2E test, and tells the developer that E2E was skipped

#### Scenario: Skip before the stage lists the listed scenarios for QA
- **GIVEN** a `clarify` change whose `e2e.md` lists the scenario "Successful export" for E2E and holds the mode `skipped` before the stage starts
- **WHEN** the AI finishes the implementation
- **THEN** it lists "Successful export" as a manual check for QA and says that E2E was skipped

#### Scenario: Skipped E2E lists the e2e cases for QA
- **GIVEN** a `clarify` change whose `e2e.md` lists the scenario "Successful export" for E2E, and E2E skipped during the stage
- **WHEN** the AI finishes the stage
- **THEN** it lists "Successful export" as a manual check for QA and says that E2E was skipped

### Requirement: Project changes after the stage are caught
When project files change after the stage is complete, the archive SHALL be blocked until a new run is recorded or the developer's decision that no new run is needed is recorded. The AI SHALL run E2E again by itself when the change touches business logic, and otherwise ask the developer.

#### Scenario: Code changed after the stage blocks the archive
- **GIVEN** a change whose E2E stage is complete, and a project file changed after the latest run
- **WHEN** the change is archived
- **THEN** the archive is blocked with a message that says project files changed after the latest E2E run

#### Scenario: Developer decides no new run is needed
- **GIVEN** a project file changed after the latest run, and `e2e.md` records the developer's decision that no new run is needed for that change
- **WHEN** the change is archived
- **THEN** the archive is not blocked by the E2E stage

#### Scenario: Business logic change is run again
- **GIVEN** a completed E2E stage and a later fix that changes how an export total is calculated
- **WHEN** the AI finishes the fix
- **THEN** it runs the E2E tests again without asking and records the new run

#### Scenario: Minor change asks the developer
- **GIVEN** a completed E2E stage and a later fix of a typo in a code comment
- **WHEN** the AI finishes the fix
- **THEN** it asks the developer whether to run E2E again and records the answer

### Requirement: Recorded runs name test files by their project path
Every test that `e2e-run.mjs` records SHALL name its file by its path relative to the project root, with forward slashes. This SHALL hold also when the project root and the file path Playwright reports reach the same folder through different paths, for example when one of them goes through a symlink.

#### Scenario: Project path through a symlink
- **GIVEN** a project opened through a symlinked folder and a Playwright report that names the test file `e2e/two-sales.spec.ts` by its real path
- **WHEN** the run is recorded
- **THEN** the recorded test names the file `e2e/two-sales.spec.ts`

#### Scenario: File outside the project keeps its relative path
- **GIVEN** a Playwright report that names a test file outside the project folder
- **WHEN** the run is recorded
- **THEN** the recorded file path starts with `../`

### Requirement: Recorded runs carry their durations
Every run that `e2e-run.mjs` records in `e2e-runs.json` SHALL carry `durationMs`, the wall-clock milliseconds of the Playwright process, and `playwrightMs`, the run time the Playwright JSON report states, rounded to whole milliseconds, when the report states one. Every recorded test SHALL carry `durationMs`, the sum of the durations of its results in the report. A failing run SHALL carry them too.

#### Scenario: Run and tests carry their durations
- **GIVEN** a Playwright JSON report with a run time of 5000 ms and the test "export › two sales" with one result of 1200 ms
- **WHEN** `e2e-run.mjs --change <change>` records the run
- **THEN** the recorded run has `playwrightMs` 5000 and a whole-number `durationMs` of zero or more, and the recorded test "export › two sales" has `durationMs` 1200

#### Scenario: Test durations of several results are added
- **GIVEN** a Playwright JSON report in which the test "export › two sales" has two results, of 700 ms and 300 ms
- **WHEN** the run is recorded
- **THEN** the recorded test "export › two sales" has `durationMs` 1000

#### Scenario: Report without a run time
- **GIVEN** a Playwright JSON report with no `stats` section
- **WHEN** the run is recorded
- **THEN** the recorded run has a `durationMs` and no `playwrightMs`

#### Scenario: Skipped test without results
- **GIVEN** a Playwright JSON report in which the skipped test "export › later" has no results
- **WHEN** the run is recorded
- **THEN** the recorded test "export › later" has `durationMs` 0

### Requirement: Durations add no console output
Recording the durations SHALL NOT change what `e2e-run.mjs` prints: its console output SHALL be the same as without the durations, with no time in it.

#### Scenario: Console output has no durations
- **GIVEN** a Playwright JSON report with a run time of 5000 ms and two passing tests
- **WHEN** `e2e-run.mjs --change <change>` records the run
- **THEN** its output is exactly three lines: the Playwright command, the summary of 2 passed tests and the line naming `e2e-runs.json`, and none of them states a duration

### Requirement: Runs without durations stay valid
`check-e2e` and the archive gate SHALL judge a run the same with or without the duration fields, so runs recorded before the durations existed stay valid.

#### Scenario: Old run without durations passes
- **GIVEN** a change whose latest E2E run passed, was recorded with `retries: 0` and has no `durationMs` on the run or its tests
- **WHEN** `check-e2e` runs on the change in archive mode
- **THEN** it reports no error about that run

### Requirement: E2E coverage is checked only before the archive
The check that every scenario listed for E2E has a valid E2E test SHALL apply only to a change that is not archived. No kit check, hook or `doctor` run SHALL report a missing or deleted E2E test of an archived change.

#### Scenario: Archived change after pruning
- **GIVEN** the archived change `2026-11-20-sale-export` whose listed scenario "Export of an empty month" lost its E2E test in the pruning
- **WHEN** `doctor` and the archive gate of another change run
- **THEN** neither reports the missing E2E test of "Export of an empty month"

#### Scenario: Open change still checked
- **GIVEN** an open `clarify` change whose `e2e.md` lists the scenario "Successful export" and no E2E test referencing it
- **WHEN** the change is archived
- **THEN** the archive is blocked with a message that names "Successful export"

### Requirement: A case of the E2E stage is a listed scenario
In the E2E stage, its record and its checks, a case SHALL be a spec scenario listed for E2E under `## Scenarios` of `e2e.md`, named `<capability-path> :: <Scenario name>`. An accepted case SHALL be such a listed scenario that `## Accepted cases` of `e2e.md` names with a reason. No other kind of case exists.

#### Scenario: Accepted case names a listed scenario
- **GIVEN** a `clarify` change whose `e2e.md` lists `inventory/sale-export :: Successful export` under `## Scenarios` and names it under `## Accepted cases` with the reason "export service sandbox is down"
- **WHEN** `check-e2e` runs on the change
- **THEN** it reports no error for "Successful export"

### Requirement: The E2E stage runs after the implementation and gates the archive
When a change needs E2E, the stage SHALL run after every implementation task is done and before the archive. It is complete, without a separate confirmation, when every required E2E test has a valid passed or accepted result and no screenshot has an open difference. The archive gate SHALL run `check-e2e`; while it reports an error the archive SHALL be blocked with a message that names what is missing.

#### Scenario: Archive is blocked before the first E2E run
- **GIVEN** a change that needs E2E, all tasks done and no recorded E2E run
- **WHEN** the change is archived
- **THEN** the archive is blocked with a message that says the E2E stage has not run

#### Scenario: Failing listed scenario blocks the archive
- **GIVEN** a change whose latest result for the E2E test of the listed scenario "Successful export" is failed, and "Successful export" is not accepted
- **WHEN** the change is archived
- **THEN** the archive is blocked with a message that names "Successful export"

#### Scenario: Green run with an accepted scenario allows the archive
- **GIVEN** a change whose latest results pass the E2E tests of every listed scenario except one, which the developer accepted with a reason under `## Accepted cases` of `e2e.md`
- **WHEN** the change is archived
- **THEN** the archive is not blocked by the E2E stage

#### Scenario: Clarify change without E2E archives as before
- **GIVEN** a `clarify` change with no `e2e.md`
- **WHEN** the change is archived
- **THEN** the archive is not blocked by the E2E stage

#### Scenario: Lean change without E2E archives as before
- **GIVEN** a `lean` change with no `e2e.md`
- **WHEN** the change is archived
- **THEN** the archive is not blocked by the E2E stage
