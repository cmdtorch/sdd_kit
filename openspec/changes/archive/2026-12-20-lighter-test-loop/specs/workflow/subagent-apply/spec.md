# Spec Delta

## MODIFIED Requirements

### Requirement: Stops are relayed by the main agent
A subagent that reaches a stop of apply SHALL end and report it to the main agent, which asks the developer. On a requirement gap, a consent stop or a situation outside the plan, the main agent SHALL start no new subagent, let running ones finish their group, then ask. On a test or check failing after two fix attempts, an environment stop or a run cut at the time limit, it SHALL first finish the groups that do not depend on it. A failed start check stops before any subagent starts.

#### Scenario: Requirement gap while another group runs
- **GIVEN** the subagents of groups 2 and 3 run in parallel and the subagent of group 2 reports a requirement gap
- **WHEN** the main agent handles the report
- **THEN** it starts no new subagent, waits for group 3 to finish, appends the question to the Apply round of `clarifications.md` and asks the developer

#### Scenario: Consent needed while another group runs
- **GIVEN** the subagents of groups 2 and 3 run in parallel and the subagent of group 2 reports that it needs to install a tool into the system
- **WHEN** the main agent handles the report
- **THEN** it starts no new subagent, waits for group 3 to finish and asks the developer for consent

#### Scenario: Failing test with independent groups left
- **GIVEN** a test of group 2 still fails after two fix attempts and group 4 does not depend on group 2
- **WHEN** the main agent handles the report
- **THEN** it completes group 4 through a subagent before it shows the failing test to the developer

#### Scenario: Failed start check
- **GIVEN** the verification plan needs a running application and the start check fails
- **WHEN** apply begins
- **THEN** no implementation subagent starts, and the main agent reports what failed and offers the ways of `openspec/protocols/apply.md` section 4

#### Scenario: Failing check with independent groups left
- **GIVEN** the quick check of group 2 still fails after two fix attempts and group 4 does not depend on group 2
- **WHEN** the main agent handles the stop report of the kind "failing check"
- **THEN** it completes group 4 through a subagent before it shows the failing check to the developer

#### Scenario: Run cut at the limit with independent groups left
- **GIVEN** a run of group 2 reached the 10-minute limit and group 4 does not depend on group 2
- **WHEN** the main agent handles the stop report
- **THEN** it completes group 4 through a subagent before it shows the developer the command and the end of its log

## ADDED Requirements

### Requirement: The implementation subagent carries its own test rules
The `task-implementer` definition SHALL hold a section `## Tests` with every test rule a subagent of apply needs, so that the subagent does not read `openspec/protocols/testing.md`. Neither the definition nor the hand-off of `openspec/protocols/subagents.md` SHALL tell the subagent to read or follow `testing.md`. `testing.md` SHALL keep the rules of the main agent and point to that section.

#### Scenario: Definition holds the test rules
- **GIVEN** the installed kit
- **WHEN** the section `## Tests` of `.claude/agents/task-implementer.md` is read
- **THEN** it states: tests first, seen failing for the right reason, then the code, seen passing; the scenario marker format `@scenario <capability-path> :: <Scenario name>` on its own line above the test
- **AND** it states that every THEN and AND of the scenario is asserted with exact values, that an error scenario asserts the error itself, and that a mock call is never the only assertion
- **AND** it states the own test files only, each with the one-file command of `openspec/test-commands.md` (in a meta-repository the section of the group's repository) or of the project's instructions, and never a folder of tests, the failed-only command or the full suite
- **AND** it states the log file with a name of its own in the system temporary folder, no rerun only to see the output, the rerun of the failing test files after a fix, the foreground runs with the 10-minute limit and the stop for a run longer than that limit
- **AND** it states the quick check on the files it created or changed that still exist, its own two fix attempts with the rerun of the own test files after each fix, and the stop of the kind "failing check"
- **AND** it states the stop for a command of the file that does not start, at most two fix attempts for a failing test, and that the subagent never weakens a test (deletes, skips or loosens it) but stops instead, because weakening needs the developer's consent
- **AND** it keeps the E2E fix rule: only the failing E2E tests, through the kit's E2E script, at most three fix attempts per test

#### Scenario: Definition does not send the subagent to the testing protocol
- **GIVEN** the installed kit
- **WHEN** `.claude/agents/task-implementer.md` is read
- **THEN** it does not name `openspec/protocols/testing.md`

#### Scenario: Hand-off does not send the subagent to the testing protocol
- **GIVEN** the installed kit
- **WHEN** `openspec/protocols/subagents.md` is read for what the main agent writes into a subagent's task message
- **THEN** it does not tell the main agent to ask the subagent to read `openspec/protocols/testing.md`
- **AND** it says that the subagent's test rules are in the section `## Tests` of its definition

#### Scenario: Testing protocol points to the definition
- **GIVEN** the installed kit
- **WHEN** the section "During apply" of `openspec/protocols/testing.md` is read
- **THEN** it says that the test rules of a `task-implementer` subagent are in the section `## Tests` of `.claude/agents/task-implementer.md`
- **AND** it still holds the main agent's rules: long runs in the background, the log file, no rerun only to see the output, the failed-only command only while no subagent runs, the one-file rerun of the failing files after the end-run fix, the handling of a time-limit stop, the end run of the change's own tests with the project's quality checks, and the full suite only at the developer's request
