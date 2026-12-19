# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| workflow/subagent-apply | Stops are relayed by the main agent | Requirement gap while another group runs | unit | no | installed kit text: `subagents.md` §7 (existing test kept) | — |
| workflow/subagent-apply | Stops are relayed by the main agent | Consent needed while another group runs | unit | no | installed kit text: `subagents.md` §7 (existing test kept) | — |
| workflow/subagent-apply | Stops are relayed by the main agent | Failing test with independent groups left | unit | no | installed kit text: `subagents.md` §7, `apply.md` §2 (existing test kept) | — |
| workflow/subagent-apply | Stops are relayed by the main agent | Failed start check | unit | no | installed kit text: `apply.md` §4 (existing test kept) | — |
| workflow/subagent-apply | Stops are relayed by the main agent | Failing check with independent groups left | unit | no | installed kit text: `subagents.md` §7, `apply.md` §2 | — |
| workflow/subagent-apply | Stops are relayed by the main agent | Run cut at the limit with independent groups left | unit | no | installed kit text: `subagents.md` §7, `apply.md` §2 | — |
| workflow/subagent-apply | The implementation subagent carries its own test rules | Definition holds the test rules | unit | yes | installed `.claude/agents/task-implementer.md`, section `## Tests` | — |
| workflow/subagent-apply | The implementation subagent carries its own test rules | Definition does not send the subagent to the testing protocol | unit | yes | installed `.claude/agents/task-implementer.md` | — |
| workflow/subagent-apply | The implementation subagent carries its own test rules | Hand-off does not send the subagent to the testing protocol | unit | yes | installed `openspec/protocols/subagents.md` | — |
| workflow/subagent-apply | The implementation subagent carries its own test rules | Testing protocol points to the definition | unit | no | installed `openspec/protocols/testing.md` §5 | — |
| workflow/test-commands | Test commands file | File with three commands | unit | no | `test-commands.md` text parsed by `lib/test-commands.mjs` (existing test kept) | — |
| workflow/test-commands | Test commands file | Line that is not a command item | unit | no | `test-commands.md` text parsed by `lib/test-commands.mjs` (existing test kept) | — |
| workflow/test-commands | Test commands file | Duration in another form | unit | no | `test-commands.md` text parsed by `lib/test-commands.mjs` (existing test kept) | — |
| workflow/test-commands | Test commands file | Same label twice | unit | no | `test-commands.md` text parsed by `lib/test-commands.mjs` (existing test kept) | — |
| workflow/test-commands | Test commands file | Quality checks stay in the instructions | unit | no | installed `testing.md` §8 (existing test kept) | — |
| workflow/test-commands | Test commands file | Quick check item with the placeholder | unit | no | `test-commands.md` text parsed by `lib/test-commands.mjs` | — |
| workflow/test-commands | Test commands file | Quick check item without the placeholder | unit | yes | `test-commands.md` text parsed by `lib/test-commands.mjs` | — |
| workflow/test-commands | Test commands file | Quick check item with a duration | unit | no | `test-commands.md` text parsed by `lib/test-commands.mjs` | — |
| workflow/test-commands | The quick-check command takes the changed files | Paths replace the placeholder | unit | no | `quickCheckLine` of `lib/test-commands.mjs` with two paths | — |
| workflow/test-commands | The quick-check command takes the changed files | Quick check in a repository section | unit | no | root `test-commands.md` with `backend` and `frontend` sections, parsed by `lib/test-commands.mjs` | — |
| workflow/test-commands | The quick-check command takes the changed files | Paths from the clone's root | unit | no | installed `testing.md` §8 and `metarepo.md` §4 | — |
| workflow/test-commands | Only the developer adds the quick check | Draft holds no quick check | unit | no | installed `testing.md` §8 | — |
| workflow/test-commands | Only the developer adds the quick check | Ready message proposes no quick check | unit | no | installed `testing.md` §8 and `apply.md` §9 | — |
| workflow/test-runs | A task group runs only its own test files | Group runs its two test files | unit | no | installed `task-implementer.md` `## Tests` and `testing.md` §5 (existing test kept) | — |
| workflow/test-runs | A task group runs only its own test files | Fix after a failing own test | unit | no | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A task group runs only its own test files | Change stamped by an older kit | unit | no | installed `testing.md` §5 (existing test kept) | — |
| workflow/test-runs | Fix subagents run only the test files of their work | Review fix | unit | no | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | Fix subagents run only the test files of their work | End-run fix with a failed-only command in the file | unit | no | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A long run goes into the background | Full suite of 12 minutes | unit | no | installed `testing.md` §5 and §6 (existing test kept) | — |
| workflow/test-runs | A long run goes into the background | Short one-file run stays in the foreground | unit | no | installed `testing.md` §5 (existing test kept) | — |
| workflow/test-runs | A long run goes into the background | Failed-only run without a duration | unit | no | installed `testing.md` §5 | — |
| workflow/test-runs | A long run goes into the background | One-file run of 3 minutes | unit | no | installed `testing.md` §5 | — |
| workflow/test-runs | The change's own tests run once at the end | End run of the change's own test files | unit | no | installed `testing.md` §6 (existing test kept) | — |
| workflow/test-runs | The change's own tests run once at the end | Only the failing files run again | unit | no | installed `testing.md` §6 (existing test kept) | — |
| workflow/test-runs | The change's own tests run once at the end | Tests of two groups after a collision | unit | no | installed `testing.md` §5 (existing test kept) | — |
| workflow/test-runs | The change's own tests run once at the end | E2E only after the end run | unit | no | installed `apply.md` and `e2e.md` (existing test kept) | — |
| workflow/test-runs | A subagent runs its tests in the foreground | One-file run without a duration in a subagent | unit | yes | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A subagent runs its tests in the foreground | One-file run of 3 minutes in a subagent | unit | no | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A subagent runs its tests in the foreground | The kit lets the foreground run pass | integration | yes | test-run-guard run as a process on a temporary project with `One file — 3 min` and `Full suite — 12 min`, `agent_type: task-implementer`, no background flag | — |
| workflow/test-runs | A subagent does not start a run longer than its time limit | Command written as longer than 10 minutes | unit | yes | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A subagent does not start a run longer than its time limit | Command written as exactly 10 minutes | unit | no | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A subagent does not start a run longer than its time limit | Run that reaches the time limit | unit | no | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A subagent does not start a run longer than its time limit | E2E rerun of an E2E fix subagent | unit | no | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A subagent does not start a run longer than its time limit | Quick check written as longer than 10 minutes | unit | no | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | The main agent handles a time-limit stop like a command stop | Run cut at the limit | unit | no | installed `subagents.md` §7 and `apply.md` §2 | — |
| workflow/test-runs | A subagent runs quality checks only through the quick check | Group with a quick check | unit | yes | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A subagent runs quality checks only through the quick check | Group without a quick check | unit | yes | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A subagent runs quality checks only through the quick check | No changed file left | unit | yes | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A subagent runs quality checks only through the quick check | Fix subagent with a quick check | unit | no | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A subagent runs quality checks only through the quick check | Result in the subagent's report | unit | no | installed `task-implementer.md` (report line) | — |
| workflow/test-runs | A subagent runs quality checks only through the quick check | Quick check command that does not start | unit | no | installed `task-implementer.md` `## Tests` and `testing.md` §8 | — |
| workflow/test-runs | A subagent runs quality checks only through the quick check | Full quality checks stay in the end run | unit | no | installed `testing.md` §6 | — |
| workflow/test-runs | A quick check fails only with a non-zero exit status | Warnings with exit status 0 | unit | yes | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A quick check fails only with a non-zero exit status | Error with a non-zero exit status | unit | no | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A failing quick check has its own two fix attempts | Quick check fixed at the first attempt | unit | no | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A failing quick check has its own two fix attempts | Separate attempt budget | unit | no | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A failing quick check has its own two fix attempts | Test fails after a quick-check fix | unit | yes | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A failing quick check has its own two fix attempts | Check still failing after two attempts | unit | no | installed `task-implementer.md` `## Tests` and `subagents.md` §7 | — |
| workflow/test-runs | Test output goes to a log file | One-file run with a log file | unit | yes | installed `task-implementer.md` `## Tests` and `testing.md` §5 | — |
| workflow/test-runs | Test output goes to a log file | No log file in the project folder | unit | no | installed `task-implementer.md` `## Tests` and `testing.md` §5: the log folder is the system temporary folder | — |
| workflow/test-runs | Test output goes to a log file | Two parallel groups | unit | no | installed `task-implementer.md` `## Tests`: the name of its own | — |
| workflow/test-runs | Test output goes to a log file | Full suite with its output in a log file inside a subagent | integration | yes | test-run-guard run as a process: `make test > /tmp/x.log 2>&1` with `agent_type: task-implementer` | — |
| workflow/test-runs | Test output goes to a log file | Full suite with its output in a log file in the background | integration | no | test-run-guard run as a process: the same command from the main agent with the background flag | — |
| workflow/test-runs | No rerun only to see the output | Failure without its details at the end of the log | unit | no | installed `task-implementer.md` `## Tests` and `testing.md` §5 | — |
| workflow/test-runs | No rerun only to see the output | Rerun after the environment was fixed | unit | no | installed `testing.md` §5 | — |
| workflow/test-runs | No rerun only to see the output | Rerun after a wait for the shared test database | unit | no | installed `testing.md` §5 | — |
| workflow/test-runs | No rerun only to see the output | Rerun after the developer's answer to a stop | unit | no | installed `testing.md` §5 | — |
| workflow/test-runs | A rerun after a fix runs only what failed | Rerun inside a subagent | unit | yes | installed `task-implementer.md` `## Tests` | — |
| workflow/test-runs | A rerun after a fix runs only what failed | Main agent after the end-run fix | unit | no | installed `testing.md` §6 and `subagents.md` §8 | — |
| workflow/test-runs | A rerun after a fix runs only what failed | Main agent reruns the full suite's failures | unit | no | installed `testing.md` §5 | — |
| workflow/test-runs | A rerun after a fix runs only what failed | No failed-only run while a subagent runs | unit | no | installed `testing.md` §5 | — |
| workflow/test-runs | The lighter test rules apply to every change | Change stamped 0.12.0 after the update | unit | no | installed `testing.md` and `task-implementer.md`: no kit version near the new rules | — |

