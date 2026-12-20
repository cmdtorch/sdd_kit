# Spec Delta

## MODIFIED Requirements

### Requirement: The part of a session that belongs to the change
For a change name, the profiler SHALL count only the spans of each session in which the change is the current change, and name each other change that is current between the start of the first and the end of the last of these spans, with its minutes. The elapsed time of a report is the sum of the counted spans of its sessions. No moment of a session counts for two changes.

#### Scenario: A session with two changes
- **GIVEN** a session whose tool calls name `other` at 09:00, `add-export` at 10:00 and 11:30, and `other` at 12:00 and 13:00
- **WHEN** the profiler runs for `add-export`
- **THEN** the session counts 2 h of elapsed time, from 10:00 to 12:00
- **AND** the report names no other change for that session

#### Scenario: Another change inside the part
- **GIVEN** a session whose tool calls name `add-export` at 10:00 and 11:00 and `other` at 10:30, and no change after 11:00
- **WHEN** the profiler runs for `add-export`
- **THEN** the session counts 30 min of elapsed time
- **AND** the report names `other` with 30.0 min for that session

#### Scenario: Two sessions at the same time
- **GIVEN** two sessions of the change `add-export`, each with a counted part of 60 minutes, both from 10:00 to 11:00
- **WHEN** the profiler runs
- **THEN** the elapsed time of the report is 120 minutes

#### Scenario: Two changes share a session
- **GIVEN** a session whose tool calls name `add-export` at 10:00 and 11:00 and `add-import` at 10:30 and 11:30, and no change after 11:30
- **WHEN** the profiler runs once for `add-export` and once for `add-import`
- **THEN** the elapsed time is 60 min for `add-export` and 30 min for `add-import`
- **AND** the two together are not more than the 90 minutes from 10:00 to 11:30

### Requirement: Subagent records count
The test and E2E runs, the waste, the top lists, the hook counts and the token totals of a report SHALL include the records of its subagents. The kinds of time SHALL be counted on the main session only; the test and E2E time of subagents is shown in its own lines, outside the kinds.

#### Scenario: Test run inside a subagent
- **GIVEN** a subagent that runs `npm test` for 3 minutes
- **WHEN** the profiler runs
- **THEN** the report counts one test run of 3 minutes

#### Scenario: Total tokens include subagents
- **GIVEN** a main session with 10 000 output tokens and its subagent with 4 000
- **WHEN** the profiler runs
- **THEN** the total output tokens are 14 000

### Requirement: Test and E2E runs
The profiler SHALL count a shell command as an E2E run when one of its commands executes `e2e-run.mjs` or `playwright test`, or a task-runner task named with `e2e`; otherwise as a test run when one executes a common test runner (`npm`, `pnpm` or `yarn` `test`, `node --test`, `pytest`, `vitest`, `jest`, `go test`, `cargo test`, also via `uv run`, `poetry run`, `npx` or `time`), a task-runner task named with `test`, or a `--test-command` prefix; and report each kind's count and time.

#### Scenario: E2E run
- **GIVEN** a shell command `node openspec/tooling/bin/e2e-run.mjs --change add-export` that takes 5 minutes
- **WHEN** the profiler runs
- **THEN** 5 minutes count as E2E runs and the E2E run count is 1

#### Scenario: Test run
- **GIVEN** a shell command `cd backend && pytest tests/test_export.py` that takes 2 minutes
- **WHEN** the profiler runs
- **THEN** 2 minutes count as test runs

#### Scenario: Package manager and wrapper runs
- **GIVEN** the shell commands `pnpm test`, `yarn test`, `npm --prefix web test`, `uv run pytest`, `npx vitest run`, `time npm test` and `/usr/bin/time -v node --test tests/a.test.mjs`
- **WHEN** the profiler runs
- **THEN** each counts as a test run

#### Scenario: A runner inside a loop or a condition
- **GIVEN** the shell commands `for f in a b; do node --test tests/$f.test.mjs; done`, `if true; then npm test; fi` and `! pytest`
- **WHEN** the profiler runs
- **THEN** each counts as a test run

