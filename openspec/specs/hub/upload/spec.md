# hub/upload Specification

## Purpose

Defines how the kit mirrors the active changes of a project into the Hub: which changes and files are uploaded, the questions parsed by the kit that go with them, when the upload hook runs and how an archive is marked.

## Requirements

### Requirement: Which changes are uploaded
The kit SHALL upload every active change on the `clarify` schema whose folder holds a `clarifications.md`, with any kit stamp or none. Any other change and an archived change SHALL NOT be uploaded. No change needs to be switched on for it.

#### Scenario: Clarify change with questions
- **GIVEN** the active change `add-export` on `clarify` with a `clarifications.md`
- **WHEN** the agent ends a turn in which it wrote that file
- **THEN** `add-export` is uploaded to the Hub

#### Scenario: Old change without a stamp
- **GIVEN** an active change on `clarify` without an `x-sdd-kit` stamp, with a `clarifications.md` in the four-round format
- **WHEN** it is uploaded
- **THEN** its questions are uploaded with their rounds Main, Specs, Design and Verification

#### Scenario: Lean change
- **GIVEN** an active change on `lean` without a `clarifications.md`
- **WHEN** the agent ends a turn in which it wrote its proposal
- **THEN** nothing of that change is uploaded

### Requirement: What an upload holds
An upload SHALL hold every file of the change folder (`sources/` included) and the questions of `clarifications.md` parsed by the kit: per question its number, round, text, whether it allows several answers (`(select all that apply)`), `Why this is asked:` line, lettered options, recommendation, answer and the questions it follows up, as written. A deleted file SHALL be gone from the Hub after the next upload. A file whose content the Hub already holds SHALL NOT be sent again.

#### Scenario: Question parsed as written
- **GIVEN** a question `### Q3. Кто может выгружать отчёт?` with the options `A. Только бухгалтеры`, `B. Все сотрудники`, `C. Not yet defined`, `X. Other (please specify)` and a blank answer
- **WHEN** the change is uploaded
- **THEN** question 3 is sent with that text, the four options with the letters A, B, C and X, and no answer

#### Scenario: Screenshot uploaded
- **GIVEN** the change holds `sources/ui/orders.png`
- **WHEN** the change is uploaded the first time
- **THEN** the upload holds `sources/ui/orders.png` with its bytes unchanged

#### Scenario: Unchanged PDF not sent again
- **GIVEN** `sources/D1.pdf` was uploaded and has not changed since
- **WHEN** the change is uploaded again after an edit of `clarifications.md`
- **THEN** the content of `sources/D1.pdf` is not sent again, and the Hub still lists the file

#### Scenario: Deleted file
- **GIVEN** `sources/D2.md` was uploaded and has then been deleted
- **WHEN** the change is uploaded again
- **THEN** the Hub no longer lists `sources/D2.md` for the change

### Requirement: The upload hook
At the end of every agent turn (each time the agent tries to stop) the kit SHALL upload every active change of the project that qualifies and whose files or client language differ from the last successful upload made from this working copy, including edits made by the developer by hand, by a shell command or by a pull. It SHALL wait for the Hub within the hook limits and SHALL NOT block the stop. When nothing changed, it SHALL make no request. The hook SHALL NOT write into any file of a change.

#### Scenario: Developer answered in the file
- **GIVEN** the developer filled in two `[Answer]:` tags of `add-export` by hand
- **WHEN** the agent next ends a turn
- **THEN** `add-export` is uploaded with the two answers

#### Scenario: Nothing changed
- **GIVEN** no file of any active change and no client language changed since the last successful upload
- **WHEN** the agent ends a turn
- **THEN** the hook makes no request to the Hub

#### Scenario: Upload failed earlier
- **GIVEN** the last upload of `add-export` failed because the Hub was down
- **WHEN** the agent ends its next turn and the Hub is up
- **THEN** `add-export` is uploaded

#### Scenario: First upload longer than the hook allows
- **GIVEN** a change with 40 MB of PDFs that the Hub does not hold yet, on a connection that sends 2 MB per second
- **WHEN** the agent ends several turns in a row
- **THEN** each turn ends within the hook limits, the files sent in earlier turns are not sent again, and the change is complete in the Hub once every file was sent

#### Scenario: File refused as too large
- **GIVEN** the Hub refuses `sources/video.png` with status 413
- **WHEN** the change is uploaded
- **THEN** the agent gets one line naming `sources/video.png` as too large for the Hub, and the other files are uploaded

#### Scenario: Hook writes no change file
- **WHEN** the upload hook runs, with the Hub up or down
- **THEN** no file under `openspec/changes/` is created, changed or deleted

#### Scenario: Client language changed
- **GIVEN** `add-export` was uploaded with `SDD_HUB_CLIENT_LANGUAGE` not set, and no file has changed since
- **WHEN** the agent ends a turn with `SDD_HUB_CLIENT_LANGUAGE=az`, and then ends another turn
- **THEN** `add-export` is uploaded once with `clientLanguage: "az"`, and the second turn makes no request

#### Scenario: Client language removed
- **GIVEN** `add-export` was uploaded with `SDD_HUB_CLIENT_LANGUAGE=az`, and no file has changed since
- **WHEN** the agent ends a turn with the variable not set
- **THEN** `add-export` is uploaded without `clientLanguage` and without a `translation` field

### Requirement: Archived changes are marked in the Hub
When `openspec archive` of a change succeeds, the kit SHALL tell the Hub that the change is archived. A failed or blocked archive SHALL send nothing. A mark the Hub did not take SHALL be kept on the machine and sent again at the next end of a turn until the Hub takes it.

#### Scenario: Successful archive
- **GIVEN** the change `add-export` was uploaded
- **WHEN** `openspec archive add-export --yes` succeeds
- **THEN** the Hub is told that `add-export` is archived

#### Scenario: Hub down during the archive
- **GIVEN** the Hub is unreachable when `openspec archive add-export --yes` succeeds
- **WHEN** the agent ends a later turn and the Hub is up
- **THEN** the Hub is told that `add-export` is archived

#### Scenario: Blocked archive
- **WHEN** the archive gate blocks `openspec archive add-export --yes`
- **THEN** no archive request is sent to the Hub
