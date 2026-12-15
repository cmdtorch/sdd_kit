## MODIFIED Requirements

### Requirement: Implementation runs without the developer after planning
On every kit schema (`clarify`, `lean`, `clarify-ai-qa`, `clarify-qa`), once the planning artifacts are complete the agent SHALL carry out the implementation, the tests, the test review, the run of the change's own tests and the E2E stage without asking the developer anything, except at the stops listed in "Stops that remain".

#### Scenario: Planning complete, nothing blocks
- **WHEN** the developer starts apply on a change whose planning artifacts are complete and no stop occurs
- **THEN** the agent finishes every task, the test review, the run of the change's own tests and the E2E stage without a question to the developer

#### Scenario: No task for the developer in the task list
- **WHEN** the agent writes `tasks.md`
- **THEN** no task asks a human to check something by hand