## Exclusions

| Capability | Scenario | Reason |
|---|---|---|
| — | — | None. |

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| workflow/subagent-apply | Stops are relayed by the main agent | [Q22][Q25] |
| workflow/subagent-apply | The implementation subagent carries its own test rules | [Q8][Q30][D1] |
| workflow/test-commands | Test commands file | [Q3][Q4][Q11] |
| workflow/test-commands | The quick-check command takes the changed files | [Q4][Q11][Q12][Q26] |
| workflow/test-commands | Only the developer adds the quick check | [Q17] |
| workflow/test-runs | A task group runs only its own test files | [Q6][Q19] |
| workflow/test-runs | Fix subagents run only the test files of their work | [Q19] |
| workflow/test-runs | A long run goes into the background | [Q7] |
| workflow/test-runs | The change's own tests run once at the end | [Q3][Q16] |
| workflow/test-runs | A subagent runs its tests in the foreground | [Q7][Q28][D1] |
| workflow/test-runs | A subagent does not start a run longer than its time limit | [Q14][Q23][Q28] |
| workflow/test-runs | The main agent handles a time-limit stop like a command stop | [Q25] |
| workflow/test-runs | A subagent runs quality checks only through the quick check | [Q3][Q12][Q13][Q20][Q21] |
| workflow/test-runs | A quick check fails only with a non-zero exit status | [Q29] |
| workflow/test-runs | A failing quick check has its own two fix attempts | [Q22][Q27] |
| workflow/test-runs | Test output goes to a log file | [Q5][Q15][Q24][D1] |
| workflow/test-runs | No rerun only to see the output | [Q5][Q18][D1] |
| workflow/test-runs | A rerun after a fix runs only what failed | [Q6][Q16][Q19] |
| workflow/test-runs | The lighter test rules apply to every change | [Q9] |

## Environment

- The kit's own test suite (`node --test`) with the pinned OpenSpec CLI; protocol and definition texts are read from
  a fresh install of the kit into a temporary project, as the existing protocol tests do.
- The hook tests run `test-run-guard.mjs` as a process with a hook input on standard input and a temporary project
  holding `openspec/test-commands.md`.
- Assumed without a question: behaviour scenarios of the agent (what a subagent runs) are verified by unit tests on
  the installed text that states the rule with the scenario's example, because the kit holds these rules only as text;
  every scenario is critical where a broken rule would bring back the measured waste (quick checks, foreground runs,
  log file, rerun) or the 59 subagent reads of `testing.md`.
- Running application: no
