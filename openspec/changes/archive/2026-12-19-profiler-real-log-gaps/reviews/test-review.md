# Test review — profiler-real-log-gaps

Verdict: READY

Scope: the four new scenarios ("Project folders as symbolic links", "Waiting for background work", "Task runner
test", "A project's own test command") in full; the other scenarios of the modified requirements keep their tests
from the archived change `session-profiler`. The diff of the four test files removes no assertion (only one import
line changes). All four files pass: timeline 28, session 11, compare 16, report 20; nothing is skipped.

Notes on the new tests:

- `tests/profiler-report.test.mjs:108` (Project folders as symbolic links): the logs folder holds only symbolic
  links (one good, one broken). If the scan did not follow links, no session would be found and the run would exit 1.
  The test asserts exit 0, the session id in stdout and in `profile.json`, and the subagent read through the link.
- `tests/profiler-timeline.test.mjs:270` (Waiting for background work): the exact GIVEN (turn end 10:00,
  notification 10:25, no human message). It asserts background = 25 min exactly, and other, waiting and breaks = 0.
  Unmarked neighbour tests cover a human message before the notification and only the first notification ending
  the pause.
- `tests/profiler-timeline.test.mjs:222` (Task runner test): all four commands of the GIVEN, with exact
  classification, plus more positives and negatives (`npm run testing`, `make latest-image`). A timeline part
  asserts 3 min as tests, 10 s as tools and a run count of 1.
- `tests/profiler-report.test.mjs:127` (A project's own test command): runs the real command with and without
  `--test-command`. It asserts the test-run count (1 / 0), the test time and the recorded option. The unit test at
  `tests/profiler-timeline.test.mjs:252` covers prefix edges (`fe:integration-other`, `echo ...`, E2E still wins).

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T1 | minor | tests/profiler-report.test.mjs:142 | A project's own test command | `withJson.time.tests >= 2 * MIN` is a lower bound only; the command takes exactly 2 minutes and is the only test run | if test time ran past the tool result (e.g. up to the next model call or the end of the part), the test still passes | assert `withJson.time.tests === 2 * MIN` |
| T2 | minor | tests/profiler-timeline.test.mjs:282 | Waiting for background work | the `KINDS` order check reads a constant, so it checks wiring, not behaviour; no test puts a higher-priority interval (e.g. a hook) inside a background pause | if the sweep let background win over hooks or tools inside the pause, no test fails | add a case with a hook record inside the 25-minute pause and assert the hook seconds count as hooks and background shrinks by the same amount |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
