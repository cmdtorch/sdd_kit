# Tasks

## 1. The `Quick check` item in the parser

Depends on: none
Area: kit/openspec/tooling/lib/test-commands.mjs, tests/test-commands.test.mjs
Shared: none

- [x] 1.1 Write failing unit tests in `tests/test-commands.test.mjs` for "Quick check item with the placeholder", "Quick check item without the placeholder", "Quick check item with a duration", "Paths replace the placeholder" and "Quick check in a repository section" of `workflow/test-commands`, each with its `@scenario` marker, and verify they fail
- [x] 1.2 Add `Quick check` to `LABELS` and the exports `quickCheck(parsed, repository)` and `quickCheckLine(command, files)` to `lib/test-commands.mjs` as design.md *The `Quick check` item in the parser* says; verify `tests/test-commands.test.mjs` passes, the existing tests for "File with three commands", "Line that is not a command item", "Duration in another form" and "Same label twice" included

## 2. test-run-guard message and log-file runs

Depends on: none
Area: kit/openspec/tooling/hooks/test-run-guard.mjs, tests/test-run-guard.test.mjs
Shared: none

- [x] 2.1 Write tests in `tests/test-run-guard.test.mjs` for "The kit lets the foreground run pass", "Full suite with its output in a log file inside a subagent" and "Full suite with its output in a log file in the background" of `workflow/test-runs`, each with its marker, and change the subagent-message assertion to "each with the one-file command" without "or only the failed tests"; verify the message test fails
- [x] 2.2 Change the subagent message of `test-run-guard.mjs` as design.md *test-run-guard keeps its logic; one message changes* says, with no change to the matching; verify `tests/test-run-guard.test.mjs` passes

## 3. The subagent's `## Tests` section

Depends on: none
Area: kit/claude/agents/task-implementer.md, tests/task-implementer-tests.test.mjs, tests/subagents-protocol.test.mjs
Shared: none

- [x] 3.1 Write failing tests in a new `tests/task-implementer-tests.test.mjs` on the installed `.claude/agents/task-implementer.md` for "Definition holds the test rules" and "Definition does not send the subagent to the testing protocol" of `workflow/subagent-apply`, and for the subagent scenarios of `workflow/test-runs`: "Fix after a failing own test", "Review fix", "End-run fix with a failed-only command in the file", "One-file run without a duration in a subagent", "One-file run of 3 minutes in a subagent", "Command written as longer than 10 minutes", "Command written as exactly 10 minutes", "Run that reaches the time limit", "E2E rerun of an E2E fix subagent", "Quick check written as longer than 10 minutes", "Rerun inside a subagent", "One-file run with a log file", "No log file in the project folder", "Two parallel groups"; verify they fail
- [x] 3.2 Add to the same file failing tests for the quick-check scenarios of `workflow/test-runs`: "Group with a quick check", "Group without a quick check", "No changed file left", "Fix subagent with a quick check", "Result in the subagent's report", "Quick check command that does not start", "Warnings with exit status 0", "Error with a non-zero exit status", "Quick check fixed at the first attempt", "Separate attempt budget", "Test fails after a quick-check fix"; verify they fail
- [x] 3.3 Rewrite `kit/claude/agents/task-implementer.md` with the section `## Tests` as design.md *The subagent's rules live in `task-implementer.md`* says, removing the line that sends the subagent to `testing.md` and the line on background runs, and keeping every limit and the E2E fix rule; update the definition assertions of `tests/subagents-protocol.test.mjs` that quote removed lines; verify `tests/task-implementer-tests.test.mjs` and `tests/subagents-protocol.test.mjs` pass

## 4. Main-agent protocols

Depends on: 3
Area: kit/openspec/protocols/testing.md, kit/openspec/protocols/subagents.md, kit/openspec/protocols/apply.md, tests/test-runs-protocol.test.mjs, tests/test-commands-protocol.test.mjs, tests/subagents-protocol.test.mjs, tests/apply-protocol.test.mjs
Shared: none

- [x] 4.1 Write failing tests in `tests/test-runs-protocol.test.mjs` for "Failed-only run without a duration", "One-file run of 3 minutes", "Full quality checks stay in the end run", "Failure without its details at the end of the log", "Rerun after the environment was fixed", "Rerun after a wait for the shared test database", "Rerun after the developer's answer to a stop", "Main agent after the end-run fix", "Main agent reruns the full suite's failures", "No failed-only run while a subagent runs" and "Change stamped 0.12.0 after the update" of `workflow/test-runs`; verify they fail
- [x] 4.2 Write failing tests in `tests/test-commands-protocol.test.mjs` for "Paths from the clone's root", "Draft holds no quick check" and "Ready message proposes no quick check" of `workflow/test-commands`, and in `tests/subagents-protocol.test.mjs` for "Failing check with independent groups left", "Run cut at the limit with independent groups left", "Hand-off does not send the subagent to the testing protocol" and "Testing protocol points to the definition" of `workflow/subagent-apply` and "Run cut at the limit" and "Check still failing after two attempts" of `workflow/test-runs`; verify they fail
- [x] 4.3 Rewrite `testing.md` §5, §6 and §8, `subagents.md` (opening paragraph, §7, §8) and `apply.md` §2 as design.md *Where each main-agent rule goes* says, with no kit version on the new rules; update the assertions of the area's tests that quote replaced text; verify every test file of the area passes

## 5. Documentation and release entry

Depends on: 1, 2, 3, 4
Area: docs/how-it-works.md, docs/decisions.md, docs/guide/, site/src/content/docs/, README.md, CHANGELOG.md, package.json, kit/openspec/tooling/kit.json
Shared: dependencies

- [x] 5.1 Update `docs/how-it-works.md` (the `Quick check` item, the subagent's `## Tests` section, the log file, the foreground runs and the two new stops), `docs/guide/workflow.md` and the site pages `practices/keeping-it-fast.md` and `reference/hooks-and-gates.md`; verify the kit test that checks `docs/how-it-works.md` passes
- [x] 5.2 Add R88 to `docs/decisions.md` (the lighter test loop without a stamp gate, as R81) and `## 0.13.0 — <date>` without **Breaking** to `CHANGELOG.md`, and set the version 0.13.0 in `package.json`, `kit/openspec/tooling/kit.json` and the install tags of the docs; verify `tests/release.test.mjs` passes

## 6. Integration

Depends on: 1, 2, 3, 4, 5

- [x] 6.1 Run the `test-reviewer` subagent on the change and fix its blocker and major findings (`openspec/protocols/review-tests.md`)
- [x] 6.2 Run the change's own test files (every test file the change created or changed) with the one-file command of `openspec/test-commands.md`, and fix what fails
- [x] 6.3 Write `apply-report.md` (`openspec/protocols/apply.md` section 7) and run `node openspec/tooling/checks/check-traceability.mjs --change lighter-test-loop --markers`, and fix what it reports

## Workflow follow-up

- Archive the change; then update by hand the Purpose of the main spec `workflow/test-runs`: a long run no longer "never ends at the tool time limit without a result"; a subagent run that reaches the 10-minute limit ends with a stop report.
- Refresh the installed copy with `node installer/sdd-kit.mjs update --yes`, commit, and open a pull request.
