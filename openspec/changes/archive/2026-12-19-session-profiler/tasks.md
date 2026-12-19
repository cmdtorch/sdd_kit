# Tasks

## 1. Reading session logs

Depends on: none
Area: profiler/lib/logs.mjs, profiler/lib/session.mjs, tests/helpers/session-log.mjs, tests/profiler-session.test.mjs
Shared: none

- [x] 1.1 Write `tests/helpers/session-log.mjs`, a helper that writes synthetic main and subagent session logs (records with chosen timestamps, model calls split over several records, tool calls and results, human and inserted user messages, hook records with `durationMs`, `hook_blocking_error` records, API error records, broken lines, subagent description files) into a temporary folder, as design.md *Layout* says
- [x] 1.2 Write failing unit tests in `tests/profiler-session.test.mjs` for "Broken line", "Split model call counted once", "Subagent reported" and "Subagent without its description file", and verify they fail
- [x] 1.3 Implement `profiler/lib/logs.mjs` (find session and subagent files, read JSONL, count unrecognised lines) and `profiler/lib/session.mjs` (the ordered event list: model calls deduplicated by message id with their tokens and context, tool calls with start, end, error flag and input, human messages by the rule of design.md *Human messages*, hook runs, hook blocks, API retries, subagents with type, description, duration, first and last context), and verify the tests of 1.2 pass

## 2. Masking and cutting commands

Depends on: none
Area: profiler/lib/redact.mjs, tests/profiler-redact.test.mjs
Shared: none

- [x] 2.1 Write failing unit tests in `tests/profiler-redact.test.mjs` for "Bearer header", "Named variable and option", "Password in a URL", "Secret at the cut", "Known key prefix" and "Long command cut", and verify they fail
- [x] 2.2 Implement `profiler/lib/redact.mjs`: mask the patterns of the spec requirement "Secrets masked", then cut to 120 characters with `…`, and verify the tests of 2.1 pass

## 3. The change: matching, counted part, stages

Depends on: 1
Area: profiler/lib/change.mjs, tests/profiler-change.test.mjs
Shared: none

- [x] 3.1 Write failing unit tests in `tests/profiler-change.test.mjs` for "Sessions found by the change name", "Archived folder counts", "A command with the change name", "A longer change name is not a match", "A session with two changes", "Another change inside the part", "Files and a change name" and "Kit version", and verify they fail
- [x] 3.2 Write failing unit tests in the same file for "Stage durations", "Time before the first stage", "A stage that did not happen", "Events out of order", "Verify stage" and "What starts verify and archive", and verify they fail
- [x] 3.3 Implement `profiler/lib/change.mjs` (the matching pattern, the counted part, the other changes, the kit version, the stage events and the stage walk of design.md *Change matching* and *Stages*) and verify the tests of 3.1 and 3.2 pass

## 4. Kinds of time

Depends on: 1
Area: profiler/lib/timeline.mjs, tests/profiler-timeline.test.mjs
Shared: none

- [x] 4.1 Write failing unit tests in `tests/profiler-timeline.test.mjs` for "Parts add up", "A tool call", "Two parallel tool calls", "A subagent call", "Model time", "Hook time", "Failed API request", "E2E run", "Test run" and "Other command", and verify they fail
- [x] 4.2 Write failing unit tests in the same file for "Short pause", "Pause of exactly the threshold", "Long pause", "Changed threshold", "Inserted text is not a human" and "Two sessions at the same time", and verify they fail
- [x] 4.3 Implement `profiler/lib/timeline.mjs`: the intervals and the priority sweep of design.md *Kinds of time by intervals and priority*, the test and E2E runner list, the break threshold, and the sum of session parts, and verify the tests of 4.1 and 4.2 pass

## 5. Hooks, waste and top lists

Depends on: 1
Area: profiler/lib/waste.mjs, tests/profiler-waste.test.mjs
Shared: none

- [x] 5.1 Write failing unit tests in `tests/profiler-waste.test.mjs` for "Hook run time", "A blocked call", "A stop hook kept a turn going", "Test run inside a subagent" and "Total tokens include subagents", and verify they fail
- [x] 5.2 Write failing unit tests in the same file for "Repeated read", "What counts as a write", "Another range of a file is not a repeat", "Read after a change is not waste", "Repeated test run", "Different test commands are not a repeat", "A write between runs resets", "Failed tool call", "Command cut by the limit", "Small task with a large context", "Slow call with little output", "Large context growth", "Top list by time" and "Top list by tokens", and verify they fail
- [x] 5.3 Implement `profiler/lib/waste.mjs`: hook counts, test-run counts and token totals over main and subagent events, the seven waste detectors with their costs and the thresholds of Q17, and the two top lists, and verify the tests of 5.1 and 5.2 pass

## 6. The report command and its documentation

