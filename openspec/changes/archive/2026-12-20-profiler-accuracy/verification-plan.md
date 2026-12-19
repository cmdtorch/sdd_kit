# Verification Plan

`unit` rows call the profiler's library functions on built records or events; `integration` rows run
`node profiler/profile.mjs` on session logs written into a temporary logs folder (and a temporary project folder for
the kit version). Rows marked "existing test" keep their current test and marker; the test is updated only where the
row says so.

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| profiler/session-report | The part of a session that belongs to the change | A session with two changes | integration | yes | existing test, updated: calls naming `other` 09:00, `add-export` 10:00 and 11:30, `other` 12:00 and 13:00; elapsed 2 h | — |
| profiler/session-report | The part of a session that belongs to the change | Another change inside the part | integration | yes | existing test, updated: `add-export` 10:00 and 11:00, `other` 10:30; elapsed 30 min, `other` 30.0 min | — |
| profiler/session-report | The part of a session that belongs to the change | Two sessions at the same time | integration | no | existing test | — |
| profiler/session-report | The part of a session that belongs to the change | Two changes share a session | integration | yes | one session, two report runs (`add-export`, `add-import`) | — |
| profiler/session-report | Subagent records count | Test run inside a subagent | integration | no | existing test | — |
| profiler/session-report | Subagent records count | Total tokens include subagents | integration | no | existing test | — |
| profiler/session-report | Test and E2E runs | E2E run | unit | no | existing test | — |
| profiler/session-report | Test and E2E runs | Test run | unit | no | existing test | — |
| profiler/session-report | Test and E2E runs | Package manager and wrapper runs | unit | no | existing test, extended with `npx vitest run`, `time npm test`, `/usr/bin/time -v node --test …` | — |
| profiler/session-report | Test and E2E runs | A runner inside a loop or a condition | unit | yes | the three commands of the scenario | — |
| profiler/session-report | Test and E2E runs | Playwright runs are E2E runs | unit | yes | four commands of 2 minutes each in one session | — |
| profiler/session-report | Test and E2E runs | A command that only names a runner | unit | no | existing test | — |
| profiler/session-report | Test and E2E runs | Other command | unit | no | existing test | — |
| profiler/session-report | Test and E2E runs | Task runner test | unit | no | existing test | — |
| profiler/session-report | Test and E2E runs | A project's own test command | unit | no | existing test | — |
| profiler/session-report | Hooks | Hook run time | unit | no | existing test | — |
| profiler/session-report | Hooks | A blocked call | unit | no | existing test | — |
| profiler/session-report | Hooks | A stop hook kept a turn going | unit | no | existing test | — |
| profiler/session-report | Hooks | A block seen in a tool result | integration | yes | a `Bash` error result with a two-line hook error text; both outputs read | — |
| profiler/session-report | Hooks | A PostToolUse error in a tool result | unit | no | a `Write` result starting `PostToolUse:Write hook error` | — |
| profiler/session-report | Hooks | One block recorded twice | unit | no | a `hook_blocking_error` attachment with `toolUseID` = the call id and an error result for the same call | — |
| profiler/session-report | Hooks | The same message twice | unit | no | two `Bash` error results with the same hook error line | — |
| profiler/session-report | Stages | Stage durations | unit | no | existing test | — |
| profiler/session-report | Stages | Time before the first stage | unit | no | existing test | — |
| profiler/session-report | Stages | A stage that did not happen | unit | no | existing test | — |
| profiler/session-report | Stages | Events out of order | unit | no | existing test | — |
| profiler/session-report | Stages | A Playwright run starts no stage | unit | no | apply from 12:00, `npx playwright test` at 13:00 | — |
| profiler/session-report | Stages | Verify stage | unit | no | existing test | — |
| profiler/session-report | Stages | What starts verify and archive | unit | no | existing test | — |
| profiler/session-report | What a report may contain | Prompt text left out | integration | no | existing test | — |
| profiler/session-report | What a report may contain | Long command cut | integration | no | existing test | — |
| profiler/session-report | What a report may contain | Hook block message masked and cut | integration | yes | a hook error result whose message is 300 characters and starts with `SDD_HUB_TOKEN=t0k3n` | — |
| profiler/session-report | Output | Output folder | integration | no | existing test, updated to format version `2` | — |
| profiler/session-report | Output | Existing files overwritten | integration | no | existing test | — |
| profiler/session-report | Output | Kit version | integration | no | existing test | — |
| profiler/session-report | Output | Kit version not found | integration | no | existing test, updated: session `cwd` set to an empty temporary project folder | — |
| profiler/session-report | The current change | Reading an archived change is not work on it | unit | yes | main-session tool calls at 10:00, 10:10, 10:40 | — |
| profiler/session-report | The current change | A call naming two changes keeps the current one | unit | no | `ls openspec/changes/other openspec/changes/third` at 10:20 | — |
| profiler/session-report | The current change | Time after the last call is not counted | unit | no | session records until 12:00, last naming call 10:30 | — |
| profiler/session-report | The current change | Subagent calls do not switch the change | unit | no | a subagent log that reads `openspec/changes/other/tasks.md` at 10:15 | — |
| profiler/session-report | Background runs | A background test run | unit | yes | `npm test` with `run_in_background: true`, a `<task-notification>` with `<tool-use-id>` of that call | — |
| profiler/session-report | Background runs | A background command that is not a run | unit | no | background `npm run build` and its linked notification | — |
| profiler/session-report | Background runs | A background run without its notification | unit | no | background `npm test`, no notification | — |
| profiler/session-report | Test time inside subagents | Subagent test time on its own line | unit | yes | one `Agent` call of 20 minutes, its subagent log with `npm test` 10:05–10:08 | — |
| profiler/session-report | Test time inside subagents | Parallel subagents counted once | unit | yes | two `Agent` calls and two subagent logs with the same run times | — |
| profiler/session-report | Test time inside subagents | A subagent E2E run | unit | no | a subagent log with `npx playwright test` 10:05–10:10 | — |
| profiler/session-report | Test time by stage | Test time of the apply stage | integration | yes | an apply stage of 120 minutes, a main run of 12 minutes, a subagent run of 6 minutes | — |
| profiler/session-report | Test time by stage | A stage without runs | integration | no | the same logs, specs stage | — |
| profiler/session-report | Test runs by scope | Runs by scope | unit | yes | the four runs of the scenario | — |
| profiler/session-report | Test runs by scope | Option values are not paths | unit | no | the two runs of the scenario | — |
| profiler/session-report | Test runs by scope | Test names and package patterns | unit | no | the two runs of the scenario | — |
| profiler/session-report | Test runs by scope | A loop variable | unit | no | the `for` loop of the scenario | — |
| profiler/session-report | Reruns | Rerun without a write | unit | no | two `npm test` calls | — |
| profiler/session-report | Reruns | Narrowed rerun after a failure | unit | yes | an error result for `npm test`, an `Edit` of `src/a.js`, a passing one-file run | — |
| profiler/session-report | Reruns | Widened rerun after a failure | unit | no | a failing one-file run, an `Edit`, `npm test` | — |
| profiler/session-report | Reruns | Logs are apart | unit | no | a failing main run and a subagent log with an edit and a run | — |
| profiler/session-report | Reruns | A failed background run | unit | no | a linked notification with `<status>failed</status>` | — |
| profiler/session-report | Red runs | A red run | unit | yes | a `Write` of `src/export.test.mjs` and a failing run | — |
| profiler/session-report | Red runs | A failure after a code write is not red | unit | no | writes of a test file and `src/export.js`, a failing run | — |
| profiler/session-report | Red runs | A passing run is not red | unit | no | a test file write and a passing run | — |
| profiler/session-report | Kit version from the change folder | Kit version from the active folder | integration | yes | a temporary project folder as the sessions' `cwd` with `openspec/changes/add-export/.openspec.yaml` | — |
| profiler/session-report | Kit version from the change folder | Kit version from the archived folder | integration | no | only `openspec/changes/archive/2026-12-01-add-export/.openspec.yaml` | — |
| profiler/session-report | Kit version from the change folder | The log wins | integration | no | a read of `.openspec.yaml` in the log (0.11.0) and the file on disk (0.12.0) | — |
| profiler/comparison | Exit code | Grown metrics still exit 0 | integration | no | existing test | — |
| profiler/comparison | Exit code | Missing result file | integration | no | existing test | — |
| profiler/comparison | Exit code | Invalid input | integration | no | existing test | — |
| profiler/comparison | Exit code | Unknown format version | integration | no | existing test, updated to format `3` | — |
| profiler/comparison | Test and E2E rows | Tests inside subagents compared | unit | no | two format-2 results, 3 and 6 minutes | — |
| profiler/comparison | Test and E2E rows | A format 1 result has no test rows | unit | no | a format-1 base and a format-2 new result with 4 red runs | — |
| profiler/comparison | Mixed format versions | Format 1 against format 2 | integration | yes | a format-1 and a format-2 result file | — |
| profiler/comparison | Mixed format versions | Same format | unit | no | two format-2 results | — |

