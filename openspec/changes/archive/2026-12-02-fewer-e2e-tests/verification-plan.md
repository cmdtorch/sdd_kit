# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| e2e/pruning | The archive reminds the AI to prune | Successful archive of a change with E2E tests | integration | yes | temporary project with an archived change, the hook run as a process on an `openspec archive` command | — |
| e2e/pruning | The archive reminds the AI to prune | Archive of a change without E2E | integration | yes | temporary project with an archived change, the hook run as a process on an `openspec archive` command | — |
| e2e/pruning | The archive reminds the AI to prune | Failed archive | integration | yes | temporary project with an archived change, the hook run as a process on an `openspec archive` command | — |
| e2e/pruning | A change's E2E tests are the tests its runs recorded | Test recorded by the change | unit | no | temporary project with an archived change, its `e2e-runs.json` and test files, listed by the pruning script | — |
| e2e/pruning | A change's E2E tests are the tests its runs recorded | Test written outside the kit | unit | no | temporary project with an archived change, its `e2e-runs.json` and test files, listed by the pruning script | — |
| e2e/pruning | A change's E2E tests are the tests its runs recorded | Test already deleted | unit | no | temporary project with an archived change, its `e2e-runs.json` and test files, listed by the pruning script | — |
| e2e/pruning | Tests that open changes need are left out | File shared with an open change | unit | yes | temporary project with an archived and an open change sharing a test file, listed by the pruning script | — |
| e2e/pruning | Tests are split into keep and delete | Access-rights test not on the main path | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/pruning | Tests are split into keep and delete | Keep and delete shown together | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/pruning | Each test to delete names its coverage below the interface | Covered by a backend test | unit | yes | temporary project with E2E tests and backend tests with and without the same reference, listed by the pruning script | — |
| e2e/pruning | Each test to delete names its coverage below the interface | Same behaviour without the reference | unit | yes | temporary project with E2E tests and backend tests with and without the same reference, listed by the pruning script | — |
| e2e/pruning | Each test to delete names its coverage below the interface | Reference only in another E2E test | unit | yes | temporary project with E2E tests and backend tests with and without the same reference, listed by the pruning script | — |
| e2e/pruning | Deletion only with the developer's consent | Developer agrees to the covered tests only | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/pruning | Deletion only with the developer's consent | Developer agrees to an uncovered test by name | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/pruning | Deletion only with the developer's consent | Developer declines | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/pruning | Snapshot steps of the visual check are always deleted | Snapshot step of an archived change | unit | no | recorded test without a reference, listed by the pruning script; text of the protocols, the agent definition and the command | — |
| e2e/pruning | Deleted tests leave the project | Last test of a file deleted | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/pruning | Deleted tests leave the project | Run record kept | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/pruning | Kept tests carry the regression tag | Main-path test kept | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/pruning | Kept tests carry the regression tag | Uncovered test the developer keeps | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/pruning | Accepted cases are left as they are | Accepted case during pruning | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/pruning | The pruning is recorded in the archived change | Finished pruning recorded | unit | yes | archived `e2e.md` with a `## Pruning` section passed to `check-e2e` | — |
| e2e/pruning | The pruning is recorded in the archived change | Postponed pruning recorded | unit | yes | archived `e2e.md` with a `## Pruning` section passed to `check-e2e` | — |
| e2e/pruning | The pruning is recorded in the archived change | Uncovered deletion without consent is reported | unit | yes | archived `e2e.md` with a `## Pruning` section passed to `check-e2e` | — |
| e2e/pruning | The pruning is recorded in the archived change | Archive from before the pruning | unit | yes | archived `e2e.md` with a `## Pruning` section passed to `check-e2e` | — |
| e2e/pruning | The pruning is recorded in the archived change | Unknown status is reported | unit | yes | archived `e2e.md` with a `## Pruning` section passed to `check-e2e` | — |
| e2e/pruning | Accumulated tests are pruned with a command | Command without a name | integration | no | temporary project with archived changes, the pruning script run as a process with `--pending` or `--change`; text of the protocols, the agent definition and the command | — |
| e2e/pruning | Accumulated tests are pruned with a command | Command with a name | integration | no | temporary project with archived changes, the pruning script run as a process with `--pending` or `--change`; text of the protocols, the agent definition and the command | — |
| e2e/pruning | Accumulated tests are pruned with a command | Unknown change name | integration | no | temporary project with archived changes, the pruning script run as a process with `--pending` or `--change`; text of the protocols, the agent definition and the command | — |
| e2e/pruning | Accumulated tests are pruned with a command | Open change named | integration | no | temporary project with archived changes, the pruning script run as a process with `--pending` or `--change`; text of the protocols, the agent definition and the command | — |
| e2e/pruning | Accumulated tests are pruned with a command | Change already pruned | integration | no | temporary project with archived changes, the pruning script run as a process with `--pending` or `--change`; text of the protocols, the agent definition and the command | — |
| e2e/pruning | Accumulated tests are pruned with a command | Named change without E2E runs | integration | no | temporary project with archived changes, the pruning script run as a process with `--pending` or `--change`; text of the protocols, the agent definition and the command | — |
| e2e/pruning | Accumulated tests are pruned with a command | Tests left for later become free | integration | no | temporary project with archived changes, the pruning script run as a process with `--pending` or `--change`; text of the protocols, the agent definition and the command | — |
| e2e/pruning | Accumulated tests are pruned with a command | Nothing to prune | integration | no | temporary project with archived changes, the pruning script run as a process with `--pending` or `--change`; text of the protocols, the agent definition and the command | — |
| e2e/pruning | Pruning keeps the results of open changes valid | Open change after another change's pruning | unit | yes | temporary project with an open change and its runs, an archived change whose test files are deleted and tagged, `check-e2e` in archive mode | — |
| e2e/stage | Test results stay valid until the code they tested changes | Rerun of a test fixed in its own file completes the stage | unit | no | temporary project with recorded runs and changed files, `check-e2e` in archive mode | — |
| e2e/stage | Test results stay valid until the code they tested changes | Shared E2E helper change needs every test again | unit | no | temporary project with recorded runs and changed files, `check-e2e` in archive mode | — |
| e2e/stage | Test results stay valid until the code they tested changes | Application fix needs every test again | unit | no | temporary project with recorded runs and changed files, `check-e2e` in archive mode | — |
| e2e/stage | Test results stay valid until the code they tested changes | Another change's test file deleted by pruning | unit | yes | temporary project with recorded runs and changed files, `check-e2e` in archive mode | — |
| e2e/stage | Test results stay valid until the code they tested changes | Pruned file the open change never ran | unit | yes | temporary project with recorded runs and changed files, `check-e2e` in archive mode | — |
| e2e/stage | E2E coverage is checked only before the archive | Archived change after pruning | integration | yes | temporary project with an archived pruned change and an open change, `doctor` and the archive gate run as processes | — |
| e2e/stage | E2E coverage is checked only before the archive | Open change still checked | integration | yes | temporary project with an archived pruned change and an open change, `doctor` and the archive gate run as processes | — |
| e2e/tests | Every e2e case gets an E2E test | E2E case without a test blocks the archive | unit | no | present `check-e2e` and archive gate tests | — |
| e2e/tests | Every e2e case gets an E2E test | Listed scenario without a test blocks the archive | unit | no | present `check-e2e` and archive gate tests | — |
| e2e/tests | Every e2e case gets an E2E test | Listed scenario that does not exist is reported | unit | no | present `check-e2e` and archive gate tests | — |
| e2e/tests | Every e2e case gets an E2E test | Unit test does not count as E2E coverage | unit | no | present `check-e2e` and archive gate tests | — |
| e2e/tests | Every e2e case gets an E2E test | Case that is not e2e needs no E2E test | unit | no | present `check-e2e` and archive gate tests | — |
| e2e/tests | Only scenarios that join the frontend and the real backend are listed for E2E | Main path listed | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/tests | Only scenarios that join the frontend and the real backend are listed for E2E | Field validation not listed | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/tests | Only scenarios that join the frontend and the real backend are listed for E2E | Change stamped before 0.9.0 | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/tests | Only scenarios that join the frontend and the real backend are listed for E2E | Access rights on a screen listed | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/tests | Only scenarios that join the frontend and the real backend are listed for E2E | Data across screens listed | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/tests | More than three E2E items in a capability are explained | Four listed scenarios | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/tests | More than three E2E items in a capability are explained | Three listed scenarios | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/tests | E2E tests are deleted only by pruning | Test of an open change | unit | no | text of the protocols, the agent definition and the command | — |
| e2e/tests | E2E tests are deleted only by pruning | Test of an archived change deleted in pruning | unit | no | text of the protocols, the agent definition and the command | — |
| test-cases/document | Test cases carry verification labels | Several labels on one case | unit | no | present `check-test-cases` tests | — |
| test-cases/document | Test cases carry verification labels | Missing label is reported | unit | no | present `check-test-cases` tests | — |
| test-cases/document | Test cases carry verification labels | Unknown label is reported | unit | no | present `check-test-cases` tests | — |
| test-cases/document | The e2e label is kept for the frontend with the real backend | Main path labelled e2e | unit | no | text of the protocols, the agent definition and the command | — |
| test-cases/document | The e2e label is kept for the frontend with the real backend | Boundary value labelled automated only | unit | no | text of the protocols, the agent definition and the command | — |
| test-cases/document | The e2e label is kept for the frontend with the real backend | Change stamped before 0.9.0 | unit | no | `test-cases.md` of a change stamped 0.8.1 passed to `check-test-cases`; text of the protocols, the agent definition and the command | — |
| test-cases/document | More than three e2e cases in a capability are explained | Four e2e cases | unit | no | text of the protocols, the agent definition and the command | — |
| test-cases/document | More than three e2e cases in a capability are explained | Three e2e cases | unit | no | text of the protocols, the agent definition and the command | — |
| test-cases/review | The AI QA reviewer reports an unneeded e2e label | Validation case labelled e2e | unit | no | text of the protocols, the agent definition and the command | — |
| test-cases/review | The AI QA reviewer reports an unneeded e2e label | Label removed in the review loop | unit | no | text of the protocols, the agent definition and the command | — |
| test-cases/review | The AI QA reviewer reports an unneeded e2e label | Main path labelled e2e | unit | no | text of the protocols, the agent definition and the command | — |
| test-cases/review | The AI QA reviewer reports an unneeded e2e label | Change stamped before 0.9.0 | unit | no | text of the protocols, the agent definition and the command | — |
| ui-sources/coverage | UI test cases carry the e2e label | UI case without e2e is reported | unit | no | present `check-test-cases` test, change stamped 0.8.1 | — |
| ui-sources/coverage | UI test cases carry the e2e label | UI case with automated and e2e passes | unit | no | present `check-test-cases` test | — |
| ui-sources/coverage | UI test cases carry the e2e label | One e2e case per UI scenario is enough | unit | no | temporary change stamped 0.9.0 with `ui-inventory.md` and `test-cases.md`, `check-test-cases` run on it | — |
| ui-sources/coverage | UI test cases carry the e2e label | UI scenario without any e2e case is reported | unit | no | temporary change stamped 0.9.0 with `ui-inventory.md` and `test-cases.md`, `check-test-cases` run on it | — |
| ui-sources/coverage | UI test cases carry the e2e label | Only e2e case of a UI scenario is not reported | unit | no | text of the protocols and the agent definition | — |

