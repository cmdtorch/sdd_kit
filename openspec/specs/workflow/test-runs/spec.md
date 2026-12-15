# workflow/test-runs Specification

## Purpose
Defines how tests are run during apply so that apply runs only what the change touched: a task group runs only its own test files, the change's own test files run once more at the end, the full suite runs only at the developer's request, and a long run never ends at the tool time limit without a result.

## Requirements

### Requirement: A task group runs only its own test files
On every change, stamped or not, a subagent that does a task group SHALL run only the group's own test files: the test files it creates or changes and the existing test files of the code it changes. It SHALL NOT run a whole folder of tests or the full suite. It runs them with the one-file command of `openspec/test-commands.md`, or with the project's instructions when the file has none.

#### Scenario: Group runs its two test files
- **GIVEN** a group that changes `api/orders.py` and writes `api/tests/test_orders.py`, in a project whose folder `api/tests/` holds 40 test files
- **WHEN** the subagent runs its tests
- **THEN** it runs `api/tests/test_orders.py` and the existing test file of `api/orders.py`, each with the one-file command
- **AND** it runs neither the folder `api/tests/` nor the full suite

#### Scenario: Fix after a failing own test
- **WHEN** a test of the group's own file fails and the subagent has fixed the code
- **THEN** it reruns that test file, or only the failed tests with the failed-only command, and no wider run

#### Scenario: Change stamped by an older kit
- **GIVEN** the installed kit and a change stamped `x-sdd-kit: 0.6.0` or without the stamp
- **WHEN** `openspec/protocols/testing.md` is read for its test runs
- **THEN** the rule about a group's own test files names no kit version, and no section keeps an earlier rule for older changes

### Requirement: Fix subagents run only the test files of their work
Every other `task-implementer` subagent of apply (a replacement, a collision fix, a review fix, a fix after the end run) SHALL run only the test files of its work, with the one-file or the failed-only command, and no folder or full-suite run. The subagents of the E2E stage keep running the E2E tests through the kit's E2E script.

#### Scenario: Review fix
- **WHEN** a subagent strengthens the assertions of `api/tests/test_orders.py` after the test review
- **THEN** it runs `api/tests/test_orders.py` with the one-file command and no wider run

### Requirement: The kit blocks the full suite inside an implementation subagent
When `openspec/test-commands.md` names a full-suite command, the kit SHALL block it when a `task-implementer` subagent runs it, with a message naming the rule and the one-file command and saying that the full suite runs only at the developer's request, by the main agent, whatever the stamp of the change. The main agent is not blocked. Without a `Full suite` item nothing is blocked.

#### Scenario: Subagent runs the full suite
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `make test`
- **THEN** the command is blocked and the message says that a group runs only its own test files with `make test FILE=<file>`
- **AND** the message says that the full suite runs only when the developer asks for it

#### Scenario: Fix subagent at the end of apply
- **GIVEN** the same file
- **WHEN** the `task-implementer` subagent that fixes a failing test of the end run runs `make test`
- **THEN** the command is blocked

#### Scenario: Another kind of subagent
- **GIVEN** the same file
- **WHEN** a subagent that is not a `task-implementer` runs `make test` in the background
- **THEN** the command is not blocked

#### Scenario: Change stamped 0.6.1
- **GIVEN** the same file and an apply of a change stamped 0.6.1
- **WHEN** a `task-implementer` subagent runs `make test`
- **THEN** the command is blocked

#### Scenario: Section of a meta-repository
- **GIVEN** a root file with ``Full suite: `mise run test:backend` `` under `## Repository: backend` and ``Full suite: `mise run test:frontend` `` under `## Repository: frontend`
- **WHEN** a `task-implementer` subagent runs `mise run test:frontend`
- **THEN** the command is blocked, as is `mise run test:backend`
- **AND** the message names the one-file command of the `frontend` section

