# hub/answers Specification

## Purpose

Defines how client answers given in the Hub come back into clarifications.md: the notice of new answers, the pull with its client mark, the three-way conflict rule and what the agent does after a pull.

## Requirements

### Requirement: The agent is told about new client answers
At session start and before each developer message the kit SHALL ask the Hub whether the project has client answers not pulled yet, and when it has, SHALL tell the agent which changes have them, with the question numbers, and that it should pull them. Changes that are not active in this checkout SHALL be left out. With nothing left, the agent SHALL get no message. The hook SHALL NOT write into any file.

#### Scenario: New answers before a message
- **GIVEN** the client answered questions 3 and 5 of `add-export` and they were not pulled
- **WHEN** the developer sends a message
- **THEN** the agent gets a notice naming `add-export` with Q3 and Q5 and telling it to pull the answers

#### Scenario: No new answers
- **GIVEN** every client answer of the project was pulled
- **WHEN** a session starts
- **THEN** the agent gets no Hub notice

#### Scenario: Answers of an archived change
- **GIVEN** the Hub has an unpulled answer of the change `add-export`, which is archived in the repository
- **WHEN** the developer sends a message
- **THEN** the notice does not name `add-export`

#### Scenario: Answers of a change on another branch
- **GIVEN** the Hub has an unpulled answer of `add-import`, which has no folder in this checkout
- **WHEN** a session starts
- **THEN** the notice does not name `add-import`

### Requirement: The pull writes client answers into clarifications.md
The pull SHALL write each client answer of the change into the `[Answer]:` tag of its question, followed by ` (client)`, in the kit's answer syntax (`B`, `A, C`, `X — <text>`, `B — <note>`), line breaks of the client's text replaced by spaces, and mark it as pulled in the Hub with the value written. It SHALL return the questions written and every question not written with the reason, never the content of a file.

#### Scenario: Single choice
- **GIVEN** question 3 of `add-export` has a blank answer and the client chose B
- **WHEN** the agent pulls the answers of `add-export`
- **THEN** the line reads `[Answer]: B (client)`, the result lists Q3 as written, and the Hub records Q3 as pulled

#### Scenario: Choice with a note
- **GIVEN** the client chose B and wrote the note "только за текущий год" for question 4
- **WHEN** the answers are pulled
- **THEN** the line reads `[Answer]: B — только за текущий год (client)`

#### Scenario: Other with text
- **GIVEN** the client chose Other on question 6 and wrote "по согласованию с бухгалтерией"
- **WHEN** the answers are pulled
- **THEN** the line reads `[Answer]: X — по согласованию с бухгалтерией (client)`

#### Scenario: Several choices
- **GIVEN** question 7 allows several answers and the client chose A and C
- **WHEN** the answers are pulled
- **THEN** the line reads `[Answer]: A, C (client)`

#### Scenario: Text with a line break
- **GIVEN** the client chose Other on question 6 and wrote two lines, "по согласованию" and "с бухгалтерией"
- **WHEN** the answers are pulled
- **THEN** the line reads `[Answer]: X — по согласованию с бухгалтерией (client)`

#### Scenario: Nothing new
- **GIVEN** every client answer of `add-export` was pulled
- **WHEN** the agent pulls the answers of `add-export`
- **THEN** the result says there are no new client answers, and `clarifications.md` is unchanged

#### Scenario: Letter that is not an option
- **GIVEN** the Hub returns the letter F for question 3, whose options are A, B, C and X
- **WHEN** the answers are pulled
- **THEN** question 3 is not written, the result names it as invalid, and it stays unpulled in the Hub

#### Scenario: Question no longer in the file
- **GIVEN** the client answered question 9, which is no longer in `clarifications.md`
- **WHEN** the answers are pulled
- **THEN** nothing is written for it, the result names Q9 as missing from the file, and it stays unpulled in the Hub

### Requirement: Three-way conflict detection
The pull SHALL compare the repository answer with the question's last synced value (the repository answer when it was put on a link, or the value the last pull wrote), ignoring spaces at the ends and a trailing ` (client)`. A blank answer or one equal to the last synced value SHALL be replaced by the client answer. One equal to the client answer SHALL stay and be marked as pulled. One that differs from both SHALL stay, and the pull SHALL return a conflict with both values.

#### Scenario: Developer answered after sending
- **GIVEN** question 3 was put on a link with a blank answer, and the developer has since written `[Answer]: A` in the file
- **WHEN** the client's answer B is pulled
- **THEN** the file keeps `[Answer]: A`, and the result holds a conflict for Q3 with A from the repository and B from the client

#### Scenario: Answer unchanged since the last sync
- **GIVEN** question 3 was pulled as `B (client)` and the file still holds it, and the client then changed the answer to C
- **WHEN** the answers are pulled
- **THEN** the line reads `[Answer]: C (client)`

