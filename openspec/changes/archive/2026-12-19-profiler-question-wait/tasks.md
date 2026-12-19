# Tasks

## 1. Questions through the question tool

Depends on: none
Area: profiler/lib/timeline.mjs, tests/profiler-timeline.test.mjs
Shared: none

- [x] 1.1 Write a failing unit test in `tests/profiler-timeline.test.mjs` for "A question through the question tool" and verify it fails
- [x] 1.2 In `timeKinds` of `profiler/lib/timeline.mjs`, take an `AskUserQuestion` call out of the tools intervals and count it as a human pause (waiting up to the threshold, otherwise a break as a whole); verify the new test and the existing tests of `tests/profiler-timeline.test.mjs` and `tests/profiler-report.test.mjs` pass

## 2. Integration

Depends on: 1

- [x] 2.1 Run the `test-reviewer` subagent on the change and fix its blocker and major findings
- [x] 2.2 Run the change's own test files with the one-file command and fix what fails
- [x] 2.3 Write `apply-report.md` and run `node openspec/tooling/checks/check-traceability.mjs --change profiler-question-wait --markers`
