# Test review — profiler-question-wait

Verdict: READY

Scope: the only new scenario is "A question through the question tool". The other six scenarios of
"Waiting for a human and breaks" keep their tests from the archived change `session-profiler`; their
markers resolve (review-input lists a test for each one) and the changed code does not touch their paths.

Checks done:

- `tests/profiler-timeline.test.mjs:286` builds a synthetic log through the real `sessionLog` helper and runs
  the real `buildEvents` and `timeKinds` (nothing is mocked), with the default threshold.
- It asserts exact values for both cases: 10 minutes -> `waiting` 600000 ms, `breaks` 0, `tools` 0;
  3 days -> `breaks` 3 days, `waiting` 0, `tools` 0. Every THEN / AND is covered.
- Mutation check: with the `profiler/lib/timeline.mjs` change stashed, the test fails
  (`expected: 600000, actual: 0`). With the change, both test files pass (40/40).
- Breaks it catches: the question still counted as tools; the long wait split into 30 minutes of waiting plus
  the rest as a break; a short wait counted as a break.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T1 | minor | tests/profiler-timeline.test.mjs:286 | A question through the question tool | No question answered exactly at the threshold, and none with `--break-after`. The scenario does not demand it. | If the question branch used `<` instead of `<=`, or ignored a custom `breakAfterMs`, the test still passes because 10 minutes and 3 days are far from 30 minutes. | Optional: add an assertion for a question answered after exactly 30 minutes (waiting), or after 45 minutes with `breakAfterMs` 60 minutes. |
| T2 | minor | tests/profiler-timeline.test.mjs:286 | A question through the question tool | The scenario puts both questions in one session; the test uses two separate sessions. | An interaction between two questions in one log (for example, the second question's wait leaking into the first) is not exercised. Low risk: each tool call is classified on its own. | Optional: keep as is, or put both calls in one log and assert the totals `waiting` 10 min, `breaks` 3 days. |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
