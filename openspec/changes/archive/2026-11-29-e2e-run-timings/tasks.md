# Tasks

## 1. Durations in recorded E2E runs

Depends on: none
Area: kit/openspec/tooling/bin/e2e-run.mjs, kit/openspec/tooling/lib/e2e-runs.mjs, kit/openspec/protocols/e2e.md, docs/how-it-works.md, tests/e2e-stage.test.mjs, tests/helpers/e2e.mjs
Shared: none

- [x] 1.1 Write failing tests in `tests/e2e-stage.test.mjs` for "Run and tests carry their durations", "Test durations of several results are added", "Report without a run time", "Skipped test without results", "Console output has no durations" and "Old run without durations passes" (capability `e2e/stage`), extending `playwrightReport` in `tests/helpers/e2e.mjs` with optional per-test durations and an optional `stats`, without changing its defaults; verify the new tests fail and the existing ones still pass
- [x] 1.2 In `kit/openspec/tooling/lib/e2e-runs.mjs` give every parsed test `durationMs` (the sum of its results' `duration`, 0 without results), keep it in `withRefs`, and document `durationMs` / `playwrightMs` in the file format comment; verify the two unit tests of 1.1 pass
- [x] 1.3 In `kit/openspec/tooling/bin/e2e-run.mjs` measure the wall-clock time of the Playwright process and record `durationMs` (whole milliseconds) and `playwrightMs` (from `stats.duration`, only when it is a number) on the run, with no change to the console output; verify the integration tests of 1.1 and every existing test of `tests/e2e-stage.test.mjs` pass
- [x] 1.4 Say in `kit/openspec/protocols/e2e.md` §7 that a run records the durations of the run and of each test, and update the `e2e-run.mjs` and `e2e-runs.mjs` rows and the E2E runs paragraph of `docs/how-it-works.md`; verify with `node --import ./tests/helpers/isolate-tmp.mjs --test tests/e2e-protocol.test.mjs` passing

## 2. Final checks

Depends on: 1
Area: openspec/changes/e2e-run-timings/
Shared: none

- [x] 2.1 Run the `test-reviewer` subagent and fix its blocker and major findings; verify `reviews/test-review.md` says READY
- [x] 2.2 Run the full suite `npm test` and fix what fails; verify it passes
- [x] 2.3 Run `node openspec/tooling/checks/check-traceability.mjs --change e2e-run-timings --markers` and `openspec validate e2e-run-timings --strict`; verify both pass
- [x] 2.4 Write `apply-report.md` (`openspec/protocols/apply.md` §7); verify `check-apply-report` reports no error

## Workflow follow-up

- Refresh the installed copy after the archive: `node installer/sdd-kit.mjs update --yes`.
- After the next feature of a project on this kit version, read the durations in its `e2e-runs.json` to decide whether `e2e-tune` is worth building.
