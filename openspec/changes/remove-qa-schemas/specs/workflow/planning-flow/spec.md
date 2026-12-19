# Spec Delta

## ADDED Requirements

### Requirement: Planning of clarify and lean changes goes on without a command
On a change stamped with kit version 0.6.0 or later, on the `clarify` or `lean` schema, after the agent has written an artifact of the change in this session and nothing waits for the developer, the kit SHALL keep the agent from ending its turn and tell it to write the next artifact. No setting switches this off.

#### Scenario: Next artifact is written without a command
- **GIVEN** a change stamped 0.6.0 on `clarify` whose proposal the agent has just written and whose Technical round is closed
- **WHEN** the agent tries to end its turn
- **THEN** the turn does not end and the agent is told to go on with the specs of that change

#### Scenario: Technical round is prepared next
- **GIVEN** a change stamped 0.6.0 on `clarify` whose proposal the agent has just written and whose clarifications file has no Technical round section
- **WHEN** the agent tries to end its turn
- **THEN** the turn does not end and the agent is told to run the Technical round of that change

#### Scenario: Lean change goes on
- **GIVEN** a change stamped 0.6.0 on `lean` whose proposal the agent has just written
- **WHEN** the agent tries to end its turn
- **THEN** the turn does not end and the agent is told to go on with the specs of that change

#### Scenario: Change not touched in this session is left alone
- **GIVEN** two active changes stamped 0.6.0, and the agent wrote an artifact only of the first one in this session
- **WHEN** the agent tries to end its turn after the first change's planning is complete
- **THEN** the turn ends and the agent is not told to continue the second change

#### Scenario: Older change is not continued
- **GIVEN** a change stamped `x-sdd-kit: 0.5.0` on `clarify` whose proposal the agent has just written
- **WHEN** the agent tries to end its turn
- **THEN** the turn ends

#### Scenario: Unstamped change is not continued
- **GIVEN** a change on `clarify` without a kit version stamp whose proposal the agent has just written
- **WHEN** the agent tries to end its turn
- **THEN** the turn ends

## REMOVED Requirements

### Requirement: Planning goes on without a command
**Reason**: Replaced by "Planning of clarify and lean changes goes on without a command": the same rule without the removed test-case schemas `clarify-ai-qa` and `clarify-qa`.
**Migration**: None for `clarify` and `lean` changes; the rule holds for them as before.
