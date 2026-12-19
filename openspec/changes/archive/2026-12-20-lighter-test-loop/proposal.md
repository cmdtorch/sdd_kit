# Proposal

## Why

In the main client project, tests, quality checks and the polling of background runs take about a third of the
active time of a change and more than half of the agent's work [D1]. Most of it is avoidable: task-group subagents
run full quality checks the kit does not ask for (296 runs, 157 minutes), repeat test runs only because the output
was cut by `| tail` or `| grep` (89 runs, 127 minutes), poll background runs they are never told have ended (up to
98 minutes per change), and read the whole testing protocol each time (59 reads, about 188 000 tokens) [D1].

## What Changes

- `openspec/test-commands.md` gets a new optional item ``- Quick check: `<command>` `` with the placeholder
  `<files>`, replaced by the changed files separated by spaces, as paths relative to the root of the repository
  where the command runs (the clone in a meta-repository); the rule "test commands only, no quality-check command"
  changes for this one item [Q3][Q4][Q26].
- An item `Quick check` without `<files>` counts as no quick check [Q11]. The agent's draft of the file and the ready
  message never propose the item; the developer adds it [Q17]. A quick-check command that does not start is the same
  stop as a test command that does not work [Q21].
- Every `task-implementer` subagent runs the quick check once, at the end of its work after its tests pass, on every
  file it created or changed that still exists, unfiltered; with no such file, or without a quick check, it runs no
  quality check. The project's full quality checks run once, in the end run, as today [Q3][Q12][Q13][Q20].
- Quick-check findings get their own two fix attempts; after each fix the subagent reruns its own test files once and
  then the quick check; a check still failing ends with a stop of the kind "failing check", handled like a failing
  test [Q22].
- Every test run and quality-check run of apply writes its full output to a new log file in the system temporary
  folder, outside the project, with a name no other run uses, and the agent reads that file; a run is not piped
  through `tail`, `head` or `grep`. E2E runs through the kit's script do not change [Q5][Q15][Q24].
- A command is not run again without an edit in between only to see more of its output; a rerun after an environment
  fix, a developer's answer or a wait for a shared resource is allowed [Q18].
- Inside a subagent the rerun after a fix runs the failing test files with the one-file command, never the
  failed-only command; the main agent uses the failed-only command only while no subagent runs, and its run after the
  end-run fix stays on the failing files with the one-file command [Q6][Q16][Q19].
- A `task-implementer` subagent runs every test run and quick check in the foreground with the Bash time limit raised
  to its 10-minute maximum; never in the background and never with sleep-and-check commands [Q7].
- A subagent does not start a test or quick-check command written as longer than 10 minutes, and does not start
  again or move to the background a run that reached the limit; in both cases it ends with a stop report [Q14][Q23].
  The main agent handles it like the stop for a command that does not work: independent groups first, then the
  command and the cut run for the developer, with the suggestion to write the duration or a narrower command; it does
  not run the command in the background itself [Q25]. The main agent keeps its rule for long runs in the background
  [Q7].
- The test rules a subagent needs move into a section `## Tests` of the `task-implementer` definition; neither the
  definition nor the hand-off of `subagents.md` sends the subagent to `testing.md`, which keeps the main agent's rules
  and points to that section [Q8].
- No stamp gate: changes in flight follow the new rules after the kit update. Release 0.13.0, not breaking [Q9].
- Out of scope: the E2E stage, the TDD red phase, the reviewers, a fresh session for apply and the profiler [Q10].

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `workflow/test-commands`: the file accepts the optional `Quick check` item with `<files>`; the draft and the
  ready message never propose it [Q4][Q11][Q17][Q26].
- `workflow/test-runs`: quick checks in subagents and their fix attempts, test output in a log file, no rerun only
  for output, the rerun after a fix, foreground runs with the 10-minute limit inside a subagent and the handling of
  its stop; the long-run rule applies to the main agent; fix subagents no longer use the failed-only command
  [Q3][Q5][Q6][Q7][Q12][Q13][Q14][Q15][Q16][Q18][Q19][Q20][Q21][Q22][Q23][Q24][Q25].
- `workflow/subagent-apply`: the `task-implementer` definition carries the test rules a subagent needs, and the
  testing protocol points to it [Q8].

## Impact

- `kit/openspec/protocols/testing.md` (§5, §6, §8), `kit/openspec/protocols/subagents.md` and
  `kit/claude/agents/task-implementer.md` [Q3][Q5][Q7][Q8].
- `kit/openspec/tooling/lib/test-commands.mjs` reads the `Quick check` item [Q4].
- `kit/openspec/tooling/hooks/test-run-guard.mjs` keeps its behaviour: it acts only on the full-suite command, so it
  never moves a subagent's own-file run to the background [Q7].
- After the archive, the Purpose of the main spec `workflow/test-runs` is updated by hand: a long run no longer
  "never ends at the tool time limit without a result"; a subagent run that reaches the limit ends with a stop report
  [Q14][Q25].
- Tests, `docs/how-it-works.md`, `docs/decisions.md`, `CHANGELOG.md` (0.13.0) and the site page on the test
  commands [Q9].

## Assumptions & Open Questions

- A command written as exactly 10 minutes is not longer than the limit: a subagent starts it in the foreground
  [assumption].
