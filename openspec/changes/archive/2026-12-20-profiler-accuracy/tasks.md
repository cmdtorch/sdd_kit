# Tasks

## 1. Command recognition

Depends on: none
Area: profiler/lib/timeline.mjs, profiler/lib/change.mjs, tests/profiler-timeline.test.mjs, tests/profiler-change.test.mjs
Shared: none

- [x] 1.1 Write failing unit tests in `tests/profiler-timeline.test.mjs` for "Package manager and wrapper runs" (extend the existing test with `npx vitest run`, `time npm test`, `/usr/bin/time -v node --test tests/a.test.mjs`), "A runner inside a loop or a condition" and "Playwright runs are E2E runs", and in `tests/profiler-change.test.mjs` for "A Playwright run starts no stage"; verify they fail
- [x] 1.2 In `classifyCommand`, skip the wrapper `time` (with its options, also as `/usr/bin/time`) and the leading shell words `do`, `then`, `else`, `{` and `!`; verify the wrapper and loop tests pass and the existing "A command that only names a runner" test still passes
- [x] 1.3 Classify `playwright test` (also after `npx`, `pnpm exec`, `yarn`) and task-runner tasks named with the word `e2e` (`npm run test:e2e`, `mise run fe:e2e`) as `e2e`, before the test rule; keep `--test-command` prefixes as test runs; verify "Playwright runs are E2E runs" passes
- [x] 1.4 Start the E2E stage only at a run of `e2e-run.mjs` (stage signs in `change.mjs`), and export from `timeline.mjs` a helper that returns, for a shell command, the kind and the words of its run command after the runner and its wrappers (the input of the scope rule of group 5); verify "A Playwright run starts no stage" and the existing stage tests pass

## 2. Log reading: notifications and hook blocks

Depends on: none
Area: profiler/lib/session.mjs, profiler/lib/waste.mjs, tests/profiler-session.test.mjs, tests/profiler-waste.test.mjs
Shared: none

- [x] 2.1 Write failing unit tests for "A PostToolUse error in a tool result", "One block recorded twice" and "The same message twice" (`tests/profiler-waste.test.mjs`), and helper tests in `tests/profiler-session.test.mjs` that a task notification keeps its `<tool-use-id>` and `<status>` (no other text), a tool call keeps `run_in_background`, and the events keep the records' `cwd`; verify they fail
- [x] 2.2 In `buildEvents`, keep per task notification its time, tool-use id and status; per tool call whether it ran in the background; the first `cwd` of the log; and a hook block for every error tool result whose text starts with `PreToolUse:<tool> hook error` or `PostToolUse:<tool> hook error`, with the tool-use id, the hook name and the message (the first line after `hook error: ` without the `[<command>]: ` part); keep the tool-use id of `hook_blocking_error` attachments; verify the session tests pass
- [x] 2.3 In `hookStats`, count a blocked call once per tool-use id (attachment and result together), count `PostToolUse` result blocks as blocks of that hook, and add a list of blocks by hook name and message with their count; verify the three hook scenarios and the existing hook tests pass

## 3. Time by the change worked on

Depends on: 1
Area: profiler/lib/change.mjs, profiler/profile.mjs, tests/profiler-change.test.mjs, tests/profiler-report.test.mjs
Shared: none

