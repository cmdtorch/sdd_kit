# Test review — lighter-test-loop

Verdict: READY

Round 2. Scope: all 72 scenarios from `review-input.mjs` and their marked tests. Every planned scenario has a
marked test. The six main files pass: `task-implementer-tests` 16, `test-runs-protocol` 40, `subagents-protocol` 61,
`test-commands` 17, `test-commands-protocol` 29, `test-run-guard` 26 (0 fail, 0 skipped, 0 todo).

Round-1 findings:

- T1 (major) is fixed. `tests/task-implementer-tests.test.mjs:176` now asserts the main-agent rule. It checks the
  "Test command" stop of `apply.md` ("show the developer the command and that output ... do not edit the file"), which
  now names the quick-check command. It also checks `subagents.md` §7 ("a quick-check command that does not start
  before any file is checked is this stop too" and "then show the developer the command and its output").
- T3 (minor) is fixed. `tests/test-runs-protocol.test.mjs:347` asserts that each anchor exists before it slices.
- T4 (minor) is fixed. `tests/task-implementer-tests.test.mjs:192` also asserts the first fix attempt for the
  quick check.
- T2 (minor) stays open. See the table.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T2 | minor | tests/subagents-protocol.test.mjs:367 | workflow/subagent-apply :: Testing protocol points to the definition | The test checks only the bold titles of the `testing.md` §5 bullets for long runs, the log file and no rerun for output. | If the body of the "Test output in a log file" bullet is emptied, this test still passes. Other tests in `test-runs-protocol.test.mjs` catch it, so the risk is low. | Assert one key phrase from each bullet body, e.g. "to a new log file in the system temporary folder". |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
