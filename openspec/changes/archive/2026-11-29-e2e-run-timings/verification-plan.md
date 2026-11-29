# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| e2e/stage | Recorded runs carry their durations | Run and tests carry their durations | integration | no | `e2e-run.mjs` with the fake `npx` of `tests/helpers/e2e.mjs`; report with `stats.duration` 5000 and one result of 1200 ms | — |
| e2e/stage | Recorded runs carry their durations | Test durations of several results are added | unit | no | `parsePlaywrightReport` on a report whose test has results of 700 and 300 ms | — |
| e2e/stage | Recorded runs carry their durations | Report without a run time | integration | no | fake `npx` report without `stats` | — |
| e2e/stage | Recorded runs carry their durations | Skipped test without results | unit | no | `parsePlaywrightReport` on a skipped spec with an empty `results` list | — |
| e2e/stage | Durations add no console output | Console output has no durations | integration | no | fake `npx` report with `stats.duration` 5000 and two passing tests; the output compared line by line | — |
| e2e/stage | Runs without durations stay valid | Old run without durations passes | unit | no | `checkE2e` in archive mode on an `e2e-runs.json` written by hand without duration fields | — |

## Exclusions

None.

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| e2e/stage | Recorded runs carry their durations | [desc] |
| e2e/stage | Durations add no console output | proposal: Clarifications |
| e2e/stage | Runs without durations stay valid | [desc] |

## Environment

- Node.js and the repository's test helpers only; no Playwright, no browser, no application.
- Running application: no