#### Scenario: Playwright runs are E2E runs
- **GIVEN** the shell commands `npx playwright test`, `playwright test e2e/a.spec.ts`, `npm run test:e2e` and `mise run fe:e2e`, each taking 2 minutes
- **WHEN** the profiler runs
- **THEN** each counts as an E2E run, the E2E run count is 4 and 8 minutes count as E2E runs
- **AND** none of them counts as a test run

#### Scenario: A command that only names a runner
- **GIVEN** the shell commands `sed -n 1,60p openspec/tooling/bin/e2e-run.mjs` and `grep -rn pytest docs/`, and a command whose here-document text contains `npm test`
- **WHEN** the profiler runs
- **THEN** none of them counts as an E2E run or a test run

#### Scenario: Other command
- **GIVEN** a shell command `git status`
- **WHEN** the profiler runs
- **THEN** its time counts as tools

#### Scenario: Task runner test
- **GIVEN** the shell commands `mise run be:test apps/x/tests/a.py`, `make test` and `npm run test:unit`, and `mise run be:check`
- **WHEN** the profiler runs
- **THEN** the first three count as test runs and `mise run be:check` does not

#### Scenario: A project's own test command
- **GIVEN** the shell command `mise run fe:integration integration/a.spec.ts`
- **WHEN** the profiler runs with `--test-command "mise run fe:integration"`
- **THEN** it counts as a test run
- **AND** without that option it does not

### Requirement: Hooks
The profiler SHALL report per hook name its run count and run time, the tool calls it blocked, and for a stop hook the turns it kept going. A tool result whose text starts with `PreToolUse:<tool> hook error` or `PostToolUse:<tool> hook error` is a block of the hook of that name; a tool call counts as blocked once. The report SHALL list the blocks by hook name and message (the first line after `hook error: ` and the `[<command>]: ` part), with their count.

#### Scenario: Hook run time
- **GIVEN** two runs of the hook `PostToolUse:Write` of 1 200 ms and 800 ms
- **WHEN** the profiler runs
- **THEN** the report shows that hook with 2 runs and 2 seconds

#### Scenario: A blocked call
- **GIVEN** a tool call that a `PreToolUse` hook blocked
- **WHEN** the profiler runs
- **THEN** the report counts one blocked call for that hook

#### Scenario: A stop hook kept a turn going
- **GIVEN** a stop hook that blocked the end of a turn twice
- **WHEN** the profiler runs
- **THEN** the report counts two turns kept going for that hook

#### Scenario: A block seen in a tool result
- **GIVEN** a `Bash` call whose error result text is `PreToolUse:Bash hook error: [node "h/test-run-guard.mjs"]: sdd-kit test-run-guard: no duration` followed by a second line `Write the duration first`
- **WHEN** the profiler runs
- **THEN** the report counts one blocked call for the hook `PreToolUse:Bash`
- **AND** the hook blocks list shows `PreToolUse:Bash` with the message `sdd-kit test-run-guard: no duration` and the count 1
- **AND** neither output contains `Write the duration first`

#### Scenario: A PostToolUse error in a tool result
- **GIVEN** a `Write` call whose result text starts with `PostToolUse:Write hook error: [node h.mjs]: check failed`
- **WHEN** the profiler runs
- **THEN** the report counts one blocked call for the hook `PostToolUse:Write`

#### Scenario: One block recorded twice
- **GIVEN** a `Write` call blocked by a `PreToolUse` hook, recorded both as a hook blocking attachment with that call's tool-use id and as an error result starting `PreToolUse:Write hook error`
- **WHEN** the profiler runs
- **THEN** the report counts one blocked call for the hook `PreToolUse:Write`

