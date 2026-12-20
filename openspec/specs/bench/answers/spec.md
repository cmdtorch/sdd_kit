# bench/answers Specification

## Purpose

Answering the questions the kit asks during a bench run, in place of the developer, the same way on every run, so
two runs of the bench can be compared.

## Requirements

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

### Requirement: Answering a question in the file
A blank `[Answer]:` in `clarifications.md` SHALL take the first `## Questions` entry whose match words all appear in the question title. `Answer:` writes the letter of the first option holding every answer word, or, when the title holds `(select all that apply)`, the letters of all such options joined by `, `. `Answer text:` writes `X` and the text on the next line. A word matches as a part of the text, ignoring case; nothing else in the file changes.

#### Scenario: Option chosen by its words
- **GIVEN** the question `### Q3. Which format does the due date use?` with options `A. Local date`, `B. ISO 8601 date (YYYY-MM-DD)`, `X. Other (please specify)` and the entry `### due date, format` with `Answer: ISO`
- **WHEN** the bench answers
- **THEN** the question's line reads `[Answer]: B`

#### Scenario: Free text
- **GIVEN** a question that the entry `### overdue, colour` matches, with `Answer text: dark red`
- **WHEN** the bench answers
- **THEN** the question's line reads `[Answer]: X` and the next line reads `dark red`

#### Scenario: Multi-select question
- **GIVEN** the question `### Q4. Which fields can be filtered? (select all that apply)` with options `A. Due date`, `B. Title`, `C. Done date`, and an entry with `Answer: date` matching it
- **WHEN** the bench answers
- **THEN** the question's line reads `[Answer]: A, C`

### Requirement: A question with no entry
A blank question that no entry matches, or whose answer words match no option, SHALL get the letters of its `Recommended:` line; without one, the first option. Every answer SHALL be written to `run.log` with the question title, the letters and its source: `file`, `recommendation` or `first option`.

#### Scenario: Recommendation used
- **GIVEN** a blank question with `Recommended: C — ...` and no matching entry
- **WHEN** the bench answers
- **THEN** the question's line reads `[Answer]: C` and `run.log` records the source `recommendation`

#### Scenario: First option used
- **GIVEN** a blank question with options A to D, no recommendation and no matching entry
- **WHEN** the bench answers
- **THEN** the question's line reads `[Answer]: A` and `run.log` records the source `first option`

### Requirement: The chat reply
When a turn ends with a planning artifact missing and no blank answer in `clarifications.md`, the bench SHALL send the answer of the first entry under `## Chat` whose match words all appear in the agent's last message (case ignored); without one, the message `Use your recommendation and go on.`. It SHALL record the reply and its source in `run.log`.

#### Scenario: Chat entry used
- **GIVEN** the entry `### mockups` under `## Chat` with `Answer text: No mockups.` and an agent message that asks whether the change has UI mockups
- **WHEN** the bench replies
- **THEN** it sends `No mockups.` and `run.log` records the source `file`

#### Scenario: Default chat reply
- **GIVEN** an agent message that no chat entry matches
- **WHEN** the bench replies
- **THEN** it sends `Use your recommendation and go on.` and `run.log` records the source `recommendation`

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
