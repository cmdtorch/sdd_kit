# hub/api-contract Specification

## Purpose

Defines the contract between the kit and the Hub website: when the kit's Hub module is on, what every request carries, how the API is versioned and how the kit behaves when the Hub is unreachable, slow or newer than the kit.

## Requirements

### Requirement: The module is on only with both environment variables
The kit's Hub module SHALL be on only when both `SDD_HUB_URL` and `SDD_HUB_TOKEN` are set to a non-empty value. With either of them missing or empty, every Hub hook SHALL exit without output and without a network request, and every Hub tool and command SHALL answer that the Hub is not configured. No other setting switches the module on or off.

#### Scenario: Neither variable set
- **GIVEN** a project with the kit installed and neither variable set
- **WHEN** the agent ends a turn after writing `clarifications.md`, and the developer then sends a message
- **THEN** no Hub request is made and no Hub notice is shown to the agent

#### Scenario: Only the address set
- **GIVEN** `SDD_HUB_URL=https://hub.example.com` and no `SDD_HUB_TOKEN`
- **WHEN** the agent calls the tool that returns the Hub address of a change
- **THEN** the tool answers "Hub is not configured: set SDD_HUB_URL and SDD_HUB_TOKEN" and makes no request

### Requirement: The kit-Hub API is a written, versioned contract
The kit repository SHALL hold, in `docs/hub-api.md`, a written contract of the HTTP API between the kit and the Hub: every endpoint the kit calls (upload a change and its files, read the state of a change, list unpulled answers, read the answers of a change, mark answers as pulled, mark a change archived), its bodies, errors and the API version. The Hub derives the project from the token; the kit SHALL send the change name and, for reference only, the git branch.

#### Scenario: Contract names every call the kit makes
- **WHEN** the endpoint paths the kit's Hub client builds are listed
- **THEN** each of them appears in `docs/hub-api.md` with its method

#### Scenario: Same change from two worktrees
- **GIVEN** the change `add-export` checked out on branch `feature/export` in one worktree and on `main` in another
- **WHEN** both worktrees upload the change
- **THEN** both uploads name the change `add-export`, and only the branch field differs
- **AND** the Hub shows the files of the later upload

### Requirement: The Hub gives at most one client answer per question
The contract SHALL require the Hub to refuse adding a question to a link while the question is on another open link, so that a question has at most one current client answer. When an answers response still holds more than one client answer for one question, the kit SHALL write none of them and SHALL report a conflict for that question.

#### Scenario: Two answers for one question
- **GIVEN** the Hub returns two client answers, A and C, for question 3 of `add-export`
- **WHEN** the answers are pulled
- **THEN** question 3 is not written, and the result holds a conflict for Q3 that names both answers

### Requirement: Every request carries the token and the API version
Every request of the kit to the Hub SHALL carry the token as a bearer token and the kit's API version in the header `X-SDD-Hub-API` (the first version is `1`). The token SHALL be read only from the environment by the kit's scripts and MCP server, and SHALL NOT appear in any tool result, hook message or file the kit writes.

#### Scenario: Request headers
- **WHEN** the kit uploads a change
- **THEN** the request has `Authorization: Bearer <SDD_HUB_TOKEN>` and `X-SDD-Hub-API: 1`

#### Scenario: Token kept out of messages
- **GIVEN** the Hub rejects the token with status 401
- **WHEN** the kit reports the error
- **THEN** the message reads "Hub rejected the token (SDD_HUB_TOKEN)" and does not contain the token

### Requirement: A kit too old for the Hub gets a clear error
When the Hub answers that the kit's API version is no longer supported, the kit SHALL report that the Hub needs a newer sdd-kit, with the lowest API version the Hub supports when the answer names it, and that the kit must be updated. It SHALL NOT retry the request.

#### Scenario: Hub requires a newer API
- **GIVEN** the Hub answers status 426 with the lowest supported API version 2
- **WHEN** the kit uploads a change with API version 1
- **THEN** the kit reports "Hub needs a newer sdd-kit (API 2 or later); update the kit"
- **AND** exactly one request was sent

### Requirement: A Hub that is down or slow never blocks the agent
A hook SHALL wait at most 3 seconds for one Hub request and at most 10 seconds in all. A timeout, a refused connection, an unreadable answer or an error status SHALL cost one line of notice to the agent at most and never block a tool call, a stop or a message. A failure of the same kind (unreachable, token rejected, kit too old, other error) SHALL be noticed once per session; a success shows nothing.

#### Scenario: Hub unreachable at the end of a turn
- **GIVEN** `SDD_HUB_URL` points to an address that refuses connections
- **WHEN** the agent ends a turn after editing `clarifications.md`
- **THEN** the turn ends, and the agent gets one line saying the Hub could not be reached

#### Scenario: Hub slower than the timeout
- **GIVEN** a Hub that answers after 30 seconds
- **WHEN** the developer sends a message
- **THEN** the message reaches the agent within 4 seconds, with one line of notice

#### Scenario: Repeated failure in one session
- **GIVEN** the Hub could not be reached and the agent got the notice
- **WHEN** the developer sends two more messages while the Hub is still unreachable
- **THEN** no further notice about the unreachable Hub is shown in that session

#### Scenario: Tool waits longer than a hook
- **GIVEN** a Hub that answers an upload after 20 seconds
- **WHEN** the agent calls the upload tool
- **THEN** the tool waits for the answer and returns the confirmation; a tool waits at most 60 seconds for one request

#### Scenario: Tool call while the Hub is down
- **GIVEN** `SDD_HUB_URL` points to an address that refuses connections
- **WHEN** the agent calls the pull tool for `add-export`
- **THEN** the tool answers with an error saying the Hub could not be reached, and no file is changed
