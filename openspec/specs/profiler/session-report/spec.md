# profiler/session-report Specification

## Purpose

A maintainers' tool that reads the Claude Code session logs of one change and reports where its time and tokens
went: stages, the kinds of time, subagents and waste, as a Markdown report and a JSON result.

## Requirements

### Requirement: The command
The profiler SHALL run as `node profiler/profile.mjs report` with the options `--change <name>`, `--logs <folder>`, `--break-after <minutes>`, `--test-command <prefix>` (repeatable) and `--out <folder>`, and session log files as arguments. It needs a change name, files, or both. It SHALL exit with code 0 after a report and with code 1 on an error, which names its cause. It is never installed into a project.

#### Scenario: Successful run
- **GIVEN** a logs folder with one session that touches the change `add-export`
- **WHEN** the profiler runs with `--change add-export --logs <that folder>`
- **THEN** it prints the report and exits with code 0

#### Scenario: Nothing to profile
- **WHEN** the profiler runs `report` without a change name and without files
- **THEN** it exits with code 1 and its error says that a change name or session files are needed

#### Scenario: Unknown option
- **WHEN** the profiler runs `report --change add-export --verbose`
- **THEN** it exits with code 1 and its error names `--verbose`

#### Scenario: Missing logs folder
- **WHEN** the profiler runs with `--logs` naming a folder that does not exist
- **THEN** it exits with code 1 and its error names that folder

#### Scenario: Not part of the installed kit
- **GIVEN** an empty project
- **WHEN** the kit is installed into it
- **THEN** the project has no `profiler/` folder and no file of the profiler

### Requirement: Sessions of a change
Given a change name, the profiler SHALL cover every main session log in the logs folder with a tool call whose input names the change: its folder, active (`openspec/changes/<name>`) or archived (`openspec/changes/archive/<date>-<name>`), followed by `/`, a quote, a space or the end, or a `--change <name>` argument. The logs folder is `$CLAUDE_CONFIG_DIR/projects`, otherwise `~/.claude/projects`, or `--logs`.

#### Scenario: Sessions found by the change name
- **GIVEN** a logs folder with three sessions: two edit files under `openspec/changes/add-export/`, one only under `openspec/changes/other/`
- **WHEN** the profiler runs for the change `add-export`
- **THEN** the report covers the two sessions and names their session ids
- **AND** the third session is not counted

#### Scenario: Archived folder counts
- **GIVEN** a session that reads `openspec/changes/archive/2026-12-01-add-export/tasks.md`
- **WHEN** the profiler runs for the change `add-export`
- **THEN** the session is covered

#### Scenario: A command with the change name
- **GIVEN** a session whose only mention of the change is the shell command `openspec status --change add-export --json`
- **WHEN** the profiler runs for the change `add-export`
- **THEN** the session is covered

#### Scenario: A longer change name is not a match
- **GIVEN** a session that only edits files under `openspec/changes/add-export-v2/`
- **WHEN** the profiler runs for the change `add-export`
- **THEN** the session is not covered

#### Scenario: Text written into a file is not a mention
- **GIVEN** a session that writes a file whose text contains `openspec/changes/add-export/`, and touches no other path or command of that change
- **WHEN** the profiler runs for the change `add-export`
- **THEN** the session is not covered

#### Scenario: No session found
- **GIVEN** a logs folder in which no session touches the change `missing-change`
- **WHEN** the profiler runs for `missing-change`
- **THEN** it exits with code 1
- **AND** its error names the change and the logs folder it searched

#### Scenario: Default logs folder
- **GIVEN** `CLAUDE_CONFIG_DIR` set to a folder whose `projects` sub-folder holds a session of the change `add-export`
- **WHEN** the profiler runs for `add-export` without `--logs`
- **THEN** the report covers that session

#### Scenario: Project folders as symbolic links
- **GIVEN** a logs folder whose only entry is a symbolic link to a project folder holding a session of the change `add-export`
- **WHEN** the profiler runs for `add-export` with that logs folder
- **THEN** the report covers that session

### Requirement: Named session files
The profiler SHALL accept session log files as arguments. Without a change name it SHALL cover each whole file, show no stages and no other changes, and write no change name into the JSON result. With a change name it SHALL search only those files, as for a logs folder.

#### Scenario: Two named files
- **WHEN** the profiler runs with two session log files and no change name
- **THEN** the report covers both sessions from their first to their last record
- **AND** the report shows no stages
- **AND** the JSON result holds `null` as the change name

