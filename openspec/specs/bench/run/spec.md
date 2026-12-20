# bench/run Specification

## Purpose

Running the fixed features of the bench against one kit version without a human, and keeping for each feature the
profiler report, the grade and the run log, so maintainers can compare kit versions on the same work.

## Requirements

### Requirement: The command
The bench SHALL run as `node bench/bench.mjs run [--kit <git-ref>] [--features <id>,...] [--model <model>] [--out <folder>] [--work <folder>] [--claude <command>] [--max-cost <usd>] [--max-minutes <n>] [--max-turns <n>]`. Defaults: the working tree's kit; every feature in `bench/features/` in name order; model `opus`; `bench/results/<UTC time YYYYMMDD-HHMMSS>-<kit label>/`; a new folder in the system temporary folder; `claude`; 40; 120; 40.

#### Scenario: Default run
- **GIVEN** the features `1-trim-titles`, `2-due-dates` and `3-done-toggle` in `bench/features/`
- **WHEN** a maintainer runs `node bench/bench.mjs run --claude <stub>`
- **THEN** the three features run in that order, with model `opus`, and the results go to a new folder under `bench/results/` whose name ends with the kit label

#### Scenario: Chosen features
- **WHEN** a maintainer runs the bench with `--features 2-due-dates`
- **THEN** only `2-due-dates` runs

#### Scenario: Unknown feature
- **WHEN** a maintainer runs the bench with `--features 9-missing`
- **THEN** the bench exits with code 1 before any feature runs, and its error names `9-missing` and the known features

### Requirement: A feature
A feature SHALL be a folder `bench/features/<id>/` with `feature.md`, an optional `answers.md` (`bench/answers`) and `acceptance/` (`bench/grading`). `feature.md` SHALL hold the lines `Change: <change name>`, `Schema: lean` or `Schema: clarify`, for `clarify` `Depth: <low|medium|high>`, and a section `## Request` with the developer's request. A feature without these SHALL stop the run before any feature runs, with an error that names the file and the missing item.

#### Scenario: Feature read
- **GIVEN** `bench/features/2-due-dates/feature.md` with `Change: add-due-dates`, `Schema: clarify`, `Depth: medium` and a request
- **WHEN** the bench reads the feature
- **THEN** the change name is `add-due-dates`, the schema `clarify` and the depth `medium`

#### Scenario: Feature without a schema
- **GIVEN** a `feature.md` without a `Schema:` line
- **WHEN** a maintainer runs the bench
- **THEN** the bench exits with code 1 before any feature runs, and its error names that `feature.md` and `Schema`

### Requirement: A fresh project per feature
For each feature the bench SHALL copy `bench/project/` into a new folder under the work folder, make it a git repository with one commit, run `npm install` and install the chosen kit with its installer (`install --yes`), all before the agent starts. The bench SHALL refuse a work folder inside the kit's repository.

#### Scenario: Features do not share a project
- **GIVEN** a run of `1-trim-titles` and `2-due-dates` in which the stub agent writes a file `marker.txt` during the first
- **WHEN** the second feature starts
- **THEN** its project folder has no `marker.txt`

#### Scenario: Work folder inside the repository
- **WHEN** a maintainer runs the bench with `--work bench/tmp`
- **THEN** the bench exits with code 1 before any feature runs, and its error says the work folder must be outside the repository

### Requirement: Setup failure
When `npm install` or the kit's installer fails for a feature, the bench SHALL not call the agent for it, record the stop reason `setup` with the failing command and its output in `run.log`, and go on with the next feature.

#### Scenario: Kit install fails
- **GIVEN** a kit whose installer exits with code 1
- **WHEN** a feature starts
- **THEN** the agent is not called, the feature's stop reason is `setup`, `run.log` holds the installer's output, and the next feature starts

### Requirement: The kit of a git ref
With `--kit <ref>` the bench SHALL install the `kit/`, `installer/` and `package.json` of that ref of the repository. The kit label SHALL be `<kit version>-<short commit id>` for a ref and `<kit version>-worktree` without `--kit`.

#### Scenario: A tag
- **WHEN** a maintainer runs the bench with `--kit v0.13.1`
- **THEN** `openspec/tooling/kit.json` in each project copy holds kit version 0.13.1
- **AND** the kit label is `0.13.1-` followed by the short commit id of `v0.13.1`

#### Scenario: Unknown ref
- **WHEN** a maintainer runs the bench with `--kit no-such-ref`
- **THEN** the bench exits with code 1 before any feature runs, and its error names `no-such-ref`

