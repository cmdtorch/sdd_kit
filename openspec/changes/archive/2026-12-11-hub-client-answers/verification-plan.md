# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| hub/answers | The agent is told about new client answers | New answers before a message | integration | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The agent is told about new client answers | No new answers | integration | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The agent is told about new client answers | Answers of an archived change | integration | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The agent is told about new client answers | Answers of a change on another branch | integration | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The pull writes client answers into clarifications.md | Single choice | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The pull writes client answers into clarifications.md | Choice with a note | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The pull writes client answers into clarifications.md | Other with text | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The pull writes client answers into clarifications.md | Several choices | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The pull writes client answers into clarifications.md | Text with a line break | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The pull writes client answers into clarifications.md | Nothing new | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The pull writes client answers into clarifications.md | Letter that is not an option | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The pull writes client answers into clarifications.md | Question no longer in the file | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | Three-way conflict detection | Developer answered after sending | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | Three-way conflict detection | Answer unchanged since the last sync | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | Three-way conflict detection | Developer removed only the mark | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | Three-way conflict detection | Developer already wrote the client's choice | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | Three-way conflict detection | Developer edited a pulled answer | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | A question changed after the client answered is a conflict | Options changed after the answer | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | A question changed after the client answered is a conflict | Only the recommendation changed | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The developer settles a question the pull did not write | Developer keeps the repository answer | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The developer settles a question the pull did not write | Developer dismisses an invalid answer | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | The developer settles a question the pull did not write | Developer takes the client answer | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | An unsettled question is announced once per session | Undecided conflict | integration | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | An unsettled question is announced once per session | Client changes an unsettled answer | integration | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | Rounds and confirmations after a pull | Pull closes the Main round | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | Rounds and confirmations after a pull | Changed answer in a confirmed old round | unit | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/answers | Rounds and confirmations after a pull | Pulled answer differs from what an artifact was written from | integration | yes | clarifications.md fixtures in both round formats; fake Hub answers | — |
| hub/api-contract | The module is on only with both environment variables | Neither variable set | integration | yes | fake Hub (node:http) answering per test; env with/without the two variables | — |
| hub/api-contract | The module is on only with both environment variables | Only the address set | integration | no | fake Hub (node:http) answering per test; env with/without the two variables | — |
| hub/api-contract | The kit-Hub API is a written, versioned contract | Contract names every call the kit makes | unit | no | fake Hub (node:http) answering per test; env with/without the two variables | — |
| hub/api-contract | The kit-Hub API is a written, versioned contract | Same change from two worktrees | integration | no | fake Hub (node:http) answering per test; env with/without the two variables | — |
| hub/api-contract | The Hub gives at most one client answer per question | Two answers for one question | integration | no | fake Hub (node:http) answering per test; env with/without the two variables | — |
| hub/api-contract | Every request carries the token and the API version | Request headers | integration | no | fake Hub (node:http) answering per test; env with/without the two variables | — |
| hub/api-contract | Every request carries the token and the API version | Token kept out of messages | integration | yes | fake Hub (node:http) answering per test; env with/without the two variables | — |
| hub/api-contract | A kit too old for the Hub gets a clear error | Hub requires a newer API | integration | no | fake Hub (node:http) answering per test; env with/without the two variables | — |
| hub/api-contract | A Hub that is down or slow never blocks the agent | Hub unreachable at the end of a turn | integration | no | fake Hub (node:http) answering per test; env with/without the two variables | — |
| hub/api-contract | A Hub that is down or slow never blocks the agent | Hub slower than the timeout | integration | no | fake Hub (node:http) answering per test; env with/without the two variables | — |
| hub/api-contract | A Hub that is down or slow never blocks the agent | Repeated failure in one session | integration | no | fake Hub (node:http) answering per test; env with/without the two variables | — |
| hub/api-contract | A Hub that is down or slow never blocks the agent | Tool waits longer than a hook | integration | no | fake Hub (node:http) answering per test; env with/without the two variables | — |
| hub/api-contract | A Hub that is down or slow never blocks the agent | Tool call while the Hub is down | integration | no | fake Hub (node:http) answering per test; env with/without the two variables | — |
| hub/tools | A local MCP server ships with the kit | Project with its own MCP servers | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | A local MCP server ships with the kit | Uninstall | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | A local MCP server ships with the kit | Update restores a removed entry | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | A local MCP server ships with the kit | Invalid .mcp.json | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | A local MCP server ships with the kit | Doctor without the entry | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | A local MCP server ships with the kit | Project without .mcp.json | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | A local MCP server ships with the kit | Tools listed without the variables | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | The Hub tools | Address of a change | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | The Hub tools | Status of a change | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | The Hub tools | Address of a change never uploaded | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | The Hub tools | Status without links | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | The Hub tools | Status with a closed link | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | The Hub tools | Change without clarifications | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | The Hub tools | Unknown change | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | The Hub tools | No file content in results | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | The same actions from the command line | Pull from a terminal | integration | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/tools | The agent follows the Hub rules | Developer asks for the link | unit | no | temporary project; MCP server started as a child process over stdio; fake Hub | — |
| hub/upload | Which changes are uploaded | Clarify change with questions | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | Which changes are uploaded | Old change without a stamp | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | Which changes are uploaded | Lean change | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | What an upload holds | Question parsed as written | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | What an upload holds | Screenshot uploaded | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | What an upload holds | Unchanged PDF not sent again | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | What an upload holds | Deleted file | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | The upload hook | Developer answered in the file | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | The upload hook | Nothing changed | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | The upload hook | Upload failed earlier | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | The upload hook | First upload longer than the hook allows | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | The upload hook | File refused as too large | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | The upload hook | Hook writes no change file | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | Archived changes are marked in the Hub | Successful archive | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | Archived changes are marked in the Hub | Hub down during the archive | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |
| hub/upload | Archived changes are marked in the Hub | Blocked archive | integration | no | temporary project with the kit installed, a clarify change with clarifications.md and sources/, fake Hub | — |

