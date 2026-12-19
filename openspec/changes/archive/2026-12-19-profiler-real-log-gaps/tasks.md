# Tasks

## 1. Background waits and test commands

Depends on: none
Area: profiler/lib/timeline.mjs, profiler/lib/session.mjs, profiler/lib/render.mjs, profiler/lib/compare.mjs, tests/profiler-timeline.test.mjs, tests/profiler-session.test.mjs, tests/profiler-compare.test.mjs, tests/helpers/session-log.mjs
Shared: none

- [x] 1.1 Write failing unit tests for "Waiting for background work" and "Task runner test" in `tests/profiler-timeline.test.mjs`, and verify they fail
- [x] 1.2 Add the kind `background` (after `model`, before `waiting`) to `timeKinds`, with the task notifications taken from the session events, show it in the report and the comparison (a result without it compares as 0), and count task-runner tasks named with `test` as test runs; verify the tests of 1.1 and the existing tests of the touched test files pass

## 2. Command option and logs folder

Depends on: 1
Area: profiler/profile.mjs, profiler/lib/logs.mjs, profiler/lib/waste.mjs, tests/profiler-report.test.mjs, CONTRIBUTING.md, CHANGELOG.md
Shared: none

- [x] 2.1 Write failing integration tests in `tests/profiler-report.test.mjs` for "Project folders as symbolic links" and "A project's own test command", and verify they fail
- [x] 2.2 Add `--test-command <prefix>` (repeatable) and pass it to every place that classifies commands, make `listSessionFiles` follow symbolic links to project folders, document the option in `CONTRIBUTING.md` and add a line to `CHANGELOG.md` under `## Unreleased`; verify the tests of 2.1 and the existing tests of `tests/profiler-report.test.mjs` pass

## 3. Integration

Depends on: 1, 2

- [x] 3.1 Run the `test-reviewer` subagent on the change and fix its blocker and major findings
- [x] 3.2 Run the change's own test files with the one-file command and fix what fails
- [x] 3.3 Write `apply-report.md` and run `node openspec/tooling/checks/check-traceability.mjs --change profiler-real-log-gaps --markers`
