# workflow/test-runs Specification

## Purpose
Defines how tests are run during apply so that apply runs only what the change touched: a task group runs only its own test files, the change's own test files run once more at the end, the full suite runs only at the developer's request, every run writes its output to a log file that is read instead of a rerun, a subagent runs its tests in the foreground within the 10-minute limit and checks only its changed files with the project's quick check, and a long run of the main agent never ends at the tool time limit without a result.

## Requirements

### Requirement: A task group runs only its own test files
On every change, stamped or not, a subagent that does a task group SHALL run only the group's own test files: the test files it creates or changes and the existing test files of the code it changes. It SHALL NOT run a whole folder of tests or the full suite. It runs them with the one-file command of `openspec/test-commands.md`, or with the project's instructions when the file has none.

#### Scenario: Group runs its two test files
- **GIVEN** a group that changes `api/orders.py` and writes `api/tests/test_orders.py`, in a project whose folder `api/tests/` holds 40 test files
- **WHEN** the subagent runs its tests
- **THEN** it runs `api/tests/test_orders.py` and the existing test file of `api/orders.py`, each with the one-file command
- **AND** it runs neither the folder `api/tests/` nor the full suite

#### Scenario: Fix after a failing own test
- **GIVEN** a file with ``One file: `make test FILE=<file>` `` and ``Failed only: `make test-failed` ``
- **WHEN** a test of the group's own file `api/tests/test_orders.py` fails and the subagent has fixed the code
- **THEN** it reruns `make test FILE=api/tests/test_orders.py`, and neither `make test-failed` nor a wider run

#### Scenario: Change stamped by an older kit
- **GIVEN** the installed kit and a change stamped `x-sdd-kit: 0.6.0` or without the stamp
- **WHEN** `openspec/protocols/testing.md` is read for its test runs
- **THEN** the rule about a group's own test files names no kit version, and no section keeps an earlier rule for older changes

### Requirement: Fix subagents run only the test files of their work
Every other `task-implementer` subagent of apply (a replacement, a collision fix, a review fix, a fix after the end run) SHALL run only the test files of its work, each with the one-file command, and no folder, failed-only or full-suite run. The subagents of the E2E stage keep running the E2E tests through the kit's E2E script.

#### Scenario: Review fix
- **WHEN** a subagent strengthens the assertions of `api/tests/test_orders.py` after the test review
- **THEN** it runs `api/tests/test_orders.py` with the one-file command and no wider run

#### Scenario: End-run fix with a failed-only command in the file
- **GIVEN** a file with ``One file: `make test FILE=<file>` `` and ``Failed only: `make test-failed` ``, and an end run that reported a failing test in `web/src/cart.test.ts`
- **WHEN** the fix subagent has changed the code
- **THEN** it runs `make test FILE=web/src/cart.test.ts`, and not `make test-failed`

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
A command line SHALL match the full-suite command when one of its parts, split at `&&`, `||`, `;`, `|` and line breaks, equals that command, alone or followed only by redirections, with runs of spaces compared as one space and leading variable assignments and the wrappers `env`, `nohup`, `time`, `nice` and `timeout` dropped. The one-file command, a full-suite command inside a quoted shell string and a heredoc body up to its delimiter line SHALL NOT match.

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

#### Scenario: Full suite as a line of a heredoc body
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of three lines: `cat > notes.md <<'EOF'`, then `make test`, then `EOF`
- **THEN** the command is not blocked

#### Scenario: Full suite on the line of the heredoc operator
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of three lines: `make test <<EOF`, then `input`, then `EOF`
- **THEN** the command is blocked

#### Scenario: Heredoc with leading tabs before the delimiter
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of three lines: `cat > notes.md <<-EOF`, then a tab and `make test`, then a tab and `EOF`
- **THEN** the command is not blocked

#### Scenario: Heredoc with a double-quoted delimiter
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of three lines: `cat > notes.md <<"EOF"`, then `make test`, then `EOF`
- **THEN** the command is not blocked

#### Scenario: Full suite after the delimiter line
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of four lines: `cat > notes.md <<EOF`, then `text`, then `EOF`, then `make test`
- **THEN** the command is blocked

#### Scenario: Two heredocs on one line
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of five lines: `cat > a.md <<A && cat > b.md <<B`, then `make test`, then `A`, then `make test`, then `B`
- **THEN** the command is not blocked

