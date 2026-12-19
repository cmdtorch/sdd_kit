## MODIFIED Requirements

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
