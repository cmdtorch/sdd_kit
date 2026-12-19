# Spec Delta

## ADDED Requirements

### Requirement: Early start check right after the Main round on clarify
On a `clarify` change stamped with kit version 0.7.0 or later, the agent SHALL run the start check as soon as the Main round is closed, before the proposal is written, whenever the project's instructions name the start command and the address of the application, even when the change may not need it. The result is recorded in the change's `start-check.json`. When either is missing, the agent SHALL skip the early check without a question. Other schemas have no early check.

#### Scenario: Application starts during planning
- **GIVEN** a change stamped 0.7.0 whose Main round has just been closed, in a project whose README starts the application and names its address
- **WHEN** the agent goes on
- **THEN** it runs the start check, the address returns status 200 within 2 minutes, and the agent stops the application again
- **AND** the change's `start-check.json` records a passed check and the agent writes the proposal

#### Scenario: Change that does not need the application
- **GIVEN** the same project and a change that only renames a field in a report
- **WHEN** its Main round is closed
- **THEN** the agent still runs the early start check

#### Scenario: No start instructions
- **GIVEN** a project whose instructions do not say how to start the application
- **WHEN** the Main round of a change stamped 0.7.0 is closed
- **THEN** the agent runs no start check, asks nothing about it and writes the proposal

#### Scenario: Start command without an address
- **GIVEN** a project whose instructions name the start command and no address the application serves
- **WHEN** the Main round of a change stamped 0.7.0 is closed
- **THEN** the agent runs no start check, asks nothing about it and writes the proposal

#### Scenario: Meta-repository
- **GIVEN** a meta-repository whose instructions name one command, run from the root, that starts every clone the application needs, and its address
- **WHEN** the Main round of a change stamped 0.7.0 is closed
- **THEN** the early start check uses that command from the root

## MODIFIED Requirements

### Requirement: Failed start is decided by the developer
When the start check fails, the agent SHALL stop before the first task, report what failed, and offer ways from which the developer chooses: for the E2E stage, switch it off, fix the cause, or deliberately skip it; for integration checks that need the running stack, fix the cause or deliberately skip them. The agent SHALL NOT pick one itself.

#### Scenario: Ports unreachable
- **WHEN** the stack starts but its published ports are refused, and the plan has E2E and integration checks through the stack
- **THEN** the agent stops before the first task, reports the refused ports, offers three ways for E2E and two for the integration checks
- **AND** it does nothing else until the developer chooses

#### Scenario: Developer switches off E2E
- **WHEN** the developer chooses to switch off the E2E stage
- **THEN** the change goes on as if E2E had not been chosen at the start: the E2E stage record says the stage is skipped
- **AND** every scenario listed for E2E in `e2e.md` goes under "Not verified automatically" with the reason "E2E switched off" and a `Consent:` line with the developer's choice

#### Scenario: Developer skips E2E deliberately
- **WHEN** the developer chooses to skip the E2E stage deliberately
- **THEN** the E2E stage record says the stage is skipped
- **AND** every scenario listed for E2E in `e2e.md` goes under "Not verified automatically" with the reason "tests were not run", the cause and a `Consent:` line with the developer's choice

#### Scenario: Developer chooses to fix inside the project
- **WHEN** the developer chooses to fix the cause and the fix lies inside the project
- **THEN** the agent fixes it and runs the start check again

#### Scenario: Fix outside the project
- **WHEN** the developer chooses to fix the cause and the fix lies outside the project
- **THEN** the agent changes nothing outside the project unless the developer allows that specific change
- **AND** after the fix the agent runs the start check again

#### Scenario: Developer skips the integration checks
- **WHEN** the developer chooses to skip the integration checks that need the stack
- **THEN** each of them goes under "Not verified automatically" with the reason "tests were not run", the cause and a `Consent:` line with the developer's choice

## REMOVED Requirements

### Requirement: Early start check right after the Main round
**Reason**: Replaced by "Early start check right after the Main round on clarify": the same rule without the removed test-case schemas `clarify-ai-qa` and `clarify-qa`.
**Migration**: None for `clarify` and `lean` changes; the rule holds for them as before.