Depends on: 1, 2, 3, 4, 5
Area: profiler/profile.mjs, profiler/lib/render.mjs, tests/profiler-report.test.mjs, CLAUDE.md, CONTRIBUTING.md, docs/decisions.md, CHANGELOG.md
Shared: none

- [x] 6.1 Write failing integration tests in `tests/profiler-report.test.mjs` that run `node profiler/profile.mjs report` as a child process for "Successful run", "Nothing to profile", "Unknown option", "Missing logs folder", "No session found", "Default logs folder", "Two named files", "Unreadable named file", "Invalid threshold", "Output folder", "Existing files overwritten", "Kit version not found" and "Prompt text left out", and verify they fail
- [x] 6.2 Write a failing integration test in the same file for "Not part of the installed kit" (install the kit into an empty temporary project with `installer/sdd-kit.mjs` and assert no `profiler/` folder and no profiler file there), and verify it fails or, if it already passes, that it fails when the installer is made to copy `profiler/`
- [x] 6.3 Implement `profiler/lib/render.mjs` (the Markdown report and `profile.json` of design.md *Result format*) and the `report` sub-command of `profiler/profile.mjs` (arguments, errors, exit codes, `--out`), and verify the tests of 6.1 and 6.2 pass
- [x] 6.4 Document the tool: the layout line of `CLAUDE.md`, a section "Profiling a change" in `CONTRIBUTING.md` with both commands, a row in `docs/decisions.md` and a line under `## Unreleased` of `CHANGELOG.md`; verify by running the documented `report` command on a synthetic log folder as written

## 7. The comparison command

Depends on: 6
Area: profiler/lib/compare.mjs, profiler/profile.mjs, tests/profiler-compare.test.mjs
Shared: none

- [x] 7.1 Write failing tests in `tests/profiler-compare.test.mjs` for "Two results compared", "Different break thresholds", "Metric only in one result", "Growth over 10 %", "Growth of exactly 10 %", "Zero base", "Kit versions as headers", "Result without a change name" and "Result without a kit version" (unit), and verify they fail
- [x] 7.2 Write failing integration tests in the same file that run `node profiler/profile.mjs compare` for "Missing argument", "Grown metrics still exit 0", "Missing result file", "Invalid input" and "Unknown format version", and verify they fail
- [x] 7.3 Implement `profiler/lib/compare.mjs` and the `compare` sub-command of `profiler/profile.mjs`, and verify the tests of 7.1 and 7.2 pass

## 8. Fixes found on real logs

Depends on: 3, 4, 5, 6
Area: profiler/lib/timeline.mjs, profiler/lib/change.mjs, profiler/lib/waste.mjs, tests/profiler-timeline.test.mjs, tests/profiler-change.test.mjs
Shared: none

- [x] 8.1 Write failing unit tests for "A command that only names a runner" (in `tests/profiler-timeline.test.mjs`) and "Text written into a file is not a mention" (in `tests/profiler-change.test.mjs`), and verify they fail
- [x] 8.2 Rewrite `classifyCommand` by the rule of design.md *Commands and written text* and make the E2E stage event of `change.mjs` and the default classifier of `waste.mjs` use it; limit change matching to the input fields that are not written text; verify the tests of 8.1 and the existing tests of `tests/profiler-timeline.test.mjs`, `tests/profiler-change.test.mjs`, `tests/profiler-waste.test.mjs` and `tests/profiler-report.test.mjs` pass

## 9. Fixes after verify

Depends on: 8
Area: profiler/lib/redact.mjs, profiler/lib/timeline.mjs, tests/profiler-redact.test.mjs, tests/profiler-timeline.test.mjs
Shared: none

- [x] 9.1 Write failing unit tests for "Key header and user password" and "Package manager and wrapper runs", and verify they fail
- [x] 9.2 Mask key-named headers and `-u user:` passwords, stop taking `<` or `>` as an option value, and count `pnpm`/`yarn` `test`, `npm --prefix <dir> test` and `uv run` / `poetry run` wrappers; verify the tests of 9.1 and the existing tests of both files pass

## 10. Integration

Depends on: 1, 2, 3, 4, 5, 6, 7, 8, 9

- [x] 10.1 Run the `test-reviewer` subagent on the change and fix its blocker and major findings (`openspec/protocols/review-tests.md`)
- [x] 10.2 Run the change's own test files (`tests/profiler-*.test.mjs`) with the one-file command of `openspec/test-commands.md`, and fix what fails
- [x] 10.3 Run `node profiler/profile.mjs report` on a real change of this repository (`--change own-tests-only`) and verify it exits 0 and reports an unrecognised share under 5 %
- [x] 10.4 Write `apply-report.md` (`openspec/protocols/apply.md` section 7) and run `node openspec/tooling/checks/check-traceability.mjs --change session-profiler --markers`, and fix what it reports

## Workflow follow-up

- Verify the change, archive it, and open a pull request.
