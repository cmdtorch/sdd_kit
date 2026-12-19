# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| e2e/pruning | Tests that open changes need are left out | File shared with an open change | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/pruning | Each test to delete names its coverage below the interface | Covered by a backend test | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/pruning | Each test to delete names its coverage below the interface | Same behaviour without the reference | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/pruning | Each test to delete names its coverage below the interface | Reference only in another E2E test | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/pruning | Each test to delete names its coverage below the interface | Case reference below the interface does not cover | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/pruning | Kept tests carry the regression tag | Main-path test kept | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/pruning | Kept tests carry the regression tag | Uncovered test the developer keeps | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | A case of the E2E stage is a listed scenario | Accepted case names a listed scenario | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | The E2E stage runs after the implementation and gates the archive | Archive is blocked before the first E2E run | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | The E2E stage runs after the implementation and gates the archive | Failing listed scenario blocks the archive | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | The E2E stage runs after the implementation and gates the archive | Green run with an accepted scenario allows the archive | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | The E2E stage runs after the implementation and gates the archive | Clarify change without E2E archives as before | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | The E2E stage runs after the implementation and gates the archive | Lean change without E2E archives as before | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | Each change decides whether it needs E2E | Web change in a monorepo gets the E2E question | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | Each change decides whether it needs E2E | Lean change is asked before the implementation | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | Each change decides whether it needs E2E | Unknown mode is reported | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | Skipped E2E is marked and listed for QA | Skipped E2E does not block the archive | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | Skipped E2E is marked and listed for QA | Developer skips E2E on purpose | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | Skipped E2E is marked and listed for QA | Skip before the stage lists the listed scenarios for QA | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | Skipped E2E is marked and listed for QA | Skipped E2E lists the e2e cases for QA | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | E2E coverage is checked only before the archive | Archived change after pruning | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/stage | E2E coverage is checked only before the archive | Open change still checked | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | Case references are no longer read | File with only a case reference is not selected | unit | yes | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | Case references are no longer read | Case reference raises no warning | unit | yes | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | Case references are no longer read | Case reference does not cover a listed scenario | unit | yes | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | Every listed scenario gets an E2E test | Listed scenario without a test blocks the archive | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | Every listed scenario gets an E2E test | Listed scenario that does not exist is reported | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | Every listed scenario gets an E2E test | Unit test does not count as E2E coverage | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | Every listed scenario gets an E2E test | Scenario that is not listed needs no E2E test | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | E2E runs select only the change's own test files | Another change's E2E test is not run | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | E2E runs select only the change's own test files | Protocol forbids a run of the whole folder | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | E2E runs select only the change's own test files | Title filter stays within the change's files | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | E2E runs select only the change's own test files | Options keep the selection | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | E2E runs select only the change's own test files | Files named after the separator are run as given | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | E2E runs select only the change's own test files | The output names the selected files | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | E2E runs select only the change's own test files | No E2E test of the change yet | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | E2E runs select only the change's own test files | A file with a similar name is not run | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | E2E runs select only the change's own test files | A file in a subfolder keeps its folder | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| e2e/tests | E2E runs select only the change's own test files | A file of the same name in a subfolder is not run | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| hub/answers | Rounds and confirmations after a pull | Pull closes the Main round | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| hub/answers | Rounds and confirmations after a pull | Changed answer in a confirmed old round | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| hub/answers | Rounds and confirmations after a pull | Pulled answer differs from what an artifact was written from | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| hub/upload | Which changes are uploaded | Clarify change with questions | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| hub/upload | Which changes are uploaded | Old change without a stamp | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| hub/upload | Which changes are uploaded | Lean change | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| kit/openspec-cli | Update stops on open changes of a removed schema | Open change on a removed schema stops the update | integration | yes | a temporary project installed with the kit, with changes on `clarify-qa`, `clarify-ai-qa` and `clarify` | — |
| kit/openspec-cli | Update stops on open changes of a removed schema | Archived change on a removed schema does not stop the update | integration | yes | a temporary project installed with the kit, with changes on `clarify-qa`, `clarify-ai-qa` and `clarify` | — |
| kit/openspec-cli | Update stops on open changes of a removed schema | Every open change on a removed schema is named | integration | yes | a temporary project installed with the kit, with changes on `clarify-qa`, `clarify-ai-qa` and `clarify` | — |
| kit/openspec-cli | Update stops on open changes of a removed schema | Switched change no longer stops the update | integration | yes | a temporary project installed with the kit, with changes on `clarify-qa`, `clarify-ai-qa` and `clarify` | — |
| kit/openspec-cli | Update stops on open changes of a removed schema | Update without --yes stops the same way | integration | yes | a temporary project installed with the kit, with changes on `clarify-qa`, `clarify-ai-qa` and `clarify` | — |
| kit/openspec-cli | Update stops on open changes of a removed schema | Change without a readable schema does not stop the update | integration | yes | a temporary project installed with the kit, with changes on `clarify-qa`, `clarify-ai-qa` and `clarify` | — |
| metarepo/e2e | The E2E question for changes that touch the web interface | Protocol asks only for interface changes | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| metarepo/e2e | The E2E question for changes that touch the web interface | Skipped stage without interface passes | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| metarepo/e2e | E2E tests live in the root and prove the whole application | Root E2E test proves a frontend scenario | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| metarepo/e2e | E2E tests live in the root and prove the whole application | Root E2E test does not close a backend integration row | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| metarepo/e2e | E2E tests live in the root and prove the whole application | Clone Playwright test does not count | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| metarepo/e2e | E2E tests live in the root and prove the whole application | Test folder inside a clone is reported | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| metarepo/test-discovery | Marked tests are found inside the clones | Committed test in a clone closes a scenario | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| metarepo/test-discovery | Marked tests are found inside the clones | Uncommitted test in a clone closes a scenario | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| metarepo/test-discovery | Marked tests are found inside the clones | File ignored by the clone is not read | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| metarepo/test-discovery | Marked tests are found inside the clones | Clone's own OpenSpec folder is not read | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| metarepo/test-discovery | Marked tests are found inside the clones | Root ignore pattern excludes a clone path | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| questions/depth | Three depth levels on clarify | Level not chosen | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| questions/depth | Three depth levels on clarify | Missing level line | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| questions/depth | Three depth levels on clarify | Unknown level | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| questions/depth | Three depth levels on clarify | Older change keeps its depth names | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| questions/recommendations | A clarify question carries a recommended option when there is a basis | Recommendation from the code | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| questions/recommendations | A clarify question carries a recommended option when there is a basis | No basis, no recommendation | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| questions/recommendations | A clarify question carries a recommended option when there is a basis | Several recommended options | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| questions/recommendations | A clarify question carries a recommended option when there is a basis | Older change has no recommendations | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| questions/rounds | Earlier changes keep their rounds | Older change still needs the confirmation | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| ui-sources/screenshots | Screenshots switch the UI mode on | Change without screenshots needs no inventory | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| ui-sources/screenshots | Screenshots switch the UI mode on | Notes file alone does not switch the mode on | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| ui-sources/screenshots | Screenshots switch the UI mode on | Deleting every screenshot switches the mode off | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| ui-sources/screenshots | Screenshots switch the UI mode on | One screenshot switches the mode on | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/autonomous-apply | Implementation runs without the developer after planning | Planning complete, nothing blocks | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/autonomous-apply | Implementation runs without the developer after planning | No task for the developer in the task list | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/environment-check | Early start check right after the Main round on clarify | Application starts during planning | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/environment-check | Early start check right after the Main round on clarify | Change that does not need the application | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/environment-check | Early start check right after the Main round on clarify | No start instructions | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/environment-check | Early start check right after the Main round on clarify | Start command without an address | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/environment-check | Early start check right after the Main round on clarify | Meta-repository | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/environment-check | Failed start is decided by the developer | Ports unreachable | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/environment-check | Failed start is decided by the developer | Developer switches off E2E | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/environment-check | Failed start is decided by the developer | Developer skips E2E deliberately | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/environment-check | Failed start is decided by the developer | Developer chooses to fix inside the project | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/environment-check | Failed start is decided by the developer | Fix outside the project | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/environment-check | Failed start is decided by the developer | Developer skips the integration checks | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/manual-checks | Manual verification rows only with a reason | Manual row with a reason | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/manual-checks | Manual verification rows only with a reason | Manual row without a reason | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/manual-checks | Manual verification rows only with a reason | Lean change with a manual row | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/manual-checks | Manual verification rows only with a reason | Effort given as the reason | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/manual-checks | Unverified automated checks need consent to archive | Unverified scenario with consent | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/manual-checks | Unverified automated checks need consent to archive | Unverified scenario without consent | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/manual-checks | List for QA | Manual check entry | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/manual-checks | List for QA | Check that could not run | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/planning-flow | Planning of clarify and lean changes goes on without a command | Next artifact is written without a command | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/planning-flow | Planning of clarify and lean changes goes on without a command | Technical round is prepared next | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/planning-flow | Planning of clarify and lean changes goes on without a command | Lean change goes on | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/planning-flow | Planning of clarify and lean changes goes on without a command | Change not touched in this session is left alone | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/planning-flow | Planning of clarify and lean changes goes on without a command | Older change is not continued | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/planning-flow | Planning of clarify and lean changes goes on without a command | Unstamped change is not continued | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/schema-starter | Creating a change without a schema starts the menu | Unnamed schema is blocked | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/schema-starter | Creating a change without a schema starts the menu | Unnamed schema through the wrapper is blocked | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/schema-starter | Creating a change without a schema starts the menu | Schema named with a space is not blocked | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/schema-starter | Creating a change without a schema starts the menu | Schema named with an equals sign is not blocked | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/schema-starter | Creating a change without a schema starts the menu | Unknown schema is passed through | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/schema-starter | The menu asks the depth level | Choosing the high level | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/schema-starter | The menu asks the depth level | Medium is marked as recommended | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/schema-starter | The menu asks the depth level | Only depth levels are offered | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/subagent-apply | Limits of an implementation subagent | Subagent definition states the limits | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/subagent-delegation | Decisions and artifacts stay with the main agent | Reading subagent proposes a decision | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/subagent-delegation | Decisions and artifacts stay with the main agent | Protocol limits what is delegated | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/task-groups | Group plan lines | Tasks instruction shows the plan lines | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/task-groups | Group plan lines | Group with its plan lines | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/task-groups | Every task group names its shared resources | Tasks instruction lists the shared resources | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/task-groups | Every task group names its shared resources | Group installs a library | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/task-groups | Every task group names its shared resources | Group whose tests use the database | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/task-groups | Group size limit | Tasks instruction states the limit | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/task-groups | Group size limit | Large group is split | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/task-groups | Group size limit | Group above the limit is not blocked | integration | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/test-commands | The test-commands file is proposed right after the Main round | First change of a project | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/test-commands | The test-commands file is proposed right after the Main round | File already exists | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |
| workflow/test-commands | The test-commands file is proposed right after the Main round | Tool list and commands in one message | unit | no | the existing test projects of `tests/helpers/` and the kept fixtures | — |

