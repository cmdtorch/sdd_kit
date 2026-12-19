# Spec Delta

## REMOVED Requirements

### Requirement: UI test cases carry the e2e label
**Reason**: The test-case schemas `clarify-ai-qa` and `clarify-qa` are removed, so no test case carries an `e2e` label and the AI QA reviewer no longer exists.
**Migration**: Use the `clarify` schema; a scenario that covers an `in scope` or `mock` element is listed for E2E in `e2e.md` when it needs an E2E test.
