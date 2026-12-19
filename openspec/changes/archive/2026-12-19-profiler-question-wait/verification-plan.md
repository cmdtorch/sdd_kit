# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| profiler/session-report | Waiting for a human and breaks | Short pause | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Waiting for a human and breaks | Pause of exactly the threshold | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Waiting for a human and breaks | Long pause | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Waiting for a human and breaks | Changed threshold | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Waiting for a human and breaks | Invalid threshold | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Waiting for a human and breaks | Inserted text is not a human | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` | — |
| profiler/session-report | Waiting for a human and breaks | A question through the question tool | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` | — |

## Exclusions

None.

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| profiler/session-report | Waiting for a human and breaks | [desc] |

## Environment

- Node.js 22.12 or later; no service. The existing tests of the other scenarios stay as they are; only the new
  scenario needs a new test.
- Running application: no