#### Scenario: Heredoc without a delimiter line
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of two lines: `cat > notes.md <<EOF`, then `make test`
- **THEN** the command is not blocked

#### Scenario: Here-string is not a heredoc
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs a command line of two lines: `cat <<<EOF`, then `make test`
- **THEN** the command is blocked

### Requirement: A long run goes into the background
A test run is long when its command's expected duration in `openspec/test-commands.md` is 2 minutes or more, or when it is wider than single test files (the failed-only command, the full suite) and no duration is written. The main agent SHALL start a long run in the background and wait for the notice that it ended. It SHALL NOT start it in the foreground or wait for it with repeated sleep-and-check commands.

#### Scenario: Full suite of 12 minutes
- **GIVEN** a file with ``Full suite: `make test` — 12 min``
- **WHEN** the main agent runs the full suite because the developer asked for it
- **THEN** it starts `make test` in the background and reads the result when the run has ended

#### Scenario: Short one-file run stays in the foreground
- **GIVEN** a file with ``One file: `make test FILE=<file>` — 1 min``
- **WHEN** a subagent runs one test file
- **THEN** the run is not long, and nothing keeps it from the foreground

#### Scenario: Failed-only run without a duration
- **GIVEN** a file with ``Failed only: `make test-failed` `` and no duration, and no subagent running
- **WHEN** the main agent reruns the failed tests of a full suite the developer asked for
- **THEN** it starts the run in the background and waits for its end

#### Scenario: One-file run of 3 minutes
- **GIVEN** a file with ``One file: `make test FILE=<file>` — 3 min``
- **WHEN** the main agent runs one test file in the end run of the change's own tests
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

### Requirement: A subagent runs its tests in the foreground
A `task-implementer` subagent SHALL start every test run and every quick check in the foreground, with the Bash tool's time limit raised to its maximum of 10 minutes (600 000 ms), for any written duration up to 10 minutes or none. It SHALL NOT start a run in the background and SHALL NOT wait for a run with sleep-and-check commands. The kit SHALL NOT block or move to the background a subagent's foreground run of its own test files. E2E runs through the kit's E2E script do not change.

#### Scenario: One-file run without a duration in a subagent
- **GIVEN** a file with ``One file: `make test FILE=<file>` `` and no duration
- **WHEN** a `task-implementer` subagent runs `api/tests/test_orders.py`
- **THEN** it starts `make test FILE=api/tests/test_orders.py` in the foreground with a time limit of 600 000 ms
- **AND** it runs no sleep-and-check command

#### Scenario: One-file run of 3 minutes in a subagent
- **GIVEN** a file with ``One file: `make test FILE=<file>` — 3 min``
- **WHEN** a `task-implementer` subagent runs `api/tests/test_orders.py`
- **THEN** it starts `make test FILE=api/tests/test_orders.py` in the foreground with a time limit of 600 000 ms

#### Scenario: The kit lets the foreground run pass
- **GIVEN** a file with ``One file: `make test FILE=<file>` — 3 min`` and ``Full suite: `make test` — 12 min``
- **WHEN** a `task-implementer` subagent starts `make test FILE=api/tests/test_orders.py > /tmp/sdd-g2-orders-20261220T101500.log 2>&1` in the foreground
- **THEN** the command is not blocked

### Requirement: A subagent does not start a run longer than its time limit
A `task-implementer` subagent SHALL NOT start a test command or the quick-check command whose duration in `openspec/test-commands.md` is more than 10 minutes. When any of its runs reaches the limit without a result, it SHALL NOT start it again or move it to the background. In both cases it SHALL end with a stop report that names the command, the reason and, for a cut run, its log file. E2E runs through the kit's E2E script do not change.

#### Scenario: Command written as longer than 10 minutes
- **GIVEN** a file with ``One file: `make test FILE=<file>` — 15 min``
- **WHEN** a `task-implementer` subagent needs to run `api/tests/test_orders.py`
- **THEN** it does not start the command
- **AND** it ends with a stop report that names `make test FILE=api/tests/test_orders.py` and its written duration of 15 minutes

#### Scenario: Command written as exactly 10 minutes
- **GIVEN** a file with ``One file: `make test FILE=<file>` — 10 min``
- **WHEN** a `task-implementer` subagent needs to run `api/tests/test_orders.py`
- **THEN** it starts the command in the foreground with a time limit of 600 000 ms

