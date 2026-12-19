# Spec Delta

## ADDED Requirements

### Requirement: Three depth levels on clarify
On a change stamped with kit version 0.6.0 or later on the `clarify` schema, the depth of the questions SHALL be one of `low`, `medium` or `high`. The agent SHALL record it in the change's clarifications file as the line `Depth: <level>` when it writes that file: the level the developer chose in the starter menu, otherwise `medium`. A `lean` change has no depth level.

#### Scenario: Level not chosen
- **GIVEN** a change created on `clarify` with kit 0.6.0 without the starter menu
- **WHEN** the agent writes the clarifications file
- **THEN** the file has the line `Depth: medium`

#### Scenario: Missing level line
- **GIVEN** a change stamped 0.6.0 on `clarify` whose clarifications file has no `Depth:` line
- **WHEN** the check of the clarifications file runs
- **THEN** it reports that the `Depth:` line is missing and names the three levels

#### Scenario: Unknown level
- **GIVEN** a change stamped 0.6.0 on `clarify` whose clarifications file has the line `Depth: extreme`
- **WHEN** the check of the clarifications file runs
- **THEN** it reports that the level must be `low`, `medium` or `high`

#### Scenario: Older change keeps its depth names
- **GIVEN** a change stamped `x-sdd-kit: 0.5.0` whose clarifications file has the line `Depth: Comprehensive`
- **WHEN** the check of the clarifications file runs
- **THEN** it reports no error for that line

## REMOVED Requirements

### Requirement: Three depth levels
**Reason**: Replaced by "Three depth levels on clarify": the same rule without the removed test-case schemas `clarify-ai-qa` and `clarify-qa`.
**Migration**: None for `clarify` and `lean` changes; the rule holds for them as before.
