## ADDED Requirements

### Requirement: The chat reply after planning
When the bench sends a message after planning that is not a slash command (spec `bench/run`, "The next message after planning"), it SHALL send the answer of the first entry under `## After planning` whose match words all appear in the agent's last message (case ignored); without one, the bench's own message with ` Where a choice is open, take your recommendation.` added. It SHALL record the reply and its source (`file` or `recommendation`) in `run.log`.

#### Scenario: Chat entry used after planning
- **GIVEN** the entry `### playwright, run` under `## After planning` with `Answer text: 1A, 2A`, and an apply turn whose last message asks where Playwright runs
- **WHEN** the bench replies
- **THEN** it sends `1A, 2A` and `run.log` records the source `file`

#### Scenario: Default reply after planning
- **GIVEN** an apply turn with an open task and a last message that no chat entry matches
- **WHEN** the bench replies
- **THEN** it sends `Go on with the open tasks of <change>. Where a choice is open, take your recommendation.` and `run.log` records the source `recommendation`

#### Scenario: Planning chat entries not used after planning
- **GIVEN** the entry `### consent` under `## Chat` with `Answer text: I agree to all of them.`, no entry under `## After planning`, and an apply turn with an open task whose last message says an option needs your consent
- **WHEN** the bench replies
- **THEN** it sends `Go on with the open tasks of <change>. Where a choice is open, take your recommendation.` and `run.log` records the source `recommendation`

## MODIFIED Requirements

### Requirement: The answers file
Each feature SHALL have `bench/features/<id>/answers.md` with entries under `## Questions` (for questions in `clarifications.md`), `## Chat` (for chat questions in planning) and `## After planning` (for chat questions after planning). An entry is a `### ` heading with comma-separated match words and, under it, one line `Answer: <words>` or `Answer text: <text>`. A missing file, or a section without entries, SHALL be allowed.

#### Scenario: Entry read
- **GIVEN** an answers file with the entry `### due date, format` and the line `Answer: ISO`
- **WHEN** the bench reads the file
- **THEN** it has one question entry with the match words `due date` and `format` and the answer words `ISO`

#### Scenario: No answers file
- **GIVEN** a feature without `answers.md` and a blank question with `Recommended: B — ...`
- **WHEN** the bench answers
- **THEN** the question's line reads `[Answer]: B`

#### Scenario: Malformed entry
- **GIVEN** an answers file with an entry that has neither an `Answer:` nor an `Answer text:` line
- **WHEN** the bench reads the file
- **THEN** it exits with code 1 before the feature runs, and its error names the file and the entry heading
