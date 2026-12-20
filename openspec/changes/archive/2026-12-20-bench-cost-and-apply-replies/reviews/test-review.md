# Test review — bench-cost-and-apply-replies

Verdict: READY

All 11 scenarios have a marked integration test in `tests/bench-run.test.mjs`. Each test runs the real
`bench/bench.mjs run` with the stub agent. Every THEN / AND is asserted with exact values. The tests check the sent
messages, the `run.log` lines and the stop reason. The suite ran green: 52 tests, 0 skipped. The PATH had OpenSpec 2.4.1 first.

Checks that make the tests strong:

- "Resumed session cost" asserts the per-turn costs 1, 2 and 3 USD with the totals 1, 3 and 6 USD. It also asserts
  `--resume s1` on the third call, 3 calls exactly, and `cost 6 USD` on stdout. If the code still logged the raw total
  as the turn cost, the `cost 2 USD (session total 3 USD)` match would fail.
- "Cost limit" uses a new session per turn. A wrong "difference across sessions" would give 0 for turn 2 and no stop
  after 2 calls, so the test catches it.
- The "after planning" fixture has a real `## Chat` entry (`mockups`, from `ANSWERS_2`) that does not match the stub's
  `done`. So the "no chat entry matches" GIVEN holds with entries present, not only with an empty chat.
- "Chat entry used after planning" asserts `1A, 2A (file)` in `run.log`. It also asserts that no recommendation
  sentence leaked into the log.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T1 | minor | tests/bench-run.test.mjs:469, :476 | An open task after a turn / Default reply after planning | The two tests share one run and assert the same `messages()[2]`. Only the second one also checks the `(recommendation)` source in `run.log`. | None; this is duplication, not a gap. | Optional: keep the first test to the bench/run THEN and the second test to the source line. |
| T2 | minor | tests/bench-run.test.mjs:487, :499 | Tasks done without the apply report / Archive blocked | The tests assert the message but not its `run.log` reply line. The scenarios do not require the log line. | A `run.log` that drops the reply for these two messages still passes. Scenario "Default reply after planning" covers the log for the open-task case only. | Optional: assert `reply: Finish the apply of add-due-dates. ... (recommendation)` in the log. |
| T3 | minor | tests/bench-run.test.mjs:591 | Time limit | The test depends on wall-clock time: two 2-second turns against a 3-second limit. With more than about 1 s of overhead per turn on a loaded machine, the feature stops after one turn. | No break is missed; the risk is a false failure, not a false pass. | Optional: accept that risk, or raise `sleepMs` and the limit together (for example 3 s turns, `--max-minutes 0.08`). |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
