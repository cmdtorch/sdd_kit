# Spec Delta

## MODIFIED Requirements

### Requirement: Limits of an implementation subagent
Every subagent started during apply (task group, replacement, collision fix, a fix after the end run, review or E2E fix) SHALL NOT start other subagents, SHALL NOT ask the developer, and SHALL NOT edit the change's planning artifacts (`clarifications.md`, `proposal.md`, specs, `design.md`, `verification-plan.md`) or `tasks.md`.

#### Scenario: Subagent definition states the limits
- **GIVEN** the installed kit
- **WHEN** the implementation subagent's definition in `.claude/agents/` is read
- **THEN** it says that the subagent starts no other subagent, asks the developer nothing and edits no planning artifact and no `tasks.md`