#### Scenario: Files and a change name
- **GIVEN** two session log files, of which only the first touches the change `add-export`
- **WHEN** the profiler runs with both files and `--change add-export`
- **THEN** the report covers only the first session

#### Scenario: Unreadable named file
- **WHEN** a named file does not exist
- **THEN** the profiler exits with code 1 and its error names that file

### Requirement: The part of a session that belongs to the change
For a change name, the profiler SHALL count only the part of each session from the first to the last record that touches the change, and name the other changes touched inside that part. The elapsed time of a report is the sum of the counted parts of its sessions.

#### Scenario: A session with two changes
- **GIVEN** a session that works on `other` from 09:00 to 10:00, on `add-export` from 10:00 to 11:30, and on `other` again after 12:00
- **WHEN** the profiler runs for `add-export`
- **THEN** the session counts 1 h 30 min of elapsed time
- **AND** the report names no other change for that session

#### Scenario: Another change inside the part
- **GIVEN** a session that touches `add-export` at 10:00 and 11:00 and `other` at 10:30
- **WHEN** the profiler runs for `add-export`
- **THEN** the report names `other` as also touched in that session

#### Scenario: Two sessions at the same time
- **GIVEN** two sessions of the change `add-export`, each with a counted part of 60 minutes, both from 10:00 to 11:00
- **WHEN** the profiler runs
- **THEN** the elapsed time of the report is 120 minutes

### Requirement: Subagents
The profiler SHALL include the subagent logs of every covered session that start inside its counted part, and report per subagent: its type, its description, its duration, its context at the first and at the last model call, and its tokens by kind. The context of a model call is its fresh input, cache read and cache write tokens together.

#### Scenario: Subagent reported
- **GIVEN** a covered session with one subagent of type `task-implementer` and description `Group 2: export`, whose first model call has a context of 21 000 tokens and its last one 140 000 tokens
- **WHEN** the profiler runs
- **THEN** the report lists that subagent with type `task-implementer`, description `Group 2: export`, starting context 21 000 and final context 140 000

#### Scenario: Subagent without its description file
- **GIVEN** a subagent log without its description file
- **WHEN** the profiler runs
- **THEN** the subagent is listed with type `unknown` and its tokens and duration are still counted

### Requirement: Subagent records count
The test and E2E runs, the waste, the top lists, the hook counts and the token totals of a report SHALL include the records of its subagents. The kinds of time SHALL be counted on the main session only.

#### Scenario: Test run inside a subagent
- **GIVEN** a subagent that runs `npm test` for 3 minutes
- **WHEN** the profiler runs
- **THEN** the report counts one test run of 3 minutes

#### Scenario: Total tokens include subagents
- **GIVEN** a main session with 10 000 output tokens and its subagent with 4 000
- **WHEN** the profiler runs
- **THEN** the total output tokens are 14 000

### Requirement: Kinds of time
The profiler SHALL give every moment of a counted part one kind of time, so the kinds add up to its elapsed time. Where intervals overlap, the first kind in this order wins: subagents, E2E runs, test runs, hooks, tools, API retries, model, background, waiting for a human, break; a moment in none of them is `other`.

#### Scenario: Parts add up
- **GIVEN** a covered session part of 60 minutes
- **WHEN** the profiler runs
- **THEN** the minutes of all kinds of time, `other` included, add up to 60

#### Scenario: A tool call
- **GIVEN** a `Read` call whose result arrives 4 seconds after the call
- **WHEN** the profiler runs
- **THEN** those 4 seconds count as tools

#### Scenario: Two parallel tool calls
- **GIVEN** two `Read` calls made at the same moment, whose results arrive after 10 and after 4 seconds
- **WHEN** the profiler runs
- **THEN** 10 seconds count as tools

#### Scenario: A subagent call
- **GIVEN** an `Agent` call whose result arrives 12 minutes after the call
- **WHEN** the profiler runs
- **THEN** those 12 minutes count as subagents, not as tools

#### Scenario: Model time
- **GIVEN** a tool result at 10:00:00 and the last record of the next model call at 10:00:40, with nothing between them
- **WHEN** the profiler runs
- **THEN** 40 seconds count as model

#### Scenario: Hook time
- **GIVEN** a hook record with a duration of 3 000 ms
- **WHEN** the profiler runs
- **THEN** 3 seconds ending at that record count as hooks

#### Scenario: Failed API request
- **GIVEN** an API error record with a retry after 30 seconds
- **WHEN** the profiler runs
- **THEN** 30 seconds count as API retries

