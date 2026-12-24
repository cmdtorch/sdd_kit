# Spec Delta

## ADDED Requirements

### Requirement: The MCP entry passes the client language
The `sdd-hub` entry that install and update write into `.mcp.json` SHALL pass `SDD_HUB_CLIENT_LANGUAGE` to the server as the reference `${SDD_HUB_CLIENT_LANGUAGE:-}`, next to `SDD_HUB_URL` and `SDD_HUB_TOKEN`. An ordinary update SHALL refresh the entry of a project that has it without this variable.

#### Scenario: Entry of a new install
- **WHEN** the kit is installed into a project
- **THEN** the `env` of `sdd-hub` in `.mcp.json` holds `SDD_HUB_CLIENT_LANGUAGE` with the value `${SDD_HUB_CLIENT_LANGUAGE:-}`, and the references of the two other variables

#### Scenario: Update refreshes an older entry
- **GIVEN** a project whose `.mcp.json` lists `postgres` and an `sdd-hub` entry with only `SDD_HUB_URL` and `SDD_HUB_TOKEN` in its `env`
- **WHEN** the kit is updated without any extra option
- **THEN** the `sdd-hub` entry also passes `SDD_HUB_CLIENT_LANGUAGE`, and `postgres` is unchanged

## MODIFIED Requirements

### Requirement: The Hub tools
The server SHALL offer these tools, each taking a change name: upload (a confirmation and the change's Hub address), address (the developer page), status (the links, questions sent and answered), pull (questions written, conflicts and skipped questions), translate (save translations) and settle one conflict as the developer decides (keep the repository answer or take the client's). No tool SHALL create, change or close a client link, and no result SHALL hold a change file's content or the token.

#### Scenario: Address of a change
- **GIVEN** the Hub is configured and the change `add-export` was uploaded
- **WHEN** the agent calls the address tool for `add-export`
- **THEN** the result is the developer page address of `add-export` in the Hub

#### Scenario: Status of a change
- **GIVEN** `add-export` has one open link with 5 questions, 3 of them answered
- **WHEN** the agent calls the status tool
- **THEN** the result names the link with its label, 5 questions sent and 3 answered

#### Scenario: Address of a change never uploaded
- **GIVEN** the active change `add-export` has a `clarifications.md` and was never uploaded
- **WHEN** the agent calls the address tool for `add-export`
- **THEN** the change is uploaded first and the result is its developer page address

#### Scenario: Status without links
- **GIVEN** `add-export` was uploaded and has no link
- **WHEN** the agent calls the status tool
- **THEN** the result says the change has no links, 0 questions sent and 0 answered

#### Scenario: Status with a closed link
- **GIVEN** `add-export` has a closed link with 2 questions, both answered, and an open link with 3 questions, none answered
- **WHEN** the agent calls the status tool
- **THEN** the result lists both links, the first as closed, with 5 questions sent and 2 answered

#### Scenario: Change without clarifications
- **WHEN** the agent calls the upload tool for the active `lean` change `fix-typo`, which has no `clarifications.md`
- **THEN** the result is an error saying `fix-typo` has no questions to upload, and no request is sent

#### Scenario: Unknown change
- **WHEN** the agent calls the upload tool for `no-such-change`
- **THEN** the result is an error naming the change as not found among the active changes, and no request is sent

#### Scenario: No file content in results
- **WHEN** the agent uploads and pulls `add-export`
- **THEN** neither result holds a line of `clarifications.md` or another change file

#### Scenario: Translate tool listed
- **WHEN** Claude Code asks the server for its tools
- **THEN** the list holds `hub_translate`, which takes a change name and the translations by question number
