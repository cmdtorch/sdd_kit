# Spec Delta

## MODIFIED Requirements

### Requirement: Decisions and artifacts stay with the main agent
A subagent started outside apply SHALL NOT write or edit the change's planning artifacts (`clarifications.md`, `proposal.md`, specs, `design.md`, `verification-plan.md`, `tasks.md`), and SHALL NOT answer clarifying questions or make decisions that belong to the developer. The existing reviewer subagents keep writing only their review files.

#### Scenario: Reading subagent proposes a decision
- **GIVEN** a code-reading subagent finds two possible places for a new module
- **WHEN** it returns its summary
- **THEN** the summary describes both places and no planning artifact is changed by the subagent

#### Scenario: Protocol limits what is delegated
- **GIVEN** the installed kit
- **WHEN** the kit's protocol for subagents is read
- **THEN** it says that outside apply only reading and studying code may be handed to a subagent, never decisions or edits to planning artifacts, and that the reason is given in the chat