#### Scenario: Run that reaches the time limit
- **WHEN** a `task-implementer` subagent's foreground run of `make test FILE=api/tests/test_orders.py` is stopped at the 10-minute limit
- **THEN** the subagent does not start the command again, in the foreground or in the background
- **AND** it ends with a stop report that names the command, says that it reached the 10-minute limit and names the path of the run's log file

#### Scenario: E2E rerun of an E2E fix subagent
- **GIVEN** an E2E fix subagent whose failing E2E test is in `e2e/orders.spec.ts`
- **WHEN** it reruns that test through `node openspec/tooling/bin/e2e-run.mjs --change <change> -- e2e/orders.spec.ts`
- **THEN** the foreground rule and the 10-minute limit of this requirement do not apply to that run, and the E2E stage's rules for it are unchanged

#### Scenario: Quick check written as longer than 10 minutes
- **GIVEN** a file with ``Quick check: `make lint FILES="<files>"` — 15 min``
- **WHEN** a `task-implementer` subagent's tests pass
- **THEN** it does not start the quick check
- **AND** it ends with a stop report that names `make lint FILES="<files>"` and its written duration of 15 minutes

### Requirement: The main agent handles a time-limit stop like a command stop
When a subagent stops because a command is written as longer than 10 minutes or its run reached the 10-minute limit, the main agent SHALL handle it like the stop for a command that does not work: it SHALL complete the independent groups first, then show the developer the command and the cut run, and suggest writing the command's duration or a narrower command. It SHALL NOT run the command itself in the background.

#### Scenario: Run cut at the limit
- **GIVEN** the subagent of group 2 reports that `make test FILE=api/tests/test_orders.py` reached the 10-minute limit, and group 4 does not depend on group 2
- **WHEN** the main agent handles the report
- **THEN** it completes group 4 through a subagent before it asks the developer
- **AND** it shows the developer the command and the end of the log file named in the stop report, and suggests writing the command's duration in `openspec/test-commands.md` or a narrower command
- **AND** it does not start `make test FILE=api/tests/test_orders.py` in the background

### Requirement: A subagent runs quality checks only through the quick check
A `task-implementer` subagent SHALL run no quality check (lint, types, build) other than the quick-check command. With it, the subagent SHALL run the check once at the end of its work, after its tests pass, plus the reruns after its fixes, on every file it created or changed that still exists, unfiltered. Without the command, or with no such file, it SHALL run no quality check. The project's full quality checks run in the end run.

#### Scenario: Group with a quick check
- **GIVEN** a file with ``Quick check: `npx eslint <files>` ``, and a group that changes `api/orders.ts` and `README.md`, creates `api/orders.test.ts` and deletes `api/legacy.ts`
- **WHEN** the group's tests pass
- **THEN** the subagent runs `npx eslint api/orders.ts api/orders.test.ts README.md` once
- **AND** it runs no other lint, type or build command

#### Scenario: Group without a quick check
- **GIVEN** a file without a `Quick check` item, in a project whose README names `make lint` and `make typecheck`
- **WHEN** a `task-implementer` subagent ends its group
- **THEN** it has run neither `make lint` nor `make typecheck` nor any other quality check

#### Scenario: No changed file left
- **GIVEN** a file with ``Quick check: `npx eslint <files>` ``, and a group whose only change is that it deletes `api/legacy.ts`
- **WHEN** the group's tests pass
- **THEN** the subagent runs no `npx eslint` command

#### Scenario: Fix subagent with a quick check
- **GIVEN** a file with ``Quick check: `npx eslint <files>` ``
- **WHEN** the subagent that fixes a failing test of the end run has changed `web/src/cart.ts` and its rerun passes
- **THEN** it runs `npx eslint web/src/cart.ts` once

#### Scenario: Result in the subagent's report
- **GIVEN** a file with ``Quick check: `npx eslint <files>` ``
- **WHEN** a `task-implementer` subagent ends its work without a stop
- **THEN** its report names the quick-check command it ran and its result

#### Scenario: Quick check command that does not start
- **GIVEN** a file with ``Quick check: `npx eslnt <files>` ``
- **WHEN** a `task-implementer` subagent runs it and the shell answers "command not found" before any file is checked
- **THEN** the subagent ends with a stop report with the command and its output, as for a test command that does not work
- **AND** the main agent shows the developer the command and that output, and `openspec/test-commands.md` is unchanged

#### Scenario: Full quality checks stay in the end run
- **GIVEN** a file with a `Quick check` item, in a project whose README names `make lint` and `make build`
- **WHEN** the main agent makes the end run of the change's own tests
- **THEN** it runs `make lint` and `make build` once, as the project's quality checks