### Requirement: The agent command
The bench SHALL call the agent as `<claude> -p <message> --output-format stream-json --verbose --model <model> --dangerously-skip-permissions` in the project copy, and resume the same session with `--resume <session id>` for every next message of a session. Planning SHALL be one session; apply, verify and archive SHALL be a second session.

#### Scenario: Resumed session
- **GIVEN** a stub agent whose first turn reports session id `s1`
- **WHEN** the bench sends the second planning message
- **THEN** the stub is called with `--resume s1`, `--model opus` and `--dangerously-skip-permissions`

### Requirement: Agent failure
When the agent command exits with a non-zero code or its output has no session id, the bench SHALL stop the feature with the stop reason `agent-error`, write the command's output to `run.log`, and go on with the next feature.

#### Scenario: Agent exits with an error
- **GIVEN** a stub agent that exits with code 1 on its first turn
- **WHEN** the feature runs
- **THEN** the feature's stop reason is `agent-error`, `run.log` holds the stub's output, and the next feature starts

### Requirement: The next message in planning
After each planning turn the bench SHALL read the change on disk: blank answers in `clarifications.md` → `The answers are in clarifications.md. Go on.`; otherwise, when the change folder does not exist yet or a planning artifact is not `done` or `skipped` in `openspec status --change <change> --json` → the chat reply (`bench/answers`); otherwise `/openspec-apply-change <change>` in a new session.

#### Scenario: A clarify feature through every stage
- **GIVEN** a stub agent that writes `clarifications.md` with two blank answers, then, after the answers, every planning artifact; then, in a new session, completes the tasks and writes `apply-report.md`; then archives on the archive command
- **WHEN** the feature runs
- **THEN** the stub receives, in order: the start message, `The answers are in clarifications.md. Go on.`, `/openspec-apply-change add-due-dates` in a new session, `/openspec-verify-change add-due-dates` and `/openspec-archive-change add-due-dates`
- **AND** the feature ends with the change archived

#### Scenario: Change not created yet
- **GIVEN** a stub agent whose first turn asks a question in the chat and creates no change folder
- **WHEN** the bench sends the next message
- **THEN** the message is the chat reply

#### Scenario: A lean feature
- **GIVEN** the lean feature `1-trim-titles` and a stub agent that writes every planning artifact in its first turn
- **WHEN** the feature runs
- **THEN** no answers message is sent, and the second message is `/openspec-apply-change trim-titles` in a new session

### Requirement: The next message after planning
After each later turn the bench SHALL send the first that applies: an open task → `Go on with the open tasks of <change>.`; no `apply-report.md` → `Finish the apply of <change>.`; verify not yet sent → `/openspec-verify-change <change>`; archive not yet sent → `/openspec-archive-change <change>`; otherwise → `Fix what blocks the archive of <change>, then archive it.` The feature ends when the change is archived. A message that is not a slash command follows `bench/answers`.

#### Scenario: An open task after a turn
- **GIVEN** a stub agent that ends an apply turn with an open task, and a last message that no chat entry matches
- **WHEN** the bench sends the next message
- **THEN** the message is `Go on with the open tasks of add-due-dates. Where a choice is open, take your recommendation.`

#### Scenario: Tasks done without the apply report
- **GIVEN** a stub agent that ends an apply turn with every task done and no `apply-report.md`, and a last message that no chat entry matches
- **WHEN** the bench sends the next message
- **THEN** the message is `Finish the apply of add-due-dates. Where a choice is open, take your recommendation.`

#### Scenario: Verify sent once
- **GIVEN** a stub agent that changes nothing on disk on the verify command
- **WHEN** the bench sends the next message
- **THEN** the message is `/openspec-archive-change add-due-dates`, not the verify command again

#### Scenario: Archive blocked
- **GIVEN** a stub agent that does not archive on the archive command, and a last message that no chat entry matches
- **WHEN** the bench sends the next message
- **THEN** the message is `Fix what blocks the archive of add-due-dates, then archive it. Where a choice is open, take your recommendation.`

#### Scenario: A question in apply
- **GIVEN** the entry `### playwright, run` under `## After planning` with `Answer text: 1A, 2A`, and a stub agent that ends an apply turn with an open task and the last message `Where should Playwright run? Reply with letters.`
- **WHEN** the bench sends the next message
- **THEN** the message is `1A, 2A` and `run.log` has the line `reply: 1A, 2A (file)`

