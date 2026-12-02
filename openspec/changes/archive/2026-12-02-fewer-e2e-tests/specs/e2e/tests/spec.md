# Spec Delta

## MODIFIED Requirements

### Requirement: Every e2e case gets an E2E test
On `clarify-ai-qa` and `clarify-qa`, every test case labelled `e2e` SHALL have an E2E test, a test in the E2E test folder named in `e2e.md`, that references it by `@case <capability-path> :: <case name>`. On `clarify` and `lean`, the AI SHALL list the spec scenarios that need E2E in the stage record and show the list to the developer, and each listed scenario SHALL have an E2E test that references it by `@scenario`.

#### Scenario: E2E case without a test blocks the archive
- **GIVEN** a `clarify-ai-qa` change that needs E2E and the case "Export of a month with two sales" labelled `automated, e2e` that no E2E test references
- **WHEN** the change is archived
- **THEN** the archive is blocked with a message that names "Export of a month with two sales"

#### Scenario: Listed scenario without a test blocks the archive
- **GIVEN** a `clarify` change whose stage record lists the scenario "Successful export" for E2E and no E2E test references it
- **WHEN** the change is archived
- **THEN** the archive is blocked with a message that names "Successful export"

#### Scenario: Listed scenario that does not exist is reported
- **GIVEN** a stage record that lists the scenario "Export starts" while no delta spec has a scenario with that name
- **WHEN** `check-e2e` runs on the change
- **THEN** it reports an error that names "Export starts"

#### Scenario: Unit test does not count as E2E coverage
- **GIVEN** the case "Export of a month with two sales" labelled `automated, e2e`, referenced only by a unit test outside the E2E test folder
- **WHEN** `check-e2e` runs on the change
- **THEN** it reports an error that names "Export of a month with two sales" as having no E2E test

#### Scenario: Case that is not e2e needs no E2E test
- **GIVEN** a case labelled only `automated` that no E2E test references
- **WHEN** `check-e2e` runs on the change
- **THEN** it reports no E2E coverage error for that case

## ADDED Requirements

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
