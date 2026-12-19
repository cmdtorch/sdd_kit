# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: The stage runs after the implementation and gates the archive
**Reason**: Replaced by "The E2E stage runs after the implementation and gates the archive": the same rule without the removed test-case schemas `clarify-ai-qa` and `clarify-qa`.
**Migration**: None for `clarify` and `lean` changes; the rule holds for them as before.
