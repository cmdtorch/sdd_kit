# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| e2e/tests | The E2E stage runs only the change's E2E tests | Another change's E2E test is not run | integration | no | temporary project with an E2E folder and the fake npx; e2e-run.mjs as a process; patterns read with the rule of Playwright 1.63 | — |
| e2e/tests | The E2E stage runs only the change's E2E tests | Protocol forbids a run of the whole folder | unit | no | text of the installed E2E protocol and schemas | — |
| e2e/tests | The E2E stage runs only the change's E2E tests | Case references select the files | integration | no | temporary project with an E2E folder and the fake npx; e2e-run.mjs as a process; patterns read with the rule of Playwright 1.63 | — |
| e2e/tests | The E2E stage runs only the change's E2E tests | Title filter stays within the change's files | integration | no | temporary project with an E2E folder and the fake npx; e2e-run.mjs as a process; patterns read with the rule of Playwright 1.63 | — |
| e2e/tests | The E2E stage runs only the change's E2E tests | Options keep the selection | integration | no | temporary project with an E2E folder and the fake npx; e2e-run.mjs as a process; patterns read with the rule of Playwright 1.63 | — |
| e2e/tests | The E2E stage runs only the change's E2E tests | Files named after the separator are run as given | integration | no | temporary project with an E2E folder and the fake npx; e2e-run.mjs as a process; patterns read with the rule of Playwright 1.63 | — |
| e2e/tests | The E2E stage runs only the change's E2E tests | The output names the selected files | integration | no | temporary project with an E2E folder and the fake npx; e2e-run.mjs as a process; patterns read with the rule of Playwright 1.63 | — |
| e2e/tests | The E2E stage runs only the change's E2E tests | No E2E test of the change yet | integration | no | temporary project with an E2E folder and the fake npx; e2e-run.mjs as a process; patterns read with the rule of Playwright 1.63 | — |
| e2e/tests | The E2E stage runs only the change's E2E tests | A file with a similar name is not run | integration | yes | temporary project with an E2E folder and the fake npx; e2e-run.mjs as a process; patterns read with the rule of Playwright 1.63 | — |
| e2e/tests | The E2E stage runs only the change's E2E tests | A file of the same name in a subfolder is not run | integration | yes | temporary project with an E2E folder and the fake npx; e2e-run.mjs as a process; patterns read with the rule of Playwright 1.63 | — |
| e2e/tests | The E2E stage runs only the change's E2E tests | A file in a subfolder keeps its folder | integration | no | temporary project with an E2E folder and the fake npx; e2e-run.mjs as a process; patterns read with the rule of Playwright 1.63 | — |

## Exclusions

| Capability | Scenario | Reason |
|---|---|---|
| — | — | None. |

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| e2e/tests | The E2E stage runs only the change's E2E tests | [desc] |

## Environment

- Node; the fake `npx` of `tests/helpers/e2e.mjs` (no browser).
- Running application: no
