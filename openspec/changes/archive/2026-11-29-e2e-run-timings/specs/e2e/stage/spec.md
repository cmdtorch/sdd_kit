## ADDED Requirements

### Requirement: Recorded runs carry their durations
Every run that `e2e-run.mjs` records in `e2e-runs.json` SHALL carry `durationMs`, the wall-clock milliseconds of the Playwright process, and `playwrightMs`, the run time the Playwright JSON report states, rounded to whole milliseconds, when the report states one. Every recorded test SHALL carry `durationMs`, the sum of the durations of its results in the report. A failing run SHALL carry them too.

#### Scenario: Run and tests carry their durations
- **GIVEN** a Playwright JSON report with a run time of 5000 ms and the test "export › two sales" with one result of 1200 ms
- **WHEN** `e2e-run.mjs --change <change>` records the run
- **THEN** the recorded run has `playwrightMs` 5000 and a whole-number `durationMs` of zero or more, and the recorded test "export › two sales" has `durationMs` 1200

#### Scenario: Test durations of several results are added
- **GIVEN** a Playwright JSON report in which the test "export › two sales" has two results, of 700 ms and 300 ms
- **WHEN** the run is recorded
- **THEN** the recorded test "export › two sales" has `durationMs` 1000

#### Scenario: Report without a run time
- **GIVEN** a Playwright JSON report with no `stats` section
- **WHEN** the run is recorded
- **THEN** the recorded run has a `durationMs` and no `playwrightMs`

#### Scenario: Skipped test without results
- **GIVEN** a Playwright JSON report in which the skipped test "export › later" has no results
- **WHEN** the run is recorded
- **THEN** the recorded test "export › later" has `durationMs` 0

### Requirement: Durations add no console output
Recording the durations SHALL NOT change what `e2e-run.mjs` prints: its console output SHALL be the same as without the durations, with no time in it.

#### Scenario: Console output has no durations
- **GIVEN** a Playwright JSON report with a run time of 5000 ms and two passing tests
- **WHEN** `e2e-run.mjs --change <change>` records the run
- **THEN** its output is exactly three lines: the Playwright command, the summary of 2 passed tests and the line naming `e2e-runs.json`, and none of them states a duration

### Requirement: Runs without durations stay valid
`check-e2e` and the archive gate SHALL judge a run the same with or without the duration fields, so runs recorded before the durations existed stay valid.

#### Scenario: Old run without durations passes
- **GIVEN** a change whose latest E2E run passed, was recorded with `retries: 0` and has no `durationMs` on the run or its tests
- **WHEN** `check-e2e` runs on the change in archive mode
- **THEN** it reports no error about that run