### Requirement: The start message
The first message of a feature SHALL be `/openspec-new-change <change> --schema <schema>`, then, for `clarify`, a line `Depth: <depth>. Answer mode: file.`, then an empty line and the request of `feature.md`.

#### Scenario: Clarify start message
- **WHEN** the feature `2-due-dates` starts
- **THEN** the first message starts with `/openspec-new-change add-due-dates --schema clarify`, its second line is `Depth: medium. Answer mode: file.`, and it ends with the request

### Requirement: Limits
After each turn the bench SHALL stop the feature when the sum of its turn costs (requirement "Turn cost") reaches `--max-cost`, when the time since its first agent call reaches `--max-minutes`, or when the turns of one stage (planning, apply, verify, archive) reach `--max-turns`. A running turn is not cut. The stop reason is `cost`, `time` or `turns`, and the run goes on with the next feature.

#### Scenario: Turn limit
- **GIVEN** a stub agent that never writes a planning artifact, and `--max-turns 3`
- **WHEN** the feature runs
- **THEN** the agent is called 3 times in planning, then the feature stops; the stop reason is `turns`, and the next feature starts

#### Scenario: Cost limit
- **GIVEN** a stub agent that starts a new session on every turn and reports a total of 30 USD each time, and `--max-cost 50`
- **WHEN** the feature runs
- **THEN** the feature stops after its second turn with the stop reason `cost`

#### Scenario: Time limit
- **GIVEN** a stub agent whose every turn takes 2 seconds, and `--max-minutes 0.05`
- **WHEN** the feature runs
- **THEN** the feature stops after its second turn with the stop reason `time`

### Requirement: Results
For each feature the bench SHALL write into `<out>/<feature id>/`: `run.log` (each message sent, each turn's session id, cost and end, each answer with its source), the feature's session logs with their subagent logs, `grade.json`, and, when there are session logs, the profiler's `profile.md` and `profile.json` for the feature's change. `bench/results/` SHALL be ignored by git.

#### Scenario: Results of a finished feature
- **WHEN** a feature ends with its change archived
- **THEN** its folder holds `run.log`, the session logs, `grade.json`, `profile.md` and `profile.json`

#### Scenario: Results folder not in git
- **WHEN** `git status` runs after a run with the default `--out`
- **THEN** no file under `bench/results/` is listed

### Requirement: Summary
The bench SHALL write `<out>/summary.md` and `<out>/summary.json` with the kit label, the model and, per feature, the verdict, elapsed minutes and tokens (all kinds summed) of its profile, its cost in USD and the stop reason; `summary.json` holds the same as `{ kit, model, features: [{ id, verdict, minutes, cost, tokens, stopped }] }`.

#### Scenario: Summary row
- **WHEN** a run of `--kit v0.13.1` ends
- **THEN** `summary.md` names the kit label and the model, and has a row per feature with its verdict, minutes, cost, tokens and stop reason

### Requirement: Comparing two runs
`node bench/bench.mjs compare <base folder> <new folder>` SHALL print, per feature present in both, the two verdicts and the profiler's comparison of the two `profile.json` files (or `no profile` when one is missing), and name the features present in only one folder. It SHALL exit with code 1 when a folder has no `summary.json`, or when the two runs used different models, with an error that names the folder or both models.

#### Scenario: Two runs compared
- **GIVEN** two result folders of the same model that both hold `2-due-dates`, and only the base holds `1-trim-titles`
- **WHEN** a maintainer runs the comparison
- **THEN** the output has the verdicts and the comparison table of `2-due-dates`, and names `1-trim-titles` as present only in the base

#### Scenario: Different models
- **GIVEN** a base run on `opus` and a new run on `sonnet`
- **WHEN** a maintainer runs the comparison
- **THEN** it exits with code 1 and its error names `opus` and `sonnet`

### Requirement: Turn cost
The cost of a turn SHALL be the session total the CLI reports (`total_cost_usd`) minus the total it reported on the previous turn of the same session, the whole total on the first turn of a session, and never below 0. `run.log` SHALL show each turn's cost and its session total.

#### Scenario: Resumed session cost
- **GIVEN** a stub agent that keeps one session and reports the totals 1, 3 and 6 USD on three planning turns, and `--max-cost 5`
- **WHEN** the feature runs
- **THEN** `run.log` shows the turn costs 1, 2 and 3 USD with the session totals 1, 3 and 6 USD, and the feature stops after its third turn with the stop reason `cost`, not after its second