#### Scenario: Waiting for background work
- **GIVEN** an agent turn that ends at 10:00 and a task notification at 10:25, with no human message between them
- **WHEN** the profiler runs
- **THEN** 25 minutes count as background, not as other

### Requirement: Test and E2E runs
The profiler SHALL count a shell command as an E2E run when one of its commands executes `e2e-run.mjs`, otherwise as a test run when one executes a common test runner (`npm`, `pnpm` or `yarn` `test`, `node --test`, `pytest`, `vitest`, `jest`, `playwright test`, `go test`, `cargo test`, also via `uv run` or `poetry run`), a task-runner task named with `test`, or a `--test-command` prefix; and report each kind's count and time.

#### Scenario: E2E run
- **GIVEN** a shell command `node openspec/tooling/bin/e2e-run.mjs --change add-export` that takes 5 minutes
- **WHEN** the profiler runs
- **THEN** 5 minutes count as E2E runs and the E2E run count is 1

#### Scenario: Test run
- **GIVEN** a shell command `cd backend && pytest tests/test_export.py` that takes 2 minutes
- **WHEN** the profiler runs
- **THEN** 2 minutes count as test runs

#### Scenario: Package manager and wrapper runs
- **GIVEN** the shell commands `pnpm test`, `yarn test`, `npm --prefix web test` and `uv run pytest`
- **WHEN** the profiler runs
- **THEN** each counts as a test run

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

### Requirement: Waiting for a human and breaks
The pause from the end of the agent's turn to the next human message, and the time from a question tool call (`AskUserQuestion`) to its answer, SHALL count as waiting for a human when it is at most the break threshold, and as a break as a whole when it is longer. The threshold is 30 minutes, or `--break-after`; the report names it. Text inserted by the tool or a hook, not typed by a human, is not a human message.

#### Scenario: Short pause
- **GIVEN** a human message 12 minutes after the agent's last answer
- **WHEN** the profiler runs with the default threshold
- **THEN** 12 minutes count as waiting for a human

#### Scenario: Pause of exactly the threshold
- **GIVEN** a human message 30 minutes after the agent's last answer
- **WHEN** the profiler runs with the default threshold
- **THEN** 30 minutes count as waiting for a human

#### Scenario: Long pause
- **GIVEN** a human message 9 hours after the agent's last answer
- **WHEN** the profiler runs with the default threshold
- **THEN** 9 hours count as a break and nothing as waiting for a human

#### Scenario: Changed threshold
- **GIVEN** a human message 45 minutes after the agent's last answer
- **WHEN** the profiler runs with `--break-after 60`
- **THEN** 45 minutes count as waiting for a human
- **AND** the report says the threshold is 60 minutes

#### Scenario: Invalid threshold
- **WHEN** the profiler runs with `--break-after 0` or `--break-after soon`
- **THEN** it exits with code 1 and its error names `--break-after`

#### Scenario: Inserted text is not a human
- **GIVEN** a user record marked as inserted, or starting with `Stop hook feedback:`, 20 minutes after the agent's last answer
- **WHEN** the profiler runs
- **THEN** it does not end a pause as a human message

#### Scenario: A question through the question tool
- **GIVEN** an `AskUserQuestion` call answered 10 minutes later, and another one answered 3 days later
- **WHEN** the profiler runs with the default threshold
- **THEN** 10 minutes count as waiting for a human and 3 days as a break
- **AND** neither counts as tools

### Requirement: Hooks
The profiler SHALL report per hook name its run count and run time, the tool calls it blocked, and for a stop hook the turns it kept going.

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

### Requirement: Tokens
The profiler SHALL count tokens by kind (fresh input, cache read, cache write, output) per session, per subagent, per stage and in total, counting each model call once even when its log splits it over several records. It SHALL show no money.

#### Scenario: Split model call counted once
- **GIVEN** a model call logged as three records with the same message id and output tokens 900
- **WHEN** the profiler runs
- **THEN** the output tokens of that call count 900, not 2 700

### Requirement: Stages
For a change name, the profiler SHALL split time and tokens into stages in this order, each starting at its first event after the previous stage started: questions (`clarifications.md` or `proposal.md` written), specs (a spec file written), tasks (`tasks.md` written), apply (`tasks.md` checked off, or a write outside the change after it exists), E2E (an E2E run), verify, archive. Time before the first is `start`.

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

