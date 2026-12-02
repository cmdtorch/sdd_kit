---
title: Keeping a change fast
description: Where the hours and the tokens of a change go, and the settings and habits that cut them.
---

A change costs time in three places: waiting for your answers, test runs during apply, and the E2E stage. Most
of the fixes are a setting you make once per project.

:::note
The run-side speed-ups below arrived in kit 0.6.0–0.7.0. Changes started on an older kit keep their old rules,
so update the kit first and start new changes on it.
:::

## Check your kit version

```bash
node openspec/tooling/bin/doctor.mjs
```

The `kit:` line is the installed version. A change is stamped with the version it was created on (`x-sdd-kit` in
its `.openspec.yaml`) and keeps most of that version's rules to the end, so an update speeds up the changes you
start after it.

## Answer in one sitting

The agent plans by itself and stops only when it needs you. On one measured feature the agent waited for answers
for about six hours, next to fifteen hours of work.

- Switch on Claude Code's notifications (`/config`, *Notifications*) so you know when it waits.
- Answer a whole round at once. Forward the questions you cannot answer straight away, not at the end.
- Pick the depth that fits: `low` for a change whose behaviour you already know, `medium` by default, `high`
  only where a mistake in data, money or permissions is expensive. A deeper level makes the agent read more
  code, which is where the planning tokens go.

## Size the change

One change is one thing a user can do. A change with thirty scenarios has thirty scenarios of tests, review and
E2E, all in one context. Two changes of fifteen are easier to run, to fix and to review.

Use `lean` for a change nobody has to guess about: it has no question rounds and no spec review.
See [Choosing a schema](/practices/choosing-a-schema/).

## Start apply in a clean chat

```text
/clear
/openspec-apply-change add-promo-code
```

Apply works from the artifacts. A planning conversation left in the context is paid for again on every step.

## Tell the kit how your tests run

This is the largest saving during apply. The file `openspec/test-commands.md` holds three commands:

```markdown
# Test commands

- One file: `make test FILE=<file>`
- Failed only: `make test-failed`
- Full suite: `make test` — 12 min
```

With it, every task group runs only its own test files, and the full suite runs once at the end. Without it the
agent falls back to wider runs: a folder or the whole suite, many times.

- The agent drafts the file on the first `clarify` change. Review the draft; do not decline it.
- Add the flags that make a run cheap, such as reusing the test database.
- Write the duration of the full suite. A long run then starts in the background, where no time limit cuts it
  off before it reports.

## E2E: keep the tests, change how they run

The E2E stage is the slowest part of a change. The kit does not drop tests to save time; it runs them
differently.

| Setting | What it does |
|---|---|
| `E2E_WORKERS` | Playwright workers. Two by default so the machine stays usable. Set `4` or `50%` on a strong machine or when you are away from it. |
| `reuseExistingServer: true` | In the `webServer` of your `playwright.config`: E2E uses the application that is already running. A config the kit wrote has it; add it by hand to an older one. |
| Start the app yourself | When the agent asks who starts the application, give it the address of a running one. Start-up time is paid once. |

While a failing test is being fixed, only that test reruns; one full run at the end proves the stage. A test
gets three fix attempts, then the agent stops and asks you. Decide quickly: a waiting agent is the slow path.

A backend-only change gets no E2E. To skip the stage for one change, say so; the cases are then listed under
"Not verified automatically" in `apply-report.md`, visible to the reviewer.

## What not to do

- **Do not run two changes with E2E on one machine at once.** They share the application, the database and
  the CPU, and both get slower and flaky.
- **Do not weaken or delete a test to get green.** The archive gate and the test reviewer will send it back,
  and the second round costs more than the fix.
- **Do not answer "up to you".** It comes back as a follow-up question.

## Measure before you tune

The agent writes `apply-report.md` and records every E2E run in `e2e-runs.json` inside the change. When a
change felt slow, look there first: the number of E2E runs and of fix attempts shows whether the time went into
running tests or into fixing them.