### Requirement: A quick check fails only with a non-zero exit status
A quick check SHALL count as failed when its command exits with a non-zero status. Output of a run that exits with status 0, warnings included, SHALL NOT count as a failure, and the subagent SHALL NOT spend a fix attempt on it.

#### Scenario: Warnings with exit status 0
- **GIVEN** a file with ``Quick check: `npx eslint <files>` ``
- **WHEN** the quick check prints two warnings about `api/orders.ts` and exits with status 0
- **THEN** the quick check has passed, and the subagent makes no fix for the warnings

#### Scenario: Error with a non-zero exit status
- **GIVEN** a file with ``Quick check: `npx eslint <files>` ``
- **WHEN** the quick check prints one error about `api/orders.ts` and exits with status 1
- **THEN** the quick check has failed, and the subagent starts its first fix attempt for the quick check

### Requirement: A failing quick check has its own two fix attempts
A subagent SHALL fix a failing quick check within two fix attempts, counted apart from the fix attempts of its tests. After each fix it SHALL run its own test files once, each with the one-file command, then the quick check on the same files. A failing test in that run is a failing test, fixed within the test fix attempts. A check still failing after the second attempt SHALL end the work with a stop report of the kind "failing check".

#### Scenario: Quick check fixed at the first attempt
- **GIVEN** a file with ``One file: `make test FILE=<file>` `` and ``Quick check: `npx eslint <files>` ``, and a group that changed `api/orders.ts`, created `api/orders.test.ts` as its only test file and changed no other file
- **WHEN** the quick check fails with an error in `api/orders.ts` and the subagent fixes it
- **THEN** it runs `make test FILE=api/orders.test.ts` once and then `npx eslint api/orders.ts api/orders.test.ts`

#### Scenario: Separate attempt budget
- **GIVEN** a group whose test needed two fix attempts before it passed
- **WHEN** its quick check then fails
- **THEN** the subagent still makes up to two fix attempts for the quick check

#### Scenario: Test fails after a quick-check fix
- **GIVEN** a group whose test passed at the first run, and a quick-check fix in `api/orders.ts`
- **WHEN** the run of `api/orders.test.ts` after that fix fails
- **THEN** the subagent fixes the test failure within its two test fix attempts, which do not count against the quick-check attempts
- **AND** when the test still fails after the second test fix attempt, it ends with a stop report of the kind "failing test"

#### Scenario: Check still failing after two attempts
- **GIVEN** a quick check that still fails with an error in `api/orders.ts` after the second fix attempt, and group 4 does not depend on this group
- **WHEN** the subagent ends
- **THEN** its stop report has the kind "failing check" and names the command and the error
- **AND** the main agent completes group 4 through a subagent before it shows the error to the developer

### Requirement: Test output goes to a log file
Every test run and quality-check run of apply, by the main agent or a subagent, SHALL send its full output (standard output and standard error) to a new log file in the system temporary folder, outside the project folder, with a name no other run uses (for example the group or task and a timestamp). The agent SHALL read that file (its end, or the lines a search finds) and SHALL NOT pipe the run through `tail`, `head` or `grep`. E2E runs through the kit's E2E script do not change.

#### Scenario: One-file run with a log file
- **GIVEN** a file with ``One file: `make test FILE=<file>` ``
- **WHEN** a `task-implementer` subagent runs `api/tests/test_orders.py`
- **THEN** the command is `make test FILE=api/tests/test_orders.py` with its standard output and standard error redirected into a log file in the system temporary folder
- **AND** the subagent reads the log file and pipes the command into neither `tail`, `head` nor `grep`

#### Scenario: No log file in the project folder
- **WHEN** apply of a change has run the change's own test files and the quality checks
- **THEN** no log file of these runs lies under the project folder, ignored folders included

#### Scenario: Two parallel groups
- **GIVEN** the subagents of groups 2 and 3 run in parallel and each runs `api/tests/test_orders.py`
- **WHEN** both runs write their logs
- **THEN** the two runs write two different log files, and each subagent reads the log of its own run

#### Scenario: Full suite with its output in a log file inside a subagent
- **GIVEN** a file with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``
- **WHEN** an implementation subagent runs `make test > /tmp/sdd-g2-full-20261220T101500.log 2>&1`
- **THEN** the command is blocked