#### Scenario: Verify stage
- **GIVEN** a change whose `change-verifier` subagent is called at 15:00 and whose archive is at 15:20
- **WHEN** the profiler runs
- **THEN** the report shows verify 20 min

#### Scenario: What starts verify and archive
- **GIVEN** a change whose `openspec-verify-change` skill is called at 15:00, and whose `openspec-archive-change` skill is called at 15:30
- **WHEN** the profiler runs
- **THEN** the verify stage starts at 15:00 and the archive stage at 15:30
- **AND** without those skills, a `change-verifier` subagent call starts verify, and an `openspec archive` command or the first mention of the change's archived folder starts archive

### Requirement: Waste
The profiler SHALL report each kind of waste with its count, its cost and up to ten examples: repeated reads of an unchanged file, repeated test runs without a write between, failed tool calls, commands cut by the 10-minute limit, small subagent tasks with a large context, slow model calls with little output, and large context growth from one tool result. The report SHALL name each threshold.

#### Scenario: Repeated read
- **GIVEN** a session that reads `docs/a.md` twice with no write to it in between, and the context grows by 3 000 tokens after the second read
- **WHEN** the profiler runs
- **THEN** the report counts one repeated read, names `docs/a.md` and gives a cost of 3 000 tokens

#### Scenario: What counts as a write
- **GIVEN** a session that reads `docs/a.md`, runs `sed -i s/a/b/ docs/a.md`, then reads `docs/a.md` again
- **WHEN** the profiler runs
- **THEN** one repeated read is counted, because only a `Write`, `Edit`, `MultiEdit` or `NotebookEdit` call counts as a write

#### Scenario: Another range of a file is not a repeat
- **GIVEN** a session that reads lines 1–100 of `docs/a.md` and then lines 101–200
- **WHEN** the profiler runs
- **THEN** no repeated read is counted

#### Scenario: Read after a change is not waste
- **GIVEN** a session that reads `docs/a.md`, edits it, then reads it again
- **WHEN** the profiler runs
- **THEN** no repeated read is counted for `docs/a.md`

#### Scenario: Repeated test run
- **GIVEN** a session that runs `npm test` twice with no file write in between, the second run taking 4 minutes
- **WHEN** the profiler runs
- **THEN** the report counts one repeated test run with a cost of 4 minutes

#### Scenario: Different test commands are not a repeat
- **GIVEN** a session that runs `npm test` and then `node --test tests/a.test.mjs` with no file write in between
- **WHEN** the profiler runs
- **THEN** no repeated test run is counted

#### Scenario: A write between runs resets
- **GIVEN** a session that runs `npm test`, edits `src/a.js`, then runs `npm test` again
- **WHEN** the profiler runs
- **THEN** no repeated test run is counted

#### Scenario: Failed tool call
- **GIVEN** a tool result marked as an error, 6 seconds after its call
- **WHEN** the profiler runs
- **THEN** the report counts one failed tool call, names its tool and gives a cost of 6 seconds

#### Scenario: Command cut by the limit
- **GIVEN** a shell command whose result is an error that contains `timed out`
- **WHEN** the profiler runs
- **THEN** the report counts one command cut by the limit, with its time as its cost

#### Scenario: Small task with a large context
- **GIVEN** a subagent whose model calls write 800 output tokens in all, starts with a context of 45 000 tokens and uses 120 000 tokens in all
- **WHEN** the profiler runs
- **THEN** the report lists it as a small task with a large context with a cost of 120 000 tokens
- **AND** the report names the thresholds: under 2 000 output tokens and a starting context over 30 000 tokens

#### Scenario: Slow call with little output
- **GIVEN** a model call that takes 3 minutes and writes 150 output tokens
- **WHEN** the profiler runs
- **THEN** the report lists it with a cost of 3 minutes, and names the thresholds over 2 minutes and under 200 output tokens

#### Scenario: Large context growth
- **GIVEN** a tool result after which the context of the next model call is 25 000 tokens larger
- **WHEN** the profiler runs
- **THEN** the report lists that tool call with a cost of 25 000 tokens, and names the threshold over 20 000 tokens

### Requirement: The most expensive places
The profiler SHALL list the ten tool calls or subagents with the longest time, and the ten subagents or tool calls with the most tokens (a subagent's total tokens, a tool call's context growth), each with its session, its stage and the start of its command or its description.

#### Scenario: Top list by time
- **GIVEN** a change with 30 tool calls
- **WHEN** the profiler runs
- **THEN** the report lists the ten longest, longest first