## Exclusions

| Capability | Scenario | Reason |
|---|---|---|
| — | — | None. |

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| profiler/session-report | The part of a session that belongs to the change | [desc], proposal: Clarifications (which call switches; where a span ends) |
| profiler/session-report | Subagent records count | [desc], proposal: Clarifications (overlapping time) |
| profiler/session-report | Test and E2E runs | [desc] |
| profiler/session-report | Hooks | [desc], proposal: Clarifications (block counted once) |
| profiler/session-report | Stages | proposal: Clarifications (Playwright starts no stage) |
| profiler/session-report | What a report may contain | [desc] |
| profiler/session-report | Output | proposal: Clarifications (format version) |
| profiler/session-report | The current change | [desc], proposal: Clarifications (which call switches; where a span ends) |
| profiler/session-report | Background runs | [desc], proposal: Clarifications (background run time) |
| profiler/session-report | Test time inside subagents | [desc], proposal: Clarifications (overlapping time) |
| profiler/session-report | Test time by stage | [desc] |
| profiler/session-report | Test runs by scope | [desc], proposal: Clarifications (scope of a run) |
| profiler/session-report | Reruns | [desc], proposal: Clarifications (failed run) |
| profiler/session-report | Red runs | [desc], proposal: Clarifications (failed run, red run) |
| profiler/session-report | Kit version from the change folder | [desc], proposal: Clarifications (kit version on disk) |
| profiler/comparison | Exit code | proposal: Clarifications (format version) |
| profiler/comparison | Test and E2E rows | proposal: Clarifications (format version) |
| profiler/comparison | Mixed format versions | proposal: Clarifications (format version) |

## Environment

- Node.js 22; no service, no network. Session logs, subagent logs and project folders are written into temporary
  folders by the tests (`tests/helpers/isolate-tmp.mjs`).
- Assumed without a question: the log shapes of the tests copy real Claude Code logs of 2026-12 (a background
  command's `<task-notification>` with `<tool-use-id>` and `<status>`; a hook block as an error result starting
  `PreToolUse:<tool> hook error`; the `cwd` field of records); the critical scenarios are those that change the
  headline numbers (test share, elapsed time, kit version, hook blocks).
- Running application: no
