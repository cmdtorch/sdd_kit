# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: E2E coverage is checked only before the archive
The check that every `e2e` case or listed scenario has a valid E2E test SHALL apply only to a change that is not archived. No kit check, hook or `doctor` run SHALL report a missing or deleted E2E test of an archived change.

#### Scenario: Archived change after pruning
- **GIVEN** the archived change `2026-11-20-sale-export` whose `e2e` case "Export of an empty month" lost its E2E test in the pruning
- **WHEN** `doctor` and the archive gate of another change run
- **THEN** neither reports the missing E2E test of "Export of an empty month"

#### Scenario: Open change still checked
- **GIVEN** an open `clarify-ai-qa` change with the `e2e` case "Export of a month with two sales" and no E2E test referencing it
- **WHEN** the change is archived
- **THEN** the archive is blocked with a message that names "Export of a month with two sales"
