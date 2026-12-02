# Spec Delta

## ADDED Requirements

### Requirement: The AI QA reviewer reports an unneeded e2e label
On changes stamped 0.9.0 or later, the AI QA reviewer SHALL report as a `major` finding every case labelled `e2e` that does not check the frontend together with the real backend (for example field validation, a boundary value, a calculation variant, sorting or a filter), and suggest the label `automated` without `e2e`.

#### Scenario: Validation case labelled e2e
- **GIVEN** a change stamped 0.9.0 with the case "Export period of exactly 366 days is rejected" labelled `automated, e2e`
- **WHEN** the AI QA reviewer reviews the test cases
- **THEN** its report holds a `major` finding that names the case and suggests the label `automated`, and the verdict is NOT-READY

#### Scenario: Label removed in the review loop
- **GIVEN** the `major` finding about the `e2e` label of "Export period of exactly 366 days is rejected"
- **WHEN** the AI fixes the findings before the next reviewer run
- **THEN** the case is labelled `automated` without `e2e`

#### Scenario: Main path labelled e2e
- **GIVEN** a change stamped 0.9.0 with the case "Export of a month with two sales" labelled `automated, e2e`
- **WHEN** the AI QA reviewer reviews the test cases
- **THEN** its report holds no finding about that case's `e2e` label

#### Scenario: Change stamped before 0.9.0
- **GIVEN** a change stamped 0.8.1 with the case "Export period of exactly 366 days is rejected" labelled `automated, e2e`
- **WHEN** the AI QA reviewer reviews the test cases
- **THEN** its report holds no finding about that case's `e2e` label
