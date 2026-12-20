## ADDED Requirements

### Requirement: Turn cost
The cost of a turn SHALL be the session total the CLI reports (`total_cost_usd`) minus the total it reported on the previous turn of the same session, the whole total on the first turn of a session, and never below 0. `run.log` SHALL show each turn's cost and its session total.

#### Scenario: Resumed session cost
- **GIVEN** a stub agent that keeps one session and reports the totals 1, 3 and 6 USD on three planning turns, and `--max-cost 5`
- **WHEN** the feature runs
- **THEN** `run.log` shows the turn costs 1, 2 and 3 USD with the session totals 1, 3 and 6 USD, and the feature stops after its third turn with the stop reason `cost`, not after its second

## MODIFIED Requirements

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
