# Proposal

## Why

Run on a real feature, the session profiler counted 6 916 minutes of "tools" for one `AskUserQuestion` call: the
agent asked the developer a question in the chat and waited almost five days for the answer. That is waiting for a
human, or a break, not tool work, so the report hid where the time went.

## What Changes

- The time from a question the agent asks the developer through its question tool (`AskUserQuestion`) to the answer
  counts like a pause before a human message: waiting for a human up to the break threshold, a break as a whole when
  longer.
- Such a call is still listed in the top list by time, so the long waits stay visible.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `profiler/session-report`: the requirement "Waiting for a human and breaks" also covers questions through the question tool.

## Impact

- `profiler/lib/timeline.mjs` and its tests. No kit or installer file changes.

## Clarifications

- Mockups: none; the profiler has no user interface (maintainer decision, the owner delegated the questions on
  2026-12-19).
