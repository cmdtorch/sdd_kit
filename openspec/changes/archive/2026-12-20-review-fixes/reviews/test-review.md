# Test review — review-fixes

Verdict: READY

All 10 scenarios have a marked test that asserts every THEN / AND on an observable outcome with exact values.
The marked tests were run: tests/profiler-change.test.mjs and tests/profiler-report.test.mjs (61 pass),
the 'a removed default schema is reset' suite in tests/installer.test.mjs (4 pass). No skipped tests.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T1 | minor | tests/installer.test.mjs:859 | clarify-ai-qa default is reset on install | The requirement says install and update "SHALL print a warning that names the old value"; the install test asserts the reset and the absence of "it is not spec-driven", but not the warning. The scenario's THEN does not ask for it, so this is a gap against the requirement text only. | If install reset `clarify-ai-qa` silently (no warning), this test still passes. | Assert one `warning:` line that names `"clarify-ai-qa"` and `"clarify"`, as the update test does. |
| T2 | minor | tests/profiler-report.test.mjs:448 | Subagents of both copies count once | The GIVEN ("each copy holds the subagent `v1`") is not checked; it relies on the helper writing the subagent file on both `log.write` calls. | If the helper or fixture stopped writing `s1/subagents/agent-v1.jsonl` into `app-2/`, the test would no longer prove de-duplication (one copy only gives the same numbers) and still pass. | Assert that the subagent file exists under both `app/s1/subagents/` and `app-2/s1/subagents/`. |
| T3 | minor | tests/profiler-change.test.mjs:222 | Reading an archived change is not work on it | The AND "the report names no other change for that session" is asserted through `otherChanges()`, not the report. This matches the planned unit level. | A report that took other changes from another source than `otherChanges()` would not be caught. Low risk: the report uses that function. | None needed; optional report-level check. |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
