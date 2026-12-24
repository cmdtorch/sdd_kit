# Spec Delta

## MODIFIED Requirements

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