#### Scenario: The same message twice
- **GIVEN** two `Bash` calls whose error results both start with `PreToolUse:Bash hook error: [node g.mjs]: tests need a duration`
- **WHEN** the profiler runs
- **THEN** the hook blocks list shows one row for `PreToolUse:Bash` with the message `tests need a duration` and the count 2

### Requirement: Stages
For a change name, the profiler SHALL split time and tokens into stages in this order, each starting at its first event after the previous stage started: questions (`clarifications.md` or `proposal.md` written), specs (a spec file written), tasks (`tasks.md` written), apply (`tasks.md` checked off, or a write outside the change after it exists), E2E (a run of `e2e-run.mjs`), verify, archive. Time before the first is `start`.

#### Scenario: Stage durations
- **GIVEN** a change whose `clarifications.md` is first written at 10:00, its first spec at 11:00, its `tasks.md` at 11:30, its first code edit at 12:00 and its archive at 14:00
- **WHEN** the profiler runs
- **THEN** the report shows questions 1 h, specs 30 min, tasks 30 min and apply 2 h

#### Scenario: Time before the first stage
- **GIVEN** a session part that starts at 09:40 and a `clarifications.md` first written at 10:00
- **WHEN** the profiler runs
- **THEN** the report shows `start` 20 min

#### Scenario: A stage that did not happen
- **GIVEN** a change with no E2E run
- **WHEN** the profiler runs
- **THEN** the report shows no E2E stage and the time stays in the stage before

#### Scenario: Events out of order
- **GIVEN** a change with an E2E run at 12:00, a first spec at 13:00 and `tasks.md` at 14:00
- **WHEN** the profiler runs
- **THEN** the E2E run at 12:00 starts no stage, and the E2E stage starts only at an E2E run after the apply stage started

#### Scenario: A Playwright run starts no stage
- **GIVEN** a change whose apply stage starts at 12:00, with `npx playwright test` at 13:00 and no run of `e2e-run.mjs`
- **WHEN** the profiler runs
- **THEN** the report shows no E2E stage
- **AND** the Playwright run counts as an E2E run of the apply stage

#### Scenario: Verify stage
- **GIVEN** a change whose `change-verifier` subagent is called at 15:00 and whose archive is at 15:20
- **WHEN** the profiler runs
- **THEN** the report shows verify 20 min

#### Scenario: What starts verify and archive
- **GIVEN** a change whose `openspec-verify-change` skill is called at 15:00, and whose `openspec-archive-change` skill is called at 15:30
- **WHEN** the profiler runs
- **THEN** the verify stage starts at 15:00 and the archive stage at 15:30
- **AND** without those skills, a `change-verifier` subagent call starts verify, and an `openspec archive` command or the first mention of the change's archived folder starts archive

### Requirement: What a report may contain
The Markdown report and the JSON result SHALL hold only numbers, times, tool names, file paths, hook names, session ids, subagent types and descriptions, the start of each shell command and the first line of each hook block message, at most 120 characters each and masked as a command. They SHALL hold no prompt, answer or file content.

#### Scenario: Prompt text left out
- **GIVEN** a human message `the client password is hunter2`
- **WHEN** the profiler runs
- **THEN** neither the Markdown report nor the JSON result contains `hunter2`

#### Scenario: Long command cut
- **GIVEN** a shell command of 300 characters
- **WHEN** the profiler runs
- **THEN** the report shows its first 120 characters followed by `…`

#### Scenario: Hook block message masked and cut
- **GIVEN** a hook block whose message line is 300 characters long and starts with `SDD_HUB_TOKEN=t0k3n`
- **WHEN** the profiler runs
- **THEN** both outputs show the message starting with `SDD_HUB_TOKEN=***`, cut to 120 characters followed by `…`
- **AND** neither output contains `t0k3n`

### Requirement: Output
The profiler SHALL print the Markdown report to the standard output. With `--out` it SHALL also write `report.md` and `profile.json` there, create the folder when missing and overwrite those two files. The JSON result SHALL carry the format version `2`, the change name, the kit version stamped in the change when found, the thresholds and every number of the report.