#### Scenario: Top list by tokens
- **GIVEN** a subagent of 300 000 tokens and a tool call that grew the context by 40 000 tokens
- **WHEN** the profiler runs
- **THEN** the token list shows the subagent first and the tool call after it

### Requirement: What a report may contain
The Markdown report and the JSON result SHALL hold only numbers, times, tool names, file paths, hook names, session ids, subagent types and descriptions and the start of each shell command, at most 120 characters. They SHALL hold no prompt, answer or file content.

#### Scenario: Prompt text left out
- **GIVEN** a human message `the client password is hunter2`
- **WHEN** the profiler runs
- **THEN** neither the Markdown report nor the JSON result contains `hunter2`

#### Scenario: Long command cut
- **GIVEN** a shell command of 300 characters
- **WHEN** the profiler runs
- **THEN** the report shows its first 120 characters followed by `…`

### Requirement: Secrets masked
In every command it shows, in both outputs, the profiler SHALL mask before it cuts the command, replacing with `***`: the value after `Bearer ` or `Authorization:`; the value of an option, variable or header whose name contains `token`, `secret`, `password`, `passwd` or `key` (any case); a password in a URL or after `-u user:`; and values that start with `sk-`, `ghp_`, `gho_`, `github_pat_`, `xoxb-`, `xoxp-` or `AKIA`.

#### Scenario: Bearer header
- **GIVEN** a shell command `curl -H "Authorization: Bearer abc123def456" https://x`
- **WHEN** the profiler runs
- **THEN** both outputs show `***` in place of `abc123def456`

#### Scenario: Named variable and option
- **GIVEN** the shell commands `SDD_HUB_TOKEN=t0k3n node a.mjs` and `mysql --password=pa55 db`
- **WHEN** the profiler runs
- **THEN** both outputs show `SDD_HUB_TOKEN=***` and `--password=***`

#### Scenario: Key header and user password
- **GIVEN** the shell commands `curl -H "x-api-key: abc777" https://x` and `curl -u user:s3cr3t https://x`
- **WHEN** the profiler runs
- **THEN** both outputs show `x-api-key: ***` and `-u user:***`, and neither `abc777` nor `s3cr3t`

#### Scenario: Password in a URL
- **GIVEN** a shell command `git clone https://user:pa55w0rd@example.com/r.git`
- **WHEN** the profiler runs
- **THEN** both outputs show `https://user:***@example.com/r.git`

#### Scenario: Secret at the cut
- **GIVEN** a shell command of 200 characters whose characters 110 to 130 are the password of `https://user:<password>@example.com`
- **WHEN** the profiler runs
- **THEN** no character of that password is in either output

#### Scenario: Known key prefix
- **GIVEN** a shell command `echo ghp_A1b2C3d4E5f6`
- **WHEN** the profiler runs
- **THEN** both outputs show `echo ***`

### Requirement: Unrecognised records
The profiler SHALL skip records it cannot parse or does not know, and report their number and their share of all records.

#### Scenario: Broken line
- **GIVEN** a session log with one line that is not valid JSON among 99 valid records
- **WHEN** the profiler runs
- **THEN** it does not fail
- **AND** the report says 1 of 100 records was not recognised

### Requirement: Output
The profiler SHALL print the Markdown report to the standard output. With `--out` it SHALL also write `report.md` and `profile.json` there, create the folder when missing and overwrite those two files. The JSON result SHALL carry the format version `1`, the change name, the kit version stamped in the change when found, the thresholds and every number of the report.

#### Scenario: Output folder
- **GIVEN** an output folder that does not exist
- **WHEN** the profiler runs with that folder
- **THEN** the folder holds `report.md` and `profile.json`
- **AND** `profile.json` holds the format version `1` and the change name

#### Scenario: Existing files overwritten
- **GIVEN** an output folder that holds a `report.md` from an earlier run of another change
- **WHEN** the profiler runs for `add-export` with that folder
- **THEN** `report.md` holds the report of `add-export`

#### Scenario: Kit version
- **GIVEN** a covered session in which the change's `.openspec.yaml` is read and holds `x-sdd-kit: 0.11.0`
- **WHEN** the profiler runs
- **THEN** the JSON result holds the kit version `0.11.0`

#### Scenario: Kit version not found
- **GIVEN** covered sessions in which no `.openspec.yaml` of the change is read
- **WHEN** the profiler runs
- **THEN** the JSON result holds `null` as the kit version
