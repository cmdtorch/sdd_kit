# Spec Delta

## MODIFIED Requirements

### Requirement: UI test cases carry the e2e label
On the `clarify-ai-qa` and `clarify-qa` schemas, a scenario that covers an `in scope` or `mock` element SHALL have test cases labelled `e2e`: every one of its cases on a change stamped before 0.9.0, at least one on a change stamped 0.9.0 or later, where its other cases follow the `e2e` label rule. On 0.9.0 or later the AI QA reviewer SHALL NOT report the `e2e` label of the only `e2e` case of such a scenario.

#### Scenario: UI case without e2e is reported
- **GIVEN** a change stamped 0.8.1, a scenario that covers the element "export-button" and a test case under it labelled only `automated`
- **WHEN** the test-case check runs on the change
- **THEN** it reports an error that names the test case and says the `e2e` label is required

#### Scenario: UI case with automated and e2e passes
- **GIVEN** a scenario that covers the element "export-button" and a test case under it labelled `automated, e2e`
- **WHEN** the test-case check runs on the change
- **THEN** it reports no label error for that test case

#### Scenario: One e2e case per UI scenario is enough
- **GIVEN** a change stamped 0.9.0 and a scenario that covers the element "export-button" with the case "Export of a month with two sales" labelled `automated, e2e` and the case "Export period of exactly 366 days is rejected" labelled `automated`
- **WHEN** the test-case check runs on the change
- **THEN** it reports no label error for either case

#### Scenario: UI scenario without any e2e case is reported
- **GIVEN** a change stamped 0.9.0 and a scenario that covers the element "export-button" whose two cases are both labelled only `automated`
- **WHEN** the test-case check runs on the change
- **THEN** it reports an error that names the scenario and the element and says at least one of its cases needs the `e2e` label

#### Scenario: Only e2e case of a UI scenario is not reported
- **GIVEN** a change stamped 0.9.0 and a scenario that covers the element "empty-month-error" whose only case "Export of an empty month is rejected" is labelled `automated, e2e`
- **WHEN** the AI QA reviewer reviews the test cases
- **THEN** its report holds no finding about that case's `e2e` label