## Exclusions

None.

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| e2e/pruning | Tests that open changes need are left out | [Q2] |
| e2e/pruning | Each test to delete names its coverage below the interface | [Q2] |
| e2e/pruning | Kept tests carry the regression tag | [Q2] |
| e2e/stage | A case of the E2E stage is a listed scenario | [Q2] |
| e2e/stage | The E2E stage runs after the implementation and gates the archive | [Q2] |
| e2e/stage | Each change decides whether it needs E2E | [Q2] |
| e2e/stage | Skipped E2E is marked and listed for QA | [Q2] |
| e2e/stage | E2E coverage is checked only before the archive | [Q2] |
| e2e/tests | Case references are no longer read | [Q4] |
| e2e/tests | Every listed scenario gets an E2E test | [Q2] |
| e2e/tests | E2E runs select only the change's own test files | [Q2] |
| hub/answers | Rounds and confirmations after a pull | [Q2] |
| hub/upload | Which changes are uploaded | [Q2] |
| kit/openspec-cli | Update stops on open changes of a removed schema | [Q3] |
| metarepo/e2e | The E2E question for changes that touch the web interface | [Q2] |
| metarepo/e2e | E2E tests live in the root and prove the whole application | [Q2] |
| metarepo/test-discovery | Marked tests are found inside the clones | [Q2] |
| questions/depth | Three depth levels on clarify | [Q2] |
| questions/recommendations | A clarify question carries a recommended option when there is a basis | [Q2] |
| questions/rounds | Earlier changes keep their rounds | [Q2] |
| ui-sources/screenshots | Screenshots switch the UI mode on | [Q2] |
| workflow/autonomous-apply | Implementation runs without the developer after planning | [Q2] |
| workflow/environment-check | Early start check right after the Main round on clarify | [Q2] |
| workflow/environment-check | Failed start is decided by the developer | [Q2] |
| workflow/manual-checks | Manual verification rows only with a reason | [Q2] |
| workflow/manual-checks | Unverified automated checks need consent to archive | [Q2] |
| workflow/manual-checks | List for QA | [Q2] |
| workflow/planning-flow | Planning of clarify and lean changes goes on without a command | [Q2] |
| workflow/schema-starter | Creating a change without a schema starts the menu | [Q2] |
| workflow/schema-starter | The menu asks the depth level | [Q2] |
| workflow/subagent-apply | Limits of an implementation subagent | [Q2] |
| workflow/subagent-delegation | Decisions and artifacts stay with the main agent | [Q2] |
| workflow/task-groups | Group plan lines | [Q2] |
| workflow/task-groups | Every task group names its shared resources | [Q2] |
| workflow/task-groups | Group size limit | [Q2] |
| workflow/test-commands | The test-commands file is proposed right after the Main round | [Q2] |

## Environment

- Node.js 22.12 or later and the pinned OpenSpec CLI 2.2.0 (some tests run it). No service and no running application.
- Most scenarios are existing behaviour rewritten without test cases: their tests already exist and are updated, not
  rewritten; a test of a removed requirement is deleted with it.
- Assumed without a question: the update guard and the end of `@case` reading are critical, because they decide
  whether a project can update and whether old tests break anything; every scenario is automated; the end run covers
  the test files the change touches, each with the one-file command.
- Running application: no
