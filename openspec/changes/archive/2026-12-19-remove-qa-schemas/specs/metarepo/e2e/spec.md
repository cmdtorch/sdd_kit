# Spec Delta

## MODIFIED Requirements

### Requirement: The E2E question for changes that touch the web interface
In a meta-repository the clones together count as one web application for the E2E stage. The meta-repository protocol `openspec/protocols/metarepo.md` SHALL tell the agent to ask the E2E question (Main round on `clarify`, before the first task on `lean`) only when the change touches the web interface, and otherwise to record the stage as skipped with the reason that the change does not touch the web interface.

#### Scenario: Protocol asks only for interface changes
- **GIVEN** the installed kit
- **WHEN** `openspec/protocols/metarepo.md` is read
- **THEN** it says that the E2E question is asked only for a change that touches the web interface, in the Main round on `clarify` and before the first task on `lean`

#### Scenario: Skipped stage without interface passes
- **GIVEN** a meta-repository `clarify` change whose stage record says `Mode: skipped` with the note that the change does not touch the web interface, and no scenario listed for E2E
- **WHEN** `check-e2e --mode archive` runs on the change
- **THEN** it reports no error

### Requirement: E2E tests live in the root and prove the whole application
In a meta-repository the E2E test folder named in the stage record SHALL be a folder of the root. An E2E test of the stage SHALL prove the `e2e` rows and the listed scenarios whatever repository the plan names, and SHALL NOT close a `unit` or `integration` row. Playwright tests outside that folder, such as tests in the frontend clone, SHALL NOT count as E2E tests of the stage; they count only as marked tests of their clone.

#### Scenario: Root E2E test proves a frontend scenario
- **GIVEN** the stage record names the test folder `e2e/` of the root, and a test there references "Empty phone shows a hint" with a passed recorded run
- **WHEN** `check-e2e --mode archive` runs on the change
- **THEN** it reports no error for "Empty phone shows a hint"

#### Scenario: Root E2E test does not close a backend integration row
- **GIVEN** a plan row for "Order is created" with level `integration` and repository `backend`, and its marker only in an E2E test of the root's `e2e/` folder
- **WHEN** `check-traceability --markers` runs on the change
- **THEN** it reports that "Order is created" has no test in `backend`

#### Scenario: Clone Playwright test does not count
- **GIVEN** the only Playwright test that references "Empty phone shows a hint" is in `repos/frontend/tests/`
- **WHEN** `check-e2e --mode archive` runs on the change
- **THEN** it reports that "Empty phone shows a hint" has no E2E test

#### Scenario: Test folder inside a clone is reported
- **GIVEN** a meta-repository stage record that names the test folder `repos/frontend/e2e/`
- **WHEN** `check-e2e` runs on the change
- **THEN** it reports an error that the E2E test folder must be a folder of the root
