# Test review — e2e-run-timings

Verdict: READY

All six scenarios have a marked test at the planned level, each THEN / AND is asserted on the recorded
`e2e-runs.json` (read back through `runsOf`), on `parsePlaywrightReport`'s result or on the script's output,
and the file passes (`tests/e2e-stage.test.mjs`: 59 pass, 0 fail). The given data matches the scenarios:
run time 5000 / one result of 1200 ms, results of 700 + 300 ms, a report with `stats` removed (`stats: null`
in the helper), a skipped spec with `results: []`, a run written by hand without duration fields. Extra
assertions go beyond the scenarios: a failing run carries its durations, and results of several projects are
added. The updated existing assertions (`durationMs: 240 / 0 / 120`, `durationMs: 120`) pin the new field
with exact values in the older tests too.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T1 | minor | tests/e2e-stage.test.mjs:465 | Run and tests carry their durations | `durationMs` is only checked to be a whole number of zero or more, exactly as the scenario states | if `durationMs` were copied from `stats.duration` (5000) or hard-coded to 0 instead of measuring the process, the test still passes | also assert `one.durationMs !== one.playwrightMs` or a loose upper bound (the fake `npx` returns in well under 5000 ms); optional, the scenario does not require it |
| T2 | minor | tests/e2e-stage.test.mjs:484 | Report without a run time | the run's `durationMs` is checked only as a whole number of zero or more | same as T1: a constant `durationMs: 0` passes | same as T1, optional |
| T3 | minor | tests/e2e-stage.test.mjs:405 | Skipped test without results | the skipped test is "exports an empty month", not "export › later" as in the scenario | none: the behaviour is the same; only the name differs from the spec | optional: align the title or leave as is |
| T4 | minor | tests/e2e-stage.test.mjs:494 | Console output has no durations | the "no duration" regex would not catch a wording such as `5 seconds` or `1.2 sec` | none in practice: lines 0 and 1 are anchored regexes and line 2 is compared exactly, so any added time text already fails the test; the regex is a second guard | none needed |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
