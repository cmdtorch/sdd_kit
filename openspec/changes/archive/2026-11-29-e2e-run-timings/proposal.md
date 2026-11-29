# Proposal

## Why

There is no way to tell how much of a feature's time goes into E2E runs, or which tests are slow and why. A run
recorded in `e2e-runs.json` holds each test's status but no time. Before anything is built to make E2E faster (the
planned `e2e-tune` loop), the time has to be measured on real features. The measurement must cost nothing: no extra
run, no slower run, and no extra tokens for the agent.

## What Changes

- `e2e-run.mjs` records the duration of every run in `e2e-runs.json`. On the run: `durationMs`, the wall-clock time
  of the Playwright process as the script measures it, including Playwright's own start of the application. Also
  `playwrightMs`, the run time from the JSON report (`stats.duration`), when the report has it.
- Every recorded test gets `durationMs`, the sum of the durations of its results in the JSON report. The report
  already holds them, so nothing extra is run or read.
- The script's console output stays exactly as it is, so the agent reads no extra line. The times exist only in
  `e2e-runs.json`, which no protocol tells an agent to read.
- `check-e2e` and the archive gate ignore the new fields. Runs recorded before this change, without them, stay valid.

## Capabilities

### New Capabilities

### Modified Capabilities
- `e2e/stage`: a recorded run and each recorded test carry their durations, and the console output of `e2e-run.mjs`
  does not change.

## Impact

- `kit/openspec/tooling/bin/e2e-run.mjs`, `kit/openspec/tooling/lib/e2e-runs.mjs` (the file format comment and
  `parsePlaywrightReport` / `withRefs`).
- `kit/openspec/protocols/e2e.md` §7 (what a run records), `docs/how-it-works.md`, tests in `tests/`.
- No new dependency. No change for projects beyond larger `e2e-runs.json` entries (a few numbers per test).

## Clarifications

- **Mockups:** not asked. The change has no interface; it changes a kit script.
- **Owner's constraint (2026-11-29):** "сделай так что бы она не замедляла и не сжигала больше токенов": the
  measurement must not slow runs down and must not cost the agent more tokens.
