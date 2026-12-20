## Why

The first full bench run (kit v0.13.1, 2026-12-20) found two bench bugs, both in feature `3-done-toggle`:

- **Cost counted many times.** With `--resume`, the CLI's `total_cost_usd` is the cost of the whole session so far,
  not of the turn. The bench added these totals, so a session's early cost was counted again on every turn. The
  feature stopped at the 40 USD limit with about 6 USD really spent, and the summary costs of the other features were
  too high too.
- **Questions after planning got no answer.** In apply, the agent asked how the E2E tests run (two options with a
  recommendation). The bench answers chat questions only in planning; after planning it sent
  `Go on with the open tasks of done-toggle.` 13 times, and the agent answered each time that it waits for a choice.

## What Changes

- The cost of a turn is the session total the CLI reports minus the total it reported on the previous turn of the
  same session (the whole total on the first turn of a session). `run.log` shows the turn cost and the session total.
  The cost limit and the summary use the turn costs.
- After planning, when the bench sends one of its plain messages (open tasks, the apply report, a blocked archive),
  it answers the agent's last message like a chat question: the first matching `## Chat` entry of the answers file,
  else the plain message with `Where a choice is open, take your recommendation.` added. The reply and its source are
  recorded in `run.log`.
- Repository only (`bench/`, not shipped in the kit). No kit version change; the CHANGELOG notes it under
  `## Unreleased`.

## Clarifications

- **UI mockups:** none; the change has no UI. (Maintainer decision; the owner delegated decisions.)
- **Slash commands after planning** (`/openspec-verify-change`, `/openspec-archive-change`) stay as they are: a
  command with extra text could be read as an argument. (Maintainer decision.)

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `bench/run`: the next message after planning answers a question; the cost limit uses per-turn costs.
- `bench/answers`: the chat reply is also used after planning.

## Impact

- `bench/lib/drive.mjs`, `bench/lib/agent.mjs` (header comment only, if needed), `tests/bench-run.test.mjs`,
  `tests/bench-answers.test.mjs`, `tests/helpers/bench-stub-claude.mjs` (if the stub needs it), `bench/README.md`,
  `CHANGELOG.md` (`## Unreleased`).
