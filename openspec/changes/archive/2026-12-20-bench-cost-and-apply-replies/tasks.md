# Tasks

Own test files run with `node --import ./tests/helpers/isolate-tmp.mjs --test tests/<name>.test.mjs`.

## 1. Turn cost and replies after planning

Depends on: none
Area: bench/lib/drive.mjs, bench/lib/agent.mjs, tests/bench-run.test.mjs, tests/bench-answers.test.mjs, tests/helpers/bench-stub-claude.mjs, bench/README.md, CHANGELOG.md
Shared: none

- [x] 1.1 Write failing tests for "Resumed session cost" and "A question in apply" (bench/run), "Chat entry used after planning" and "Default reply after planning" (bench/answers), and update the tests of "An open task after a turn", "Tasks done without the apply report", "Archive blocked" and "Cost limit" to the new messages and stub setup, each with its `@scenario` marker; verify the new and updated tests fail
- [x] 1.2 In `bench/lib/drive.mjs` compute each turn's cost as the session total minus the previous total of the same session (never below 0), log `cost <turn> USD (session total <total> USD)`, and sum turn costs for the limit and the result; verify the cost tests pass
- [x] 1.3 In `bench/lib/drive.mjs` answer the agent's last message after planning when the next message is not a slash command: the first matching `## Chat` entry, else the plain message with ` Where a choice is open, take your recommendation.`; log the reply and its source; verify every test of `tests/bench-run.test.mjs` and `tests/bench-answers.test.mjs` passes
- [x] 1.4 Update `bench/README.md` (what one feature does, `run.log`, cost and limits) and add a `## Unreleased` entry to `CHANGELOG.md` (above `## 0.14.0`), under the repository-only part; verify `tests/release.test.mjs` passes

## 2. Final checks

Depends on: 1
Area: none
Shared: none

- [x] 2.1 Run the `test-reviewer` subagent and fix its blocker and major findings
- [x] 2.2 Run the change's own test files once and `node openspec/tooling/bin/doctor.mjs`; fix what fails
- [x] 2.3 Write `apply-report.md` and run `node openspec/tooling/checks/check-traceability.mjs --change bench-cost-and-apply-replies --markers`

## 3. After-planning entries in their own section

Depends on: 1
Area: bench/lib/answers.mjs, bench/lib/drive.mjs, bench/lib/feature.mjs, tests/bench-run.test.mjs, tests/bench-answers.test.mjs, bench/README.md, CHANGELOG.md
Shared: none

- [x] 3.1 Write a failing test for "Planning chat entries not used after planning" (bench/answers), move the entries of "A question in apply" and "Chat entry used after planning" to `## After planning`, and add a test that an `## After planning` entry is read; each with its `@scenario` marker where a scenario applies; verify the new tests fail
- [x] 3.2 Read `## After planning` entries in the answers parser and use only them for replies after planning; verify every test of `tests/bench-run.test.mjs` and `tests/bench-answers.test.mjs` passes
- [x] 3.3 Update `bench/README.md` (the answers file format and step 4) and the `## Unreleased` entry of `CHANGELOG.md`; verify `tests/release.test.mjs` passes