#### Scenario: Developer removed only the mark
- **GIVEN** question 3 was pulled as `B (client)` and the developer then changed the line to `[Answer]: B`, and the client changed the answer to C
- **WHEN** the answers are pulled
- **THEN** the line reads `[Answer]: C (client)`

#### Scenario: Developer already wrote the client's choice
- **GIVEN** the developer wrote `[Answer]: B` after question 3 was put on a link, and the client also chose B
- **WHEN** the answers are pulled
- **THEN** the line stays `[Answer]: B` and the Hub records Q3 as pulled

#### Scenario: Developer edited a pulled answer
- **GIVEN** question 3 was pulled as `B (client)`, the developer then changed it to `A`, and the client changed it to C
- **WHEN** the answers are pulled
- **THEN** the file keeps `[Answer]: A`, and the result holds a conflict for Q3

### Requirement: A question changed after the client answered is a conflict
When the question line or the option lines of a question in the file differ from those the client answered (spaces at the ends ignored; the `Why this is asked:` and `Recommended:` lines do not count), checked before the three-way comparison, the pull SHALL NOT write the answer and SHALL return a conflict that holds the text the client answered, the current text and the client answer.

#### Scenario: Options changed after the answer
- **GIVEN** the client chose B on question 3 while option B read "Все сотрудники", and the developer has since changed it to "Бухгалтеры и администраторы"
- **WHEN** the answers are pulled
- **THEN** question 3 is not written, and the result holds a conflict with both texts and the answer B

#### Scenario: Only the recommendation changed
- **GIVEN** the client chose B on question 3, and the developer has since changed only its `Recommended:` line
- **WHEN** the answers are pulled
- **THEN** the line reads `[Answer]: B (client)`

### Requirement: The developer settles a question the pull did not write
A question the pull did not write (a conflict, an invalid answer, a question missing from the file) SHALL be settled only on the developer's decision: keep the repository answer, or take the client answer when it is valid. Keeping SHALL mark the client answer as pulled with the repository answer as the last synced value and leave the file unchanged. Taking SHALL write it as a pull does. The agent SHALL show the developer both values and SHALL NOT decide itself.

#### Scenario: Developer keeps the repository answer
- **GIVEN** a conflict on Q3 with A in the repository and B from the client
- **WHEN** the developer says to keep A
- **THEN** the file keeps `[Answer]: A`, and a new notice or pull no longer reports Q3

#### Scenario: Developer dismisses an invalid answer
- **GIVEN** the pull did not write question 3 because the client's letter F is not an option
- **WHEN** the developer says to keep the repository answer
- **THEN** the file is unchanged and the Hub records Q3 as pulled

#### Scenario: Developer takes the client answer
- **GIVEN** the same conflict
- **WHEN** the developer says to take the client answer
- **THEN** the line reads `[Answer]: B (client)`

### Requirement: An unsettled question is announced once per session
Once a pull of this session has reported a question as not written, the new-answers notice SHALL leave that question out for the rest of the session, unless its client answer changes.

#### Scenario: Undecided conflict
- **GIVEN** a pull reported a conflict on Q3 of `add-export` and the developer has not decided yet
- **WHEN** the developer sends two more messages
- **THEN** neither notice names Q3 of `add-export`

#### Scenario: Client changes an unsettled answer
- **GIVEN** the same conflict, and the client then changes the answer to C
- **WHEN** the developer sends a message
- **THEN** the notice names Q3 of `add-export` again

### Requirement: Rounds and confirmations after a pull
A pulled answer SHALL count as an answer of its round like any other. On a change that keeps the summary confirmation (stamped below 0.6.0, unstamped, or on `clarify-ai-qa` or `clarify-qa`), a pull that changes a non-blank answer in a round confirmed with `Looks correct` SHALL reset that summary answer to blank. After a pull the agent SHALL analyse the answers, add follow-ups to the same round, and go on with planning as after the developer's answers.

#### Scenario: Pull closes the Main round
- **GIVEN** a change stamped 0.10.0 on `clarify` whose Main round waits only for question 3, which is on a link
- **WHEN** the client's answer to question 3 is pulled and the analysis finds nothing to ask
- **THEN** the Main round is closed and the agent goes on with the proposal in the same turn

#### Scenario: Changed answer in a confirmed old round
- **GIVEN** a change without a stamp whose Main round is confirmed with `Looks correct` and whose question 3 holds `B (client)`
- **WHEN** the client's new answer C is pulled
- **THEN** the line reads `[Answer]: C (client)` and the Main round's summary answer is blank

#### Scenario: Pulled answer differs from what an artifact was written from
- **GIVEN** a change stamped 0.10.0 whose proposal was written from the answer `B (client)` to question 3
- **WHEN** the client's new answer C is pulled
- **THEN** the next artifact write is blocked as for any changed answer, naming question 3 and the proposal
