## MODIFIED Requirements

### Requirement: Changes started under older rules
A change without the kit version stamp, or stamped with a kit version below 0.5.0, SHALL be implemented and verified as before: by the main agent alone, without implementation, fix or verify subagents.

#### Scenario: Change stamped by an older kit
- **GIVEN** a change whose `.openspec.yaml` has `x-sdd-kit: 0.4.0`
- **WHEN** the developer runs apply
- **THEN** the main agent implements its tasks itself without starting implementation subagents

#### Scenario: Change without a stamp
- **GIVEN** a change whose `.openspec.yaml` has no `x-sdd-kit` line
- **WHEN** the developer runs apply
- **THEN** the main agent implements its tasks itself without starting implementation subagents

### Requirement: The final group is run by the main agent
The main agent SHALL run the final group itself: it runs the test reviewer, runs the change's own test files and the quality checks, and writes `apply-report.md`. Code and test fixes inside the final group go through subagents.

#### Scenario: Final group
- **GIVEN** every group before the final group is accepted
- **WHEN** the final group runs
- **THEN** the main agent starts the test reviewer, runs the change's own test files and the quality checks itself and writes `apply-report.md`
- **AND** it does not run the full suite unless the developer asks for it

### Requirement: Limits of an implementation subagent
Every subagent started during apply (task group, replacement, collision fix, a fix after the end run, review or E2E fix) SHALL NOT start other subagents, SHALL NOT ask the developer, and SHALL NOT edit the change's planning artifacts (`clarifications.md`, `proposal.md`, specs, `design.md`, `verification-plan.md`, test cases) or `tasks.md`.

#### Scenario: Subagent definition states the limits
- **GIVEN** the installed kit
- **WHEN** the implementation subagent's definition in `.claude/agents/` is read
- **THEN** it says that the subagent starts no other subagent, asks the developer nothing and edits no planning artifact and no `tasks.md`

### Requirement: Progress line after each subagent
After each finished subagent, and after its own end run of the change's tests, the main agent SHALL write one line in the chat: the group number and name (for a subagent without a group `fix: <what>`, for the end run `own tests`, for a full suite the developer asked for `full suite`), the tasks done, the model it ran on, and whether the tests pass or which fail.

#### Scenario: Group finished, tests pass
- **WHEN** the subagent of group 2 "Order API" finishes tasks 2.1 to 2.4 on `sonnet` and its tests pass
- **THEN** the chat shows one line naming group 2 "Order API", tasks 2.1 to 2.4, `sonnet` and that its tests pass

#### Scenario: End run finished
- **WHEN** the main agent's end run of the change's own test files finishes and every test passes
- **THEN** the chat shows one line starting with `own tests`, naming the main chat's model and that every test passes

#### Scenario: Full-suite subagent finished
- **WHEN** a full-suite run the developer asked for finishes in the main agent and every test passes
- **THEN** the chat shows one line starting with `full suite`, naming the main chat's model and that every test passes

#### Scenario: Group finished, tests fail
- **WHEN** the subagent of group 3 finishes and two of its tests fail
- **THEN** the chat line for group 3 names the two failing tests

### Requirement: Model of the implementation subagents
The model of the subagents that do task groups and collision fixes SHALL be the value of `x-sdd-kit-subagent-model` in the project's `openspec/config.yaml`, outside the kit's block: `opus`, `sonnet`, `haiku`, `fable`, `inherit`, or a full model ID starting with `claude-`. Without that line, or with `inherit`, they SHALL use the main chat's model. Every other subagent SHALL use the main chat's model.

#### Scenario: Model set in the project
- **GIVEN** `openspec/config.yaml` has `x-sdd-kit-subagent-model: sonnet`
- **WHEN** the main agent starts the subagent of a task group
- **THEN** that subagent runs on `sonnet`

#### Scenario: No model set
- **GIVEN** `openspec/config.yaml` has no `x-sdd-kit-subagent-model` line
- **WHEN** the main agent starts the subagent of a task group
- **THEN** that subagent runs on the main chat's model

#### Scenario: Full-suite subagent ignores the setting
- **GIVEN** `openspec/config.yaml` has `x-sdd-kit-subagent-model: sonnet`
- **WHEN** the main agent starts the fix subagent of a failing run of the change's own tests at the end of apply
- **THEN** that subagent runs on the main chat's model

#### Scenario: Kit update keeps the setting
- **GIVEN** `openspec/config.yaml` has `x-sdd-kit-subagent-model: haiku`
- **WHEN** the kit is updated
- **THEN** the line is unchanged and `node openspec/tooling/checks/lint-kit.mjs` reports no unknown field for it

## ADDED Requirements

### Requirement: The change's own tests at the end are run by the main agent
At the end of apply the main agent SHALL run the change's own test files and the project's quality checks itself. When a command fails, it SHALL hand the fix, with the failing output, to one subagent and run the failed commands again after it ends; at most two fix attempts, then it SHALL stop and show the developer the failures. It SHALL report the commands and their result to the developer.

#### Scenario: End-of-apply suite passes
- **GIVEN** the installed kit
- **WHEN** the section "The final group" of `openspec/protocols/subagents.md` is read
- **THEN** it says that the main agent runs the change's own test files and the quality checks itself and starts no subagent when they pass

#### Scenario: End-of-apply suite fails
- **GIVEN** the installed kit
- **WHEN** the section "The final group" of `openspec/protocols/subagents.md` is read
- **THEN** it says that a failing command's fix goes to one subagent together with the failing output, that the main agent runs the failed commands again afterwards, and that after the second failed fix attempt it stops and shows the developer the failures

#### Scenario: Testing protocol agrees
- **GIVEN** the installed kit
- **WHEN** the section on the end of apply of `openspec/protocols/testing.md` is read
- **THEN** it says that on a change stamped 0.5.0 or later the main agent runs the change's own test files and the fixes run in subagents

## REMOVED Requirements

### Requirement: Full suite at the end is run by the main agent
**Reason**: The end of apply runs only the change's own test files; the full suite runs only at the developer's request.
**Migration**: Replaced by "The change's own tests at the end are run by the main agent", with the same scenarios.