#### Scenario: Full suite with its output in a log file in the background
- **GIVEN** a file with ``Full suite: `make test` — 12 min``
- **WHEN** the main agent starts `make test > /tmp/sdd-full-20261220T101500.log 2>&1` in the background because the developer asked for the full suite
- **THEN** the command is not blocked

### Requirement: No rerun only to see the output
The agent SHALL NOT run a test command or a quality check again without an edit in between only to see more of its output; it SHALL read more of the same log file instead. A rerun without an edit after the environment was fixed, after the developer's answer to a stop or after a wait for a shared test resource is allowed.

#### Scenario: Failure without its details at the end of the log
- **WHEN** the end of the log of a failed run of `api/tests/test_orders.py` names one failing test but not its error message
- **THEN** the agent searches the same log file for that test's error message
- **AND** it does not run `api/tests/test_orders.py` again before it edits a file

#### Scenario: Rerun after the environment was fixed
- **GIVEN** a run of `api/tests/test_orders.py` that failed because the test database was not running, and an environment stop
- **WHEN** the developer has started the test database and the group goes on
- **THEN** `api/tests/test_orders.py` runs again although no file was edited

#### Scenario: Rerun after a wait for the shared test database
- **GIVEN** groups 2 and 3 run in parallel, both name `Shared: database`, the project's tests use one fixed test database, and group 3's run of `api/tests/test_cart.py` ended with a "database is locked" error while group 2's run held that database
- **WHEN** group 3 has waited until group 2's run ended
- **THEN** group 3 runs `api/tests/test_cart.py` again although no file was edited

#### Scenario: Rerun after the developer's answer to a stop
- **GIVEN** a group stopped because its test needed a seed file the developer had to provide, and the developer answered that the file is now in place
- **WHEN** the main agent hands the rest of the group to a new subagent with that answer
- **THEN** the subagent runs the group's failing test file again although no file of the project was edited by the agent

### Requirement: A rerun after a fix runs only what failed
Inside a `task-implementer` subagent the rerun after a fix SHALL run only the failing test files, each with the one-file command, and never the failed-only command, because parallel groups share the working folder and the test tool's last-run state. The main agent SHALL use the failed-only command only for its own reruns while no subagent runs, and not for its run after the end-run fix, which runs the failing test files with the one-file command.

#### Scenario: Rerun inside a subagent
- **GIVEN** a file with ``One file: `make test FILE=<file>` `` and ``Failed only: `make test-failed` ``, and a group whose own files `api/tests/test_orders.py` and `api/tests/test_cart.py` ran, with a failing test in `api/tests/test_orders.py` only
- **WHEN** the subagent has fixed the code
- **THEN** its rerun is `make test FILE=api/tests/test_orders.py` only

#### Scenario: Main agent after the end-run fix
- **GIVEN** a file with ``One file: `make test FILE=<file>` `` and ``Failed only: `make test-failed` ``, and an end run that reported a failing test in `web/src/cart.test.ts` only
- **WHEN** the fix subagent has ended its work
- **THEN** the main agent runs `make test FILE=web/src/cart.test.ts`, and not `make test-failed`

#### Scenario: Main agent reruns the full suite's failures
- **GIVEN** a file with ``Failed only: `make test-failed` ``, a full suite the developer asked for that reported two failing tests, and no subagent running
- **WHEN** the developer asks the main agent to run the failed tests again
- **THEN** the main agent runs `make test-failed`, in the background because it has no duration

#### Scenario: No failed-only run while a subagent runs
- **GIVEN** a file with ``Failed only: `make test-failed` ``, and the subagent of group 4 still running
- **WHEN** the main agent reruns the failing test file `api/tests/test_orders.py` of the collision check of groups 2 and 3
- **THEN** it runs `api/tests/test_orders.py` with the one-file command, and not `make test-failed`

### Requirement: The lighter test rules apply to every change
The rules on the quick check, the log file, the rerun after a fix and the foreground runs of a subagent SHALL apply to every change, whatever its kit version stamp: a change in flight follows them after the kit update.

#### Scenario: Change stamped 0.12.0 after the update
- **GIVEN** the installed kit and a change stamped `x-sdd-kit: 0.12.0`
- **WHEN** `openspec/protocols/testing.md` and the `task-implementer` definition in `.claude/agents/` are read
- **THEN** the rules on the quick check, the log file, the rerun after a fix and the foreground runs name no kit version
- **AND** no section keeps an earlier rule for older changes