#### Scenario: Output folder
- **GIVEN** an output folder that does not exist
- **WHEN** the profiler runs with that folder
- **THEN** the folder holds `report.md` and `profile.json`
- **AND** `profile.json` holds the format version `2` and the change name

#### Scenario: Existing files overwritten
- **GIVEN** an output folder that holds a `report.md` from an earlier run of another change
- **WHEN** the profiler runs for `add-export` with that folder
- **THEN** `report.md` holds the report of `add-export`

#### Scenario: Kit version
- **GIVEN** a covered session in which the change's `.openspec.yaml` is read and holds `x-sdd-kit: 0.11.0`
- **WHEN** the profiler runs
- **THEN** the JSON result holds the kit version `0.11.0`

#### Scenario: Kit version not found
- **GIVEN** covered sessions in which no `.openspec.yaml` of the change is read, and a working folder without the change's `.openspec.yaml`
- **WHEN** the profiler runs
- **THEN** the JSON result holds `null` as the kit version

## ADDED Requirements

### Requirement: The current change
Inside a session, a main-session tool call that names exactly one change SHALL make it the current change; a call that names none or several keeps the current change. A mention of another change's archived folder does not name it here; the profiled change's own archived folder does. A span of the change ends where another change becomes current; its last span in a session ends at its last call that names it.

#### Scenario: Reading an archived change is not work on it
- **GIVEN** a session whose tool calls name `add-export` at 10:00, read `openspec/changes/archive/2026-12-01-other/design.md` at 10:10 and name `add-export` at 10:40
- **WHEN** the profiler runs for `add-export`
- **THEN** the session counts 40 min of elapsed time
- **AND** the report names no other change for that session

#### Scenario: A call naming two changes keeps the current one
- **GIVEN** a session whose tool calls name `add-export` at 10:00, run `ls openspec/changes/other openspec/changes/third` at 10:20 and name `add-export` at 10:40
- **WHEN** the profiler runs for `add-export`
- **THEN** the session counts 40 min of elapsed time

#### Scenario: Time after the last call is not counted
- **GIVEN** a session whose tool calls name `add-export` at 10:00 and 10:30, and that goes on without naming a change until 12:00
- **WHEN** the profiler runs for `add-export`
- **THEN** the session counts 30 min of elapsed time

#### Scenario: Subagent calls do not switch the change
- **GIVEN** a session whose main tool calls name `add-export` at 10:00 and 10:30, and whose subagent reads `openspec/changes/other/tasks.md` at 10:15
- **WHEN** the profiler runs for `add-export`
- **THEN** the session counts 30 min of elapsed time

### Requirement: Background runs
The profiler SHALL link a shell command started in the background to the task notification that carries its tool-use id. A background test or E2E run SHALL last from its call to that notification, in the kinds of time and in the run counts; without a linked notification it lasts from its call to its result.

#### Scenario: A background test run
- **GIVEN** a background `npm test` call at 10:00 whose result arrives at 10:00:01, an agent turn that ends at 10:01, and a task notification with that call's tool-use id at 10:06
- **WHEN** the profiler runs
- **THEN** 6 minutes count as test runs and none as background
- **AND** the report counts one test run of 6 minutes

#### Scenario: A background command that is not a run
- **GIVEN** a background `npm run build` call at 10:00, an agent turn that ends at 10:01, and a task notification with that call's tool-use id at 10:05
- **WHEN** the profiler runs
- **THEN** 4 minutes count as background

#### Scenario: A background run without its notification
- **GIVEN** a background `npm test` call at 10:00 whose result arrives 2 seconds later, and no task notification with its tool-use id
- **WHEN** the profiler runs
- **THEN** the report counts one test run of 2 seconds

### Requirement: Test time inside subagents
Beside the kinds of time and outside their sum, the report SHALL show the minutes of tests inside subagents and of E2E inside subagents: the moments of the counted part in which a subagent's test or E2E run runs and that the kinds do not give to test or E2E runs, each moment counted once, E2E before tests. It SHALL show the test and E2E time in all: these lines plus the `tests` and `e2e` kinds, with its percent of the elapsed time.

