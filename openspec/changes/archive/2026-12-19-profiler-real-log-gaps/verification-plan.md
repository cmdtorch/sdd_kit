# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| profiler/session-report | The command | Successful run | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | The command | Nothing to profile | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | The command | Unknown option | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | The command | Missing logs folder | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | The command | Not part of the installed kit | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Sessions of a change | Sessions found by the change name | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Sessions of a change | Archived folder counts | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Sessions of a change | A command with the change name | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Sessions of a change | A longer change name is not a match | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Sessions of a change | Text written into a file is not a mention | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Sessions of a change | No session found | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Sessions of a change | Default logs folder | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Sessions of a change | Project folders as symbolic links | integration | yes | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Kinds of time | Parts add up | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Kinds of time | A tool call | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Kinds of time | Two parallel tool calls | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Kinds of time | A subagent call | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Kinds of time | Model time | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Kinds of time | Hook time | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Kinds of time | Failed API request | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Kinds of time | Waiting for background work | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Test and E2E runs | E2E run | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Test and E2E runs | Test run | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Test and E2E runs | Package manager and wrapper runs | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Test and E2E runs | A command that only names a runner | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Test and E2E runs | Other command | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Test and E2E runs | Task runner test | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Test and E2E runs | A project's own test command | integration | yes | synthetic session logs written by `tests/helpers/session-log.mjs` | — |

## Exclusions

None.

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| profiler/session-report | The command | [desc] |
| profiler/session-report | Sessions of a change | [desc] |
| profiler/session-report | Kinds of time | [desc] |
| profiler/session-report | Test and E2E runs | [desc] |

## Environment

- Node.js 22.12 or later; no service. Scenarios already tested by the archived change `session-profiler` keep their
  tests; the four new scenarios need new tests.
- Running application: no
