# Spec Delta

## MODIFIED Requirements

### Requirement: Rounds and confirmations after a pull
A pulled answer SHALL count as an answer of its round like any other. On a change that keeps the summary confirmation (stamped below 0.6.0 or unstamped), a pull that changes a non-blank answer in a round confirmed with `Looks correct` SHALL reset that summary answer to blank. After a pull the agent SHALL analyse the answers, add follow-ups to the same round, and go on with planning as after the developer's answers.

#### Scenario: Pull closes the Main round
- **GIVEN** a change stamped 0.10.0 on `clarify` whose Main round waits only for question 3, which is on a link
- **WHEN** the client's answer to question 3 is pulled and the analysis finds nothing to ask
- **THEN** the Main round is closed and the agent goes on with the proposal in the same turn

#### Scenario: Changed answer in a confirmed old round
- **GIVEN** a change without a stamp whose Main round is confirmed with `Looks correct` and whose question 3 holds `B (client)`
- **WHEN** the client's new answer C is pulled
- **THEN** the line reads `[Answer]: C (client)` and the Main round's summary answer is blank

#### Scenario: Pulled answer differs from what an artifact was written from
- **GIVEN** a change stamped 0.10.0 whose proposal was written from the answer `B (client)` to question 3
- **WHEN** the client's new answer C is pulled
- **THEN** the next artifact write is blocked as for any changed answer, naming question 3 and the proposal