#### Scenario: Subagent test time on its own line
- **GIVEN** a counted part of 20 minutes that is one `Agent` call from 10:00 to 10:20, whose subagent runs `npm test` from 10:05 to 10:08
- **WHEN** the profiler runs
- **THEN** the kinds show subagents 20.0 min and test runs 0.0 min, and add up to 20 minutes
- **AND** the report shows tests inside subagents 3.0 min, and test and E2E time in all 3.0 min, 15 %

#### Scenario: Parallel subagents counted once
- **GIVEN** two `Agent` calls from 10:00 to 10:20 whose subagents both run `npm test` from 10:05 to 10:08
- **WHEN** the profiler runs
- **THEN** the report shows tests inside subagents 3.0 min
- **AND** the test and E2E runs count 2 test runs of 6.0 min in all

#### Scenario: A subagent E2E run
- **GIVEN** an `Agent` call from 10:00 to 10:20 whose subagent runs `npx playwright test` from 10:05 to 10:10
- **WHEN** the profiler runs
- **THEN** the report shows E2E inside subagents 5.0 min and tests inside subagents 0.0 min

### Requirement: Test time by stage
For a change name, the report SHALL show per stage the count of test runs and of E2E runs that start in it, subagent runs included, and the minutes of test and E2E time in all inside the stage with their percent of the stage's time.

#### Scenario: Test time of the apply stage
- **GIVEN** an apply stage of 120 minutes in which the main session runs `npm test` for 12 minutes, and a subagent runs `node --test tests/a.test.mjs` for 6 minutes inside an `Agent` call
- **WHEN** the profiler runs
- **THEN** the apply row of the test time by stage shows 2 test runs, 0 E2E runs and 18.0 min, 15 %

#### Scenario: A stage without runs
- **GIVEN** a specs stage with no test or E2E run
- **WHEN** the profiler runs
- **THEN** the specs row shows 0 test runs, 0 E2E runs and 0.0 min

### Requirement: Test runs by scope
The report SHALL have a section "Test runs" that counts the test and E2E runs, subagent runs included, with their minutes, by scope read from the path words of the run: `full suite` (no path word, or only `.` or `./...`), `one file` (one path word whose last segment has a file extension), `folder` (path words without one), `other` (any other mix). A path word contains `/` or has a file extension; option values are not path words.

#### Scenario: Runs by scope
- **GIVEN** the test runs `npm test` (4 minutes), `node --test tests/a.test.mjs` (1 minute), `pytest tests/unit/` (2 minutes) and `node --test tests/a.test.mjs tests/b.test.mjs` (1 minute)
- **WHEN** the profiler runs
- **THEN** the section shows for test runs: full suite 1 run 4.0 min, one file 1 run 1.0 min, folder 1 run 2.0 min, other 1 run 1.0 min

#### Scenario: Option values are not paths
- **GIVEN** the runs `node --import ./tests/helpers/isolate-tmp.mjs --test tests/a.test.mjs` and `npx playwright test --config e2e/playwright.config.ts`
- **WHEN** the profiler runs
- **THEN** the first counts as a test run of scope one file and the second as an E2E run of scope full suite

#### Scenario: Test names and package patterns
- **GIVEN** the runs `pytest tests/test_a.py::test_export` and `go test ./...`
- **WHEN** the profiler runs
- **THEN** the first counts as one file and the second as full suite

#### Scenario: A loop variable
- **GIVEN** the run `for f in tests/*.test.mjs; do node --test "$f"; done`
- **WHEN** the profiler runs
- **THEN** it counts as one test run of scope other

### Requirement: Reruns
The section "Test runs" SHALL count, per kind, in the order of each log apart (the main session and each subagent): reruns without a write (as the waste kind of repeated test runs), reruns after a failure (a run after a failed run of the same kind with a write between), and of these the narrowed ones (a narrower scope than the failed run: full suite, folder, one file). A failed run has an error result, or a notification with status `failed`.

