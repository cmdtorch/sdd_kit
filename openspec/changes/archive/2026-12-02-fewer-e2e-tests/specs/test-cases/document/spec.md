# Spec Delta

## MODIFIED Requirements

### Requirement: Test cases carry verification labels
Each test case SHALL carry one or more verification labels from `automated` (a test below the user interface), `e2e` (the full user path through the interface; on changes stamped 0.9.0 or later, only a check of the frontend together with the real backend) and `manual` (checked by hand only). The test case SHALL NOT name a unit or integration level; that choice belongs to the verification plan.

#### Scenario: Several labels on one case
- **GIVEN** a test case labelled `automated` and `e2e`
- **WHEN** the test-case check runs on the change
- **THEN** it reports no label error for that test case

#### Scenario: Missing label is reported
- **GIVEN** a test case with no verification label
- **WHEN** the test-case check runs on the change
- **THEN** it reports an error that names the test case and lists the allowed labels `automated`, `e2e`, `manual`

#### Scenario: Unknown label is reported
- **GIVEN** a test case labelled `unit`
- **WHEN** the test-case check runs on the change
- **THEN** it reports an error that names the test case and the unknown label `unit`

## ADDED Requirements

### Requirement: The e2e label is kept for the frontend with the real backend
On changes stamped 0.9.0 or later, a test case SHALL carry the `e2e` label only when it checks the frontend together with the real backend: the main path of the feature, access rights on a screen, or data updated across screens. Field validation, boundary values, calculation variants, sorting and filters SHALL be labelled `automated` without `e2e`.

#### Scenario: Main path labelled e2e
- **GIVEN** a `clarify-ai-qa` change stamped 0.9.0 with the case "Export of a month with two sales" that exports through the screen and checks the downloaded file
- **WHEN** the AI writes the test cases
- **THEN** the case is labelled `automated, e2e`

#### Scenario: Boundary value labelled automated only
- **GIVEN** the same change with the case "Export period of exactly 366 days is rejected"
- **WHEN** the AI writes the test cases
- **THEN** the case is labelled `automated` and not `e2e`

#### Scenario: Change stamped before 0.9.0
- **GIVEN** a `clarify-ai-qa` change stamped 0.8.1 with the case "Export period of exactly 366 days is rejected" labelled `automated, e2e`, whose steps show an error message on the export screen
- **WHEN** the test-case check runs on the change
- **THEN** it reports no error about that case's `e2e` label

### Requirement: More than three e2e cases in a capability are explained
On changes stamped 0.9.0 or later, when more than three cases of one capability are labelled `e2e`, the AI SHALL show the developer that capability's `e2e` cases with the reason each one needs E2E, before the test-cases stage is complete.

#### Scenario: Four e2e cases
- **GIVEN** a change stamped 0.9.0 with four cases of `inventory/sale-export` labelled `e2e` after the AI review loop
- **WHEN** the AI completes the test-cases stage
- **THEN** it shows the developer the four cases, each with the reason it needs E2E

#### Scenario: Three e2e cases
- **GIVEN** a change stamped 0.9.0 with three cases of `inventory/sale-export` labelled `e2e`
- **WHEN** the AI completes the test-cases stage
- **THEN** it shows no such list