- [x] 3.1 Write failing tests for "Reading an archived change is not work on it", "A call naming two changes keeps the current one", "Time after the last call is not counted" and "Subagent calls do not switch the change" (unit, `tests/profiler-change.test.mjs`), and update or add the integration tests of "A session with two changes", "Another change inside the part" and "Two changes share a session" (`tests/profiler-report.test.mjs`); verify the new and updated ones fail
- [x] 3.2 Add the current-change rule to `change.mjs`: the spans of a change in a main session (a call naming exactly one change switches, another change's archived folder names nothing, a span ends at the switch, the last span at the last naming call) and the other changes current between the first and the last span with their minutes; verify the unit tests pass
- [x] 3.3 Use the spans in `gather` as the counted part of each session: kinds of time per span, the subagents, waste, top lists, test runs and tokens only inside the spans, the session row's elapsed time as the sum of its spans and its other changes with minutes; verify the integration tests of group 3 and the existing `tests/profiler-report.test.mjs` pass ("Two sessions at the same time" included)

## 4. Background runs and test time inside subagents

Depends on: 1, 2
Area: profiler/lib/timeline.mjs, tests/profiler-timeline.test.mjs
Shared: none

- [x] 4.1 Write failing unit tests for "A background test run", "A background command that is not a run", "A background run without its notification", "Subagent test time on its own line", "Parallel subagents counted once" and "A subagent E2E run"; verify they fail
- [x] 4.2 In `timeKinds`, give a background test or E2E run the interval from its call to its linked notification (by tool-use id), at the rank of `tests` or `e2e`, and count it as a run of that duration; a run without a linked notification keeps its call-to-result interval; verify the three background scenarios and "Waiting for background work" pass
- [x] 4.3 Compute beside the kinds the tests and E2E inside subagents (the union of the subagents' run intervals inside the part, E2E before tests, without the moments the kinds give to `tests` or `e2e`) and the test and E2E time in all; return their intervals too, so a stage can clip them; carry them through `addKinds`; verify the three subagent scenarios and "Parts add up" pass

## 5. Test runs: scope, reruns and red runs

Depends on: 1, 2
Area: profiler/lib/testruns.mjs (new), tests/profiler-testruns.test.mjs (new)
Shared: none

- [x] 5.1 Write failing unit tests for "Runs by scope", "Option values are not paths", "Test names and package patterns" and "A loop variable"; verify they fail
- [x] 5.2 Add `profiler/lib/testruns.mjs` with the scope of a run from the helper of task 1.4: path words (contain `/` or a file extension; `::name` and `:line` suffixes cut), option values skipped (`=` values, the node options with a value, `-c`/`--config`, `--reporter`, `-k`, `-m`, `--grep`, `-g`, `--project`, `-t`), `.` and `./...` as full suite, a glob or a `$` variable as other; and the counts and minutes per kind and scope; verify the scope tests pass
- [x] 5.3 Write failing unit tests for "Rerun without a write", "Narrowed rerun after a failure", "Widened rerun after a failure", "Logs are apart", "A failed background run", "A red run", "A failure after a code write is not red" and "A passing run is not red"; verify they fail
- [x] 5.4 Add to `testruns.mjs`, per log and per kind in run order: reruns without a write (the rule of the waste kind of repeated test runs), reruns after a failure and the narrowed ones (full suite, folder, one file), and red runs (a failed run after writes only to test files since the run before); a failed run has an error result or a linked notification with status `failed`; verify the rerun and red-run tests pass

## 6. Report: new sections, format 2 and kit version

Depends on: 2, 3, 4, 5
Area: profiler/profile.mjs, profiler/lib/render.mjs, tests/profiler-report.test.mjs, CONTRIBUTING.md
Shared: none

- [x] 6.1 Write failing integration tests for "Test time of the apply stage", "A stage without runs", "A block seen in a tool result", "Hook block message masked and cut", "Kit version from the active folder", "Kit version from the archived folder" and "The log wins", and update "Output folder" (format `2`) and "Kit version not found" (sessions' `cwd` is an empty temporary folder); verify they fail
- [x] 6.2 In `gather`, add the test time inside subagents and in all, the test time by stage (runs by start stage, minutes of the time in all clipped to each stage), the "Test runs" numbers of `testruns.mjs` (subagent runs included) and the hook block list; read the kit version from `openspec/changes/<name>/.openspec.yaml`, otherwise the archived folder, under each covered session's `cwd` in session order, when no log shows it; verify the kit-version tests pass
- [x] 6.3 In `render.mjs`, set `FORMAT = 2` and write the new fields into `profile.json` and the report: the lines under "Kinds of time", a "Test time by stage" table, a "Test runs" section (scope table, reruns, narrowed, red runs, with the rules named), a "Hook blocks" table (message masked and cut by `shortCommand`) and the other changes with minutes in "Sessions"; verify every group 6 test and the existing report tests pass
- [x] 6.4 Update `CONTRIBUTING.md` "Profiling a change": format version 2, the current-change rule, background and subagent test time, the "Test runs" section with how scope, failed and red runs are read, and the hook blocks from tool results; verify the documented commands run as written on a session log of this repository

## 7. Comparison of formats 1 and 2

Depends on: 6
Area: profiler/lib/compare.mjs, tests/profiler-compare.test.mjs, CONTRIBUTING.md
Shared: none

- [x] 7.1 Write failing tests for "Tests inside subagents compared", "A format 1 result has no test rows", "Format 1 against format 2" and "Same format", and update "Unknown format version" to format `3`; verify they fail
- [x] 7.2 In `compare.mjs`, accept formats 1 and 2, print the mixed-version note above the table, and add the rows `time: tests inside subagents`, `time: E2E inside subagents`, `time: test and E2E in all`, `test runs`, `E2E runs`, `reruns after a failure` and `red runs` (no value for a format-1 result); verify the comparison tests pass
- [x] 7.3 Update the `compare` part of `CONTRIBUTING.md` "Profiling a change" (formats 1 and 2, the note, the new rows); verify the text matches the output of `compare` on a format-1 and a format-2 result

## 8. Integration

Depends on: 1, 2, 3, 4, 5, 6, 7
Area: openspec/changes/profiler-accuracy/
Shared: none

- [x] 8.1 Run the `test-reviewer` subagent on the change and fix its blocker and major findings; verify `reviews/test-review.md` says READY
- [x] 8.2 Run the change's own test files (`node --import ./tests/helpers/isolate-tmp.mjs --test tests/profiler-*.test.mjs`) and fix what fails; verify they all pass
- [x] 8.3 Run `node profiler/profile.mjs report --change profiler-accuracy --out <scratch folder>` on this repository's logs and check that the report has the new sections and `profile.json` has format `2`; verify `compare` of that result against a format-1 result exits 0 with the mixed-version note
- [x] 8.4 Write `apply-report.md` (`openspec/protocols/apply.md` §7) and verify `node openspec/tooling/checks/check-apply-report.mjs --change profiler-accuracy` passes
- [x] 8.5 Run `node openspec/tooling/checks/check-traceability.mjs --change profiler-accuracy --markers` and verify it reports no error