## Exclusions

None.

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| hub/answers | The agent is told about new client answers | [Q6] [Q7] [Q8] [Q11] [D1] |
| hub/answers | The pull writes client answers into clarifications.md | [Q6] [Q7] [Q8] [Q11] [D1] |
| hub/answers | Three-way conflict detection | [Q6] [Q7] [Q8] [Q11] [D1] |
| hub/answers | A question changed after the client answered is a conflict | [Q6] [Q7] [Q8] [Q11] [D1] |
| hub/answers | The developer settles a question the pull did not write | [Q6] [Q7] [Q8] [Q11] [D1] |
| hub/answers | An unsettled question is announced once per session | [Q6] [Q7] [Q8] [Q11] [D1] |
| hub/answers | Rounds and confirmations after a pull | [Q6] [Q7] [Q8] [Q11] [D1] |
| hub/api-contract | The module is on only with both environment variables | [D1] [Q2] |
| hub/api-contract | The kit-Hub API is a written, versioned contract | [D1] [Q2] |
| hub/api-contract | The Hub gives at most one client answer per question | [D1] [Q2] |
| hub/api-contract | Every request carries the token and the API version | [D1] [Q2] |
| hub/api-contract | A kit too old for the Hub gets a clear error | [D1] [Q2] |
| hub/api-contract | A Hub that is down or slow never blocks the agent | [D1] [Q2] |
| hub/tools | A local MCP server ships with the kit | [Q9] [D1] |
| hub/tools | The Hub tools | [Q9] [D1] |
| hub/tools | The same actions from the command line | [Q9] [D1] |
| hub/tools | The agent follows the Hub rules | [Q9] [D1] |
| hub/upload | Which changes are uploaded | [Q3] [Q4] [Q5] [Q10] [D1] |
| hub/upload | What an upload holds | [Q3] [Q4] [Q5] [Q10] [D1] |
| hub/upload | The upload hook | [Q3] [Q4] [Q5] [Q10] [D1] |
| hub/upload | Archived changes are marked in the Hub | [Q3] [Q4] [Q5] [Q10] [D1] |

## Environment

- Tests run with `npm test` (Node test runner), each in an isolated temporary folder; no network: every Hub is a
  `node:http` fake started by the test on a free local port, recording the requests it gets and answering per test.
- Hooks, `hub.mjs` and `hub-mcp.mjs` run as child processes with a controlled environment (`SDD_HUB_URL`,
  `SDD_HUB_TOKEN`, `TMPDIR`), the way the existing hook tests run.
- Time limits are read from the library constants; tests that prove a limit may lower them through the
  environment variable `SDD_HUB_TIME_SCALE` so a slow-Hub test takes about a second.
- Agent behaviour (the link request, going on after a pull) is proved by the rule in `openspec/protocols/hub.md`
  and the round status after the pull; the agent itself is not run.
- Assumed without a question: the answers scenarios and the token and switch scenarios are critical; the fake Hub
  follows `docs/hub-api.md`; `SDD_HUB_TIME_SCALE` is a test-only setting that is not documented for users.
- Running application: no