## Exclusions

| Capability | Scenario | Reason |
|---|---|---|
| None. | | |

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| e2e/pruning | The archive reminds the AI to prune | [desc] [Q1] [Q5] [Q8] |
| e2e/pruning | A change's E2E tests are the tests its runs recorded | [Q9] |
| e2e/pruning | Tests that open changes need are left out | [desc] |
| e2e/pruning | Tests are split into keep and delete | [desc] |
| e2e/pruning | Each test to delete names its coverage below the interface | [desc] [Q2] |
| e2e/pruning | Deletion only with the developer's consent | [desc] [Q4] |
| e2e/pruning | Snapshot steps of the visual check are always deleted | [desc] |
| e2e/pruning | Deleted tests leave the project | [desc] |
| e2e/pruning | Kept tests carry the regression tag | [desc] |
| e2e/pruning | Accepted cases are left as they are | [desc] |
| e2e/pruning | The pruning is recorded in the archived change | [desc] [Q8] |
| e2e/pruning | Accumulated tests are pruned with a command | [desc] [Q4] [Q9] |
| e2e/pruning | Pruning keeps the results of open changes valid | [desc] |
| e2e/stage | Test results stay valid until the code they tested changes | [desc] |
| e2e/stage | E2E coverage is checked only before the archive | [desc] |
| e2e/tests | Every e2e case gets an E2E test | [desc] [Q5] |
| e2e/tests | Only scenarios that join the frontend and the real backend are listed for E2E | [desc] [Q5] |
| e2e/tests | More than three E2E items in a capability are explained | [desc] [Q5] |
| e2e/tests | E2E tests are deleted only by pruning | [desc] [Q1] |
| test-cases/document | Test cases carry verification labels | [desc] [Q5] |
| test-cases/document | The e2e label is kept for the frontend with the real backend | [desc] [Q5] |
| test-cases/document | More than three e2e cases in a capability are explained | [desc] [Q5] |
| test-cases/review | The AI QA reviewer reports an unneeded e2e label | [desc] [Q3] [Q5] |
| ui-sources/coverage | UI test cases carry the e2e label | [Q10] |

## Environment

- Node and the pinned OpenSpec CLI 2.2.0; the tests build temporary projects with active and archived changes (`openspec/changes/archive/<date>-<name>/`), their `e2e.md`, `e2e-runs.json`, E2E test files in an `e2e/` folder and backend tests outside it. No Playwright run: the runs are written as JSON fixtures.
- The command is the full suite of `openspec/test-commands.md`; one file with `node --import ./tests/helpers/isolate-tmp.mjs --test tests/<name>.test.mjs`.
- Assumed without a question: the critical scenarios are those marked `yes` (the reminder, the coverage below the interface, tests of open changes left alone, the record check, the validity of open changes' results and the archived-change exemption); scenarios about the AI's behaviour are proven by tests that find the rule in `e2e.md`, `test-cases.md`, `review-test-cases.md`, `questions.md`, `testing.md`, the `test-cases-reviewer` definition and the `/sdd:e2e-prune` command; hook, `doctor` and archive-gate scenarios run them as processes, so they are `integration`; scenarios of modified requirements that keep their behaviour keep their present tests, which get the markers.
- Running application: no