#### Scenario: Main agent runs the full suite
- **GIVEN** the same file
- **WHEN** the main agent runs `make test` in the background
- **THEN** the command is not blocked

#### Scenario: No commands file
- **GIVEN** a project without `openspec/test-commands.md`
- **WHEN** an implementation subagent runs `make test`
- **THEN** the kit blocks nothing

### Requirement: How a command line is matched with the full-suite command
A command line SHALL match the full-suite command when one of its parts, split at `&&`, `||`, `;`, `|` and line breaks, equals that command, alone or followed only by redirections, with runs of spaces compared as one space and leading variable assignments and the wrappers `env`, `nohup`, `time`, `nice` and `timeout` dropped. The one-file command and a full-suite command inside a quoted shell string SHALL NOT match.

#### Scenario: One-file command passes
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `make test FILE=api/tests/test_orders.py`
- **THEN** the command is not blocked

#### Scenario: Full suite inside a longer command line
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `cd api && make test`
- **THEN** the command is blocked

#### Scenario: Full suite wrapped in another program
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `CI=1 timeout 900 make test`
- **THEN** the command is blocked

#### Scenario: Full suite inside a quoted shell string
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `bash -c "make test"`
- **THEN** the kit does not block it

#### Scenario: Extra spaces
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `make  test`
- **THEN** the command is blocked

#### Scenario: Full suite with its output piped
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `make test 2>&1 | tail -20`
- **THEN** the command is blocked

### Requirement: A long run goes into the background
A test run is long when its command's expected duration in `openspec/test-commands.md` is 2 minutes or more, or when it is wider than single test files (the failed-only command, the full suite) and no duration is written. The agent SHALL start a long run in the background and wait for the notice that it ended. It SHALL NOT start it as a foreground command, and SHALL NOT wait for it with repeated sleep-and-check commands.

#### Scenario: Full suite of 12 minutes
- **GIVEN** a file with ``Full suite: `make test` — 12 min``
- **WHEN** the main agent runs the full suite because the developer asked for it
- **THEN** it starts `make test` in the background and reads the result when the run has ended

#### Scenario: Short one-file run stays in the foreground
- **GIVEN** a file with ``One file: `make test FILE=<file>` — 1 min``
- **WHEN** a subagent runs one test file
- **THEN** the run is not long, and nothing keeps it from the foreground

#### Scenario: Failed-only run without a duration
- **GIVEN** a file with ``Failed only: `make test-failed` `` and no duration
- **WHEN** a subagent reruns the failed tests
- **THEN** it starts the run in the background and waits for its end

#### Scenario: One-file run of 3 minutes
- **GIVEN** a file with ``One file: `make test FILE=<file>` — 3 min``
- **WHEN** a subagent runs one test file
- **THEN** it starts the run in the background and waits for its end

### Requirement: The kit blocks a long full-suite run in the foreground
When the full-suite command of `openspec/test-commands.md` is long (2 minutes or more, or no duration written), the kit SHALL block it when it is started as a foreground command, with a message that tells the agent to run it in the background. A full suite written as shorter than 2 minutes SHALL pass in the foreground. The command is matched as for the block inside a subagent; in a meta-repository each section's command is judged by its own duration, and the stamp of the change does not matter.

#### Scenario: Foreground full suite of 12 minutes
- **GIVEN** a file with ``Full suite: `make test` — 12 min``
- **WHEN** the main agent starts `make test` as a foreground command
- **THEN** the command is blocked and the message says to run it in the background

#### Scenario: Full suite without a duration
- **GIVEN** a file with ``Full suite: `make test` `` and no duration
- **WHEN** the main agent starts `make test` as a foreground command
- **THEN** the command is blocked

#### Scenario: Background full suite passes
- **GIVEN** a file with ``Full suite: `make test` — 12 min``
- **WHEN** the main agent starts `make test` in the background
- **THEN** the command is not blocked

