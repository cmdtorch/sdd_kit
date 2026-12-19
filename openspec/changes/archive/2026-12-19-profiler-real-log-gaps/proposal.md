# Proposal

## Why

The first baseline over seven real features of a client project showed three gaps in the session profiler:

- Up to 272 minutes of a feature were `other`. The agent had ended its turn while background work ran (background
  subagents, background commands, monitors); the next record was a task notification, not a human message, so no kind
  covered the pause. Since kit 0.5.0 subagents often run in the background, so this is common.
- Three of the seven features showed no test run at all: the project runs its tests through a task runner
  (`mise run be:test <file>`), which the fixed runner list does not know.
- A logs folder whose project folders are symbolic links (a folder that holds only one project's logs, so the
  maintainer's own session is not profiled) gave "no session touches the change".

## What Changes

- A new kind of time, `background`: the pause from the end of the agent's turn to the next task notification, when no
  human message comes first. In the priority order it comes after `model` and before `waiting for a human`.
- A test run is also a task-runner command whose task name contains `test` (`mise run be:test`, `make test`,
  `just test`, `task test`, `npm run test:unit`); the option `--test-command <prefix>` (repeatable) adds a
  project's own command prefix, such as `mise run fe:integration`.
- The logs folder follows symbolic links to project folders.
- The comparison shows the new kind like the others. Results of format 1 without it compare as 0.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `profiler/session-report`: the kinds of time gain `background`; test runs gain task runners and `--test-command`; the command gains `--test-command`; the logs folder follows symbolic links.

## Impact

- `profiler/lib/timeline.mjs`, `profiler/lib/logs.mjs`, `profiler/lib/session.mjs`, `profiler/lib/render.mjs`,
  `profiler/lib/compare.mjs`, `profiler/profile.mjs`, `CONTRIBUTING.md`, `CHANGELOG.md` and their tests. No kit or
  installer file changes.

## Clarifications

- Mockups: none; the profiler has no user interface. The owner delegated the questions of this work on 2026-12-19
  ("делай"); every decision here is the maintainer's.
