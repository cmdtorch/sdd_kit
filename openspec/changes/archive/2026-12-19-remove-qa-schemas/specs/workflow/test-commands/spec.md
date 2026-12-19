# Spec Delta

## ADDED Requirements

### Requirement: The test-commands file is proposed right after the Main round
On a `clarify` change stamped with kit version 0.7.0 or later, when `openspec/test-commands.md` is missing, the agent SHALL propose the file as soon as the Main round is closed, before the proposal is written, in the same message as the project tool list when that list is missing too. Changes on `lean` get no proposal during planning.

#### Scenario: First change of a project
- **GIVEN** a project without `openspec/test-commands.md` and a change stamped 0.7.0 whose Main round has just been closed
- **WHEN** the agent goes on
- **THEN** it shows the draft of the file and waits for the developer before it writes the proposal

#### Scenario: File already exists
- **GIVEN** a project whose `openspec/test-commands.md` exists, with commands or with `none`
- **WHEN** the Main round of a change is closed
- **THEN** the agent does not propose the file

#### Scenario: Tool list and commands in one message
- **GIVEN** a project with neither `openspec/project-tools` nor `openspec/test-commands.md`
- **WHEN** the Main round of a change stamped 0.7.0 is closed
- **THEN** the agent proposes both in one message and asks once
- **AND** it runs the early start check after the developer's answer, before the proposal

## REMOVED Requirements

### Requirement: The file is proposed right after the Main round
**Reason**: Replaced by "The test-commands file is proposed right after the Main round": the same rule without the removed test-case schemas `clarify-ai-qa` and `clarify-qa`.
**Migration**: None for `clarify` and `lean` changes; the rule holds for them as before.
