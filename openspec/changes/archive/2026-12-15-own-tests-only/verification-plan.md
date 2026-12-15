# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| e2e/tests | Only the failing tests run while they are fixed | Protocol limits reruns to the failing tests | unit | no | text of the installed protocols, schemas and agent definitions | — |
| e2e/tests | The E2E stage runs only the change's E2E tests | Another change's E2E test is not run | unit | yes | text of the installed protocols, schemas and agent definitions | — |
| e2e/tests | The E2E stage runs only the change's E2E tests | Protocol forbids a run of the whole folder | unit | no | text of the installed protocols, schemas and agent definitions | — |
| metarepo/apply | The change's own tests run per touched repository | Report with a section per repository | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| metarepo/apply | The change's own tests run per touched repository | Missing section blocks the archive | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| metarepo/apply | The change's own tests run per touched repository | Empty section is reported | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| metarepo/apply | The change's own tests run per touched repository | Root without tests reports no tests | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| metarepo/apply | The change's own tests run per touched repository | Section without a result is reported | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| metarepo/apply | The change's own tests run per touched repository | Repeated section is reported | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| metarepo/apply | The change's own tests run per touched repository | Failed result does not block by itself | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| metarepo/apply | The change's own tests run per touched repository | Repository named only in the plan needs no section | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| workflow/autonomous-apply | Implementation runs without the developer after planning | Planning complete, nothing blocks | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/autonomous-apply | Implementation runs without the developer after planning | No task for the developer in the task list | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/manual-checks | Implementation report | Report after the tasks | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/manual-checks | Implementation report | Report after the E2E stage | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/manual-checks | Implementation report | Report records the subagent runs | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/manual-checks | Implementation report | Missing subagent record does not block | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| workflow/subagent-apply | Changes started under older rules | Change stamped by an older kit | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/subagent-apply | Changes started under older rules | Change without a stamp | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/subagent-apply | The final group is run by the main agent | Final group | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/subagent-apply | Limits of an implementation subagent | Subagent definition states the limits | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/subagent-apply | Progress line after each subagent | Group finished, tests pass | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/subagent-apply | Progress line after each subagent | End run finished | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/subagent-apply | Progress line after each subagent | Full-suite subagent finished | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/subagent-apply | Progress line after each subagent | Group finished, tests fail | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/subagent-apply | Model of the implementation subagents | Model set in the project | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/subagent-apply | Model of the implementation subagents | No model set | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/subagent-apply | Model of the implementation subagents | Full-suite subagent ignores the setting | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/subagent-apply | Model of the implementation subagents | Kit update keeps the setting | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| workflow/subagent-apply | The change's own tests at the end are run by the main agent | End-of-apply suite passes | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/subagent-apply | The change's own tests at the end are run by the main agent | End-of-apply suite fails | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/subagent-apply | The change's own tests at the end are run by the main agent | Testing protocol agrees | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/task-groups | Final group depends on every other group | Final group depends on all | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/task-groups | Final group depends on every other group | Final group names no full suite | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | A task group runs only its own test files | Group runs its two test files | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | A task group runs only its own test files | Fix after a failing own test | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | A task group runs only its own test files | Change stamped by an older kit | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | Fix subagents run only the test files of their work | Review fix | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | The kit blocks the full suite inside an implementation subagent | Subagent runs the full suite | integration | yes | temporary project, then the hook, the check or the archive gate run for real | — |
| workflow/test-runs | The kit blocks the full suite inside an implementation subagent | Fix subagent at the end of apply | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| workflow/test-runs | The kit blocks the full suite inside an implementation subagent | Another kind of subagent | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| workflow/test-runs | The kit blocks the full suite inside an implementation subagent | Change stamped 0.6.1 | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| workflow/test-runs | The kit blocks the full suite inside an implementation subagent | Section of a meta-repository | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| workflow/test-runs | The kit blocks the full suite inside an implementation subagent | Main agent runs the full suite | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| workflow/test-runs | The kit blocks the full suite inside an implementation subagent | No commands file | integration | no | temporary project, then the hook, the check or the archive gate run for real | — |
| workflow/test-runs | A long run goes into the background | Full suite of 12 minutes | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | A long run goes into the background | Short one-file run stays in the foreground | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | A long run goes into the background | Failed-only run without a duration | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | A long run goes into the background | One-file run of 3 minutes | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | The change's own tests run once at the end | End run of the change's own test files | unit | yes | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | The change's own tests run once at the end | Only the failing files run again | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | The change's own tests run once at the end | Tests of two groups after a collision | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | The change's own tests run once at the end | E2E only after the end run | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | The full suite runs only at the developer's request | Developer asks for the full suite | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | The full suite runs only at the developer's request | Full suite on request without a duration | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | The full suite runs only at the developer's request | Apply ends without the full suite | unit | no | text of the installed protocols, schemas and agent definitions | — |
| workflow/test-runs | The full suite runs only at the developer's request | Archive needs no full-suite result | integration | yes | temporary project, then the hook, the check or the archive gate run for real | — |

## Exclusions

| Capability | Scenario | Reason |
|---|---|---|
| — | — | None. |

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| e2e/tests | Only the failing tests run while they are fixed | [desc] |
| e2e/tests | The E2E stage runs only the change's E2E tests | [desc] |
| metarepo/apply | The change's own tests run per touched repository | [desc] |
| workflow/autonomous-apply | Implementation runs without the developer after planning | [desc] |
| workflow/manual-checks | Implementation report | [desc] |
| workflow/subagent-apply | Changes started under older rules | [desc] |
| workflow/subagent-apply | The final group is run by the main agent | [desc] |
| workflow/subagent-apply | Limits of an implementation subagent | [desc] |
| workflow/subagent-apply | Progress line after each subagent | [desc] |
| workflow/subagent-apply | Model of the implementation subagents | [desc] |
| workflow/subagent-apply | The change's own tests at the end are run by the main agent | [desc] |
| workflow/task-groups | Final group depends on every other group | [desc] |
| workflow/test-runs | A task group runs only its own test files | [desc] |
| workflow/test-runs | Fix subagents run only the test files of their work | [desc] |
| workflow/test-runs | The kit blocks the full suite inside an implementation subagent | [desc] |
| workflow/test-runs | A long run goes into the background | [desc] |
| workflow/test-runs | The change's own tests run once at the end | [desc] |
| workflow/test-runs | The full suite runs only at the developer's request | [desc] |

## Environment

- Node and the pinned OpenSpec CLI 2.2.0; the tests build temporary projects with and without `openspec/test-commands.md` and `openspec/clones`, and read the kit's protocols, schemas and agent definitions.
- Running application: no