#### Scenario: Two sections with different durations
- **GIVEN** a root file with ``Full suite: `mise run test:backend` — 12 min`` under `## Repository: backend` and ``Full suite: `mise run test:frontend` — 1 min`` under `## Repository: frontend`
- **WHEN** the main agent starts each of them as a foreground command
- **THEN** `mise run test:backend` is blocked and `mise run test:frontend` is not

#### Scenario: Short full suite in the foreground
- **GIVEN** a file with ``Full suite: `make test` — 1 min``
- **WHEN** the main agent starts `make test` as a foreground command
- **THEN** the command is not blocked

### Requirement: The kit code names no test tool
The kit's code, protocols and subagent definitions SHALL NOT contain the test command of any stack as a rule; such commands appear only as values the project writes into `openspec/test-commands.md` and as examples in documentation.

#### Scenario: Kit runs in a project of any stack
- **GIVEN** two projects whose files name ``Full suite: `make test` `` and ``Full suite: `npm test` ``
- **WHEN** an implementation subagent runs the full-suite command of its project
- **THEN** it is blocked in both, by the same rule, from the value in each project's file

### Requirement: The change's own tests run once at the end
After the last task group the main agent SHALL make one run of all the change's own test files (those of every group), each with the one-file command, plus the project's quality checks, and no folder or full-suite run. Failing files SHALL go to one fix subagent; afterwards only the failing files run again. The E2E stage follows this run.

#### Scenario: End run of the change's own test files
- **GIVEN** group 1 wrote `api/tests/test_orders.py` and group 2 wrote `web/src/orders.test.ts` and changed `web/src/cart.ts`, whose existing test file is `web/src/cart.test.ts`
- **WHEN** apply reaches the end
- **THEN** the main agent runs these three files, each with the one-file command, and the quality checks
- **AND** it runs no folder of tests and not the full suite

#### Scenario: Only the failing files run again
- **GIVEN** the end run reports a failing test in `web/src/cart.test.ts` only
- **WHEN** the fix subagent has changed the code
- **THEN** the subagent reruns `web/src/cart.test.ts` only, and the main agent then runs `web/src/cart.test.ts` again, not the other own files

#### Scenario: Tests of two groups after a collision
- **GIVEN** the changed-files check finds that group 3 changed a file in the area of the accepted group 2
- **WHEN** the main agent runs the tests of both groups
- **THEN** it runs the own test files of group 2 and group 3 with the one-file command and no folder or full-suite run

#### Scenario: E2E only after the end run
- **GIVEN** the installed kit
- **WHEN** `openspec/protocols/apply.md` and `openspec/protocols/e2e.md` are read
- **THEN** they say that the E2E stage starts after the run of the change's own test files and the quality checks, once, and not after each task

### Requirement: The full suite runs only at the developer's request
The full suite SHALL run only when the developer explicitly asks for it. Before starting it the main agent SHALL say how long it takes: the duration written in `openspec/test-commands.md`, or that no duration is written. Its absence SHALL NOT block apply or the archive.

#### Scenario: Developer asks for the full suite
- **GIVEN** a file with ``Full suite: `make test` — 12 min``
- **WHEN** the developer asks the agent to run the full suite
- **THEN** the agent says that it takes about 12 minutes before it starts `make test`

#### Scenario: Full suite on request without a duration
- **GIVEN** a file with ``Full suite: `make test` `` and no duration
- **WHEN** the developer asks the agent to run the full suite
- **THEN** the agent says that no duration is written before it starts `make test`

#### Scenario: Apply ends without the full suite
- **WHEN** apply of a change ends without a stop and the developer did not ask for the full suite
- **THEN** no full-suite run happened, and the agent tells the developer that the change is ready to archive

#### Scenario: Archive needs no full-suite result
- **GIVEN** a change whose every task is done, with its test review and `apply-report.md`, and no full-suite run recorded anywhere
- **WHEN** the change is archived
- **THEN** the archive is not blocked for a missing full-suite run