#### Scenario: Rerun without a write
- **GIVEN** a session that runs `npm test` twice with no write between
- **WHEN** the profiler runs
- **THEN** the section counts 1 rerun without a write

#### Scenario: Narrowed rerun after a failure
- **GIVEN** a session in which `npm test` fails, `src/a.js` is edited, and `node --test tests/a.test.mjs` passes
- **WHEN** the profiler runs
- **THEN** the section counts 1 rerun after a failure, of which 1 narrowed

#### Scenario: Widened rerun after a failure
- **GIVEN** a session in which `node --test tests/a.test.mjs` fails, `src/a.js` is edited, and `npm test` runs
- **WHEN** the profiler runs
- **THEN** the section counts 1 rerun after a failure, of which 0 narrowed

#### Scenario: Logs are apart
- **GIVEN** a main session in which `npm test` fails, and then a subagent that edits `src/a.js` and runs `npm test`
- **WHEN** the profiler runs
- **THEN** the section counts 0 reruns after a failure

#### Scenario: A failed background run
- **GIVEN** a background `npm test` whose task notification has the status `failed`, then an edit of `src/a.js` and a run of `npm test`
- **WHEN** the profiler runs
- **THEN** the section counts 1 rerun after a failure

### Requirement: Red runs
The section "Test runs" SHALL count red runs: failed runs after at least one write since the run of the same kind before in the same log (or since the log's start), every one of them to a test file. A test file has a path segment `test`, `tests`, `spec`, `__tests__` or `e2e`, or a file name with the word `test` or `spec` (`a.test.mjs`, `test_a.py`, `a_test.go`, `a.spec.ts`).

#### Scenario: A red run
- **GIVEN** a session that writes `src/export.test.mjs` and then runs `node --test src/export.test.mjs`, which fails
- **WHEN** the profiler runs
- **THEN** the section counts 1 red run

#### Scenario: A failure after a code write is not red
- **GIVEN** a session that writes `tests/export.test.mjs` and edits `src/export.js`, then runs `node --test tests/export.test.mjs`, which fails
- **WHEN** the profiler runs
- **THEN** the section counts 0 red runs

#### Scenario: A passing run is not red
- **GIVEN** a session that writes `tests/export.test.mjs` and then runs `node --test tests/export.test.mjs`, which passes
- **WHEN** the profiler runs
- **THEN** the section counts 0 red runs

### Requirement: Kit version from the change folder
When no covered session shows the change's `x-sdd-kit`, the profiler SHALL read it from `openspec/changes/<name>/.openspec.yaml`, otherwise from `openspec/changes/archive/<date>-<name>/.openspec.yaml`, under the working folders recorded in the covered sessions, tried in session order. A value from a session log wins.

#### Scenario: Kit version from the active folder
- **GIVEN** covered sessions with the working folder `P` that read no `.openspec.yaml`, and the file `P/openspec/changes/add-export/.openspec.yaml` holding `x-sdd-kit: 0.12.0`
- **WHEN** the profiler runs for `add-export`
- **THEN** the JSON result holds the kit version `0.12.0`

#### Scenario: Kit version from the archived folder
- **GIVEN** covered sessions with the working folder `P` that read no `.openspec.yaml`, and only the file `P/openspec/changes/archive/2026-12-01-add-export/.openspec.yaml` holding `x-sdd-kit: 0.11.0`
- **WHEN** the profiler runs for `add-export`
- **THEN** the JSON result holds the kit version `0.11.0`

#### Scenario: The log wins
- **GIVEN** a covered session that reads the change's `.openspec.yaml` holding `x-sdd-kit: 0.11.0`, and the file on disk holding `x-sdd-kit: 0.12.0`
- **WHEN** the profiler runs for `add-export`
- **THEN** the JSON result holds the kit version `0.11.0`
