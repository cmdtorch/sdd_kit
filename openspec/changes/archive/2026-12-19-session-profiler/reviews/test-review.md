# Test review — session-profiler

Verdict: READY

Round 2 of 2. All 89 scenarios of the two delta specs (75 in `profiler/session-report`, 14 in
`profiler/comparison`) have at least one marked test. The seven own test files pass: 114 tests, 0 failed,
0 skipped, 0 todo. Each file was run with `node --import ./tests/helpers/isolate-tmp.mjs --test <file>`.

All findings of round 1 are fixed:

- T1 (major): the fix is in tests/profiler-report.test.mjs:263. It runs `profile.mjs report --out` on a
  session with the five secret commands. Two of them are test runs and one is a failed call. The test checks
  the exact masked labels in `tests.runs`, `waste.repeatedTests.examples`, `waste.failedCalls.examples` and
  `top.byTime`. It also checks that stdout and `report.md` show each label. It checks that no secret, and no
  3-character piece of the cut password, is in stdout, `report.md` or `profile.json`. If `toResult` stops
  masking a field, this test now fails.
- T2: the same test checks the 300-character command as `'x'.repeat(120) + '…'` in all three outputs, with no
  121-character run. It also checks `thresholds.commandChars === 120`.
- T3: tests/profiler-change.test.mjs:54 and :153 now run the profiler. They check
  `json.sessions` ids, `Sessions: N`, the session rows, and that `sess-c` / `second` is not in the report.
- T4: tests/profiler-report.test.mjs:152 now carries the marker. It checks `^- Break threshold: 60 min`, that
  the 30-minute line is absent, `thresholds.breakAfterMinutes === 60` and the waiting / break split.
- T5: tests/profiler-session.test.mjs:26 checks the report line `1 of 100 records was not recognised` and
  `json.unrecognised` deep-equals `{ count: 1, total: 100, share: 0.01 }`.
- T6: tests/profiler-session.test.mjs:72 checks the subagent row in `profile.json` and in the report table:
  type, description, `21 000` and `140 000`.
- T7: tests/profiler-waste.test.mjs:51 now writes the blocked `Bash` tool call with the same `toolUseId`. It
  checks that the tool call is read, and it checks the hook entry with `blocked: 1`.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T8 | minor | tests/profiler-report.test.mjs:343 | Secret at the cut | `shortCommandOf` writes the expected label with a regex that masks only `https://user:...@`. This is correct for this one command, but it repeats part of the rule in the test. The password check and the secret list cover the real risk. | Small risk: none found that the other assertions in the test would not catch. | Optional: write the expected cut label as a literal string. |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
