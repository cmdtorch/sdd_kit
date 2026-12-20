# Proposal

## Why

An analysis of 7 real changes found the profiler far off: it said test runs took 2 % of the active time, the truth
was about 22 %. Test runs inside subagents and background test runs are hidden under `subagents` and `background`,
Playwright and wrapped runner commands (`time …`, `for … do …; done`) are missed, time spent on another change in the
same session is counted for the profiled change, the kit version is often not found, and hook blocks that arrive as
tool results are not counted. The maintainers use the profiler to decide what to cut from the kit, so its numbers
must be right first.

## What Changes

- **Tests inside subagents.** The kinds of time still give every moment one kind (subagents first). The report adds
  the lines "tests inside subagents" and "E2E inside subagents" (moments a subagent's run covers that the kinds did
  not already give to test or E2E runs, counted once) and "test and E2E time in all", and a per-stage test summary.
- **Background runs.** A background shell command is linked to its `<task-notification>` by its tool-use id. A
  background test or E2E run lasts from its call to that notification and counts as `tests` or `e2e`, not as
  `background`.
- **Command recognition.** `time`, `do`, `then`, `else`, `{` and `!` before a runner no longer hide it, so a run inside
  `for … do …; done` counts. `playwright test` (also via `npx`) and tasks named with `e2e` count as E2E runs, not test
  runs. Only the kit's `e2e-run.mjs` starts the E2E stage. `--test-command` keeps working.
- **Time by the change worked on.** Inside a session, a moment belongs to the change that the latest tool call naming
  exactly one change named. Time on another change is left out of the profiled change and shown per session with its
  minutes. No moment of a session counts for two changes.
- **Kit version.** When no tool call shows it, the profiler reads `x-sdd-kit` from the change's `.openspec.yaml` on
  disk (active or archived folder) in the sessions' working folder.
- **Hook blocks.** A tool result whose text starts with `PreToolUse:<tool> hook error` or `PostToolUse:<tool> hook
  error` counts as a block of that hook; a new "Hook blocks" list shows the hook name and the first line of the
  message, masked and cut.
- **"Test runs" section.** Count and minutes by scope (one file, folder, full suite, other), reruns with no write in
  between, reruns after a failed run and how many of them were narrowed, and red runs (a failed run after writes to
  test files only).
- **BREAKING (result format):** `profile.json` becomes format version `2` (elapsed time, kinds of time, the test and E2E
  rows, the hook blocks and the other changes change meaning or shape). `compare` reads formats 1 and 2; two results
  of different versions are compared with a note that names the rows counted differently.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `profiler/session-report`: the part of a session that belongs to the change, the kinds of time (background runs),
  the test and E2E run recognition, the stages (E2E stage), hooks (blocks from tool results), what a report may
  contain, the output (format 2, kit version from the change folder); new requirements for the test time inside
  subagents, the test time by stage, the test runs by scope and the reruns.
- `profiler/comparison`: new metric rows, format versions 1 and 2 accepted, a note for mixed versions.

## Impact

- Code: `profiler/profile.mjs` and `profiler/lib/` (`timeline.mjs`, `session.mjs`, `change.mjs`, `waste.mjs`,
  `render.mjs`, `compare.mjs`).
- Tests: `tests/profiler-*.test.mjs`.
- Docs: `CONTRIBUTING.md` "Profiling a change" (format version 2, the new sections, how test scope and red runs are
  read). `kit/` and `installer/` are not touched, so `docs/how-it-works.md` does not change.
- Results written by earlier versions (format 1) stay comparable with a note; numbers of format 1 and 2 differ by
  design.

## Clarifications

All answers below are maintainer decisions: the owner delegated every decision of this change to the maintainers on
2026-12-20. No question was asked in the chat.

- **Mockups?** None: the profiler has no UI. No `sources/ui/`.
- **How is overlapping time shown (subagent test runs)?** The sweep keeps one kind per moment, `subagents` first, so
  the kinds still add up to the elapsed time. Subagent test and E2E time is shown in its own lines ("tests inside
  subagents", "E2E inside subagents"), counted once, and only for moments the kinds did not already give to test or
  E2E runs; "test and E2E time in all" is their sum with the `tests` and `e2e` kinds.
- **Which part of a background run counts as `tests`?** The whole time from its call to its linked notification, at
  the rank of `tests`/`e2e`; model and tool time during it count as the run. A background run with no linked
  notification keeps the old rule (its call to its result).
- **Does a Playwright run start the E2E stage?** No. Playwright and `e2e`-named tasks are E2E runs in the time and the
  counts; only `e2e-run.mjs` starts the E2E stage, which is the kit's stage.
- **Which call switches the current change?** A tool call that names exactly one change. A mention of another
  change's archived folder does not count (archived changes are read as reference); the profiled change's own
  archived folder counts. A call naming several changes keeps the current one.
- **Where does a span of the change end?** At the call that makes another change current; the last span of the change
  in a session, with no other change after it, ends at the last call that names it (as before).
- **Kit version on disk: which folder?** The working folder (`cwd`) recorded in the covered sessions, in session order;
  the log value wins when both exist.
- **Hook block from a result and an attachment for the same call?** Counted once per tool call.
- **Scope of a run:** read from the path words of the runner's command only (no disk access): no path is "full suite"
  (also `.` and `./...`), one path with a file extension is "one file", paths without an extension are "folder", any
  other mix (several files, a glob, a `$variable`) is "other".
- **Failed run:** a run whose tool result is marked as an error; a background run whose notification status is
  `failed`. Red run: a failed run after at least one write since the previous run, all of them to test files (a
  path with a `test`, `tests`, `spec` or `__tests__` segment, or a file name with `test`/`spec` as a word).
- **Format version:** bumped to `2`. `compare` accepts 1 and 2 and does not refuse a mixed pair, because old logs are
  often deleted and the old result is all that is left; it prints a note naming the rows counted differently. Any
  other version is still an error.

## Assumptions & Open Questions

- [assumption] Claude Code marks a non-zero exit of a foreground shell command as an error result; a pipe that hides
  the exit code (`npm test | tail`) is not seen as a failure.
- [assumption] A background command's notification carries `<tool-use-id>` and `<status>` (seen in real logs of
  2026-12).
