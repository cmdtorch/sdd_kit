# Design

## Context

The test loop of apply is set by text the agents read, not by code: `kit/openspec/protocols/testing.md` (§5 during
apply, §6 the end of apply, §8 the test commands file), `kit/openspec/protocols/subagents.md` (the hand-off, §7 stops,
§8 the final group), `kit/openspec/protocols/apply.md` (§2 stops) and the subagent definition
`kit/claude/agents/task-implementer.md`, which today tells the subagent to follow the whole `testing.md` [D1][Q8].
Code takes part in two places only: `kit/openspec/tooling/lib/test-commands.mjs` parses `openspec/test-commands.md`
with the labels `One file`, `Failed only` and `Full suite`, and the hook `test-run-guard.mjs` blocks the file's
full-suite command inside a `task-implementer` and a long full suite in the foreground elsewhere [Q4][Q7]. The hook
reads no other command, so it never moves a subagent's own-file run to the background [Q7]. See proposal.md for why.

## Goals / Non-Goals

**Goals:**
- Every rule of the delta specs is stated in the text the agent that follows it reads: the subagent's rules in the
  section `## Tests` of the `task-implementer` definition, the main agent's rules in `testing.md`,
  `subagents.md` and `apply.md` [Q8][Q30].
- A subagent of apply no longer needs `testing.md`: neither its definition nor the hand-off names it [Q8].
- No rule a subagent follows today is lost in the move [Q8].

**Non-Goals:**
- No new hook and no new block: the new rules are text rules, as the decisions ask for no enforcement [D1][Q9].
- No change to the E2E stage, its script `e2e-run.mjs`, the TDD red phase, the reviewers or the profiler [Q10][Q28].

## Decisions

### The `Quick check` item in the parser

`LABELS` of `lib/test-commands.mjs` gains `Quick check`; the parser then reads it like the other items, with its
optional duration and per repository section [Q4][Q26]. A new export `quickCheck(parsed, repository)` returns
`{ command, minutes }` only when the item's command holds `<files>`, otherwise `null`, so "an item without `<files>`
counts as no quick check" has one place in code and is testable [Q11]. A second export
`quickCheckLine(command, files)` replaces `<files>` with the paths joined by single spaces [Q4][Q12]. The kit never runs the command; the helper
serves the tests and future tooling [Q12]. Alternative rejected: leaving the label out of the parser and keeping the
rule in text only, which leaves the two `workflow/test-commands` parsing scenarios without a code test [Q4].

### test-run-guard keeps its logic; one message changes

The hook's matching stays as it is: a full-suite command followed only by redirections (`> /tmp/x.log 2>&1`) already
matches, so the log-file rule keeps the full-suite block inside a subagent and the background rule outside it
[Q5][Q7]. Its message to a subagent today says "with the one-file command, or only the failed tests"; it changes to
"each with the one-file command", because a subagent no longer uses the failed-only command [Q19]. Tests add the
redirected full suite and the foreground one-file run of 3 minutes inside a subagent [Q7].

### The subagent's rules live in `task-implementer.md`

The definition gets a section `## Tests` that states, in short lines, every rule a subagent needs: TDD order, the
marker format, the essentials of a good test (every THEN asserted with exact values, the error itself asserted, a
mock call never the only assertion), own test files with the one-file command, no folder, failed-only or full-suite
run, the log file, no rerun only for output, the rerun of the failing files after a fix, the foreground runs with
`timeout: 600000`, the stop above the limit, the quick check with its exit-status rule and its own two attempts, the
broken-command stop, two fix attempts for a failing test, no weakening of a test, and the existing E2E fix rule
[Q8][Q19][Q22][Q27][Q28][Q29][Q30]. The line "follow `openspec/protocols/testing.md`" goes; the line on long runs in
the background goes [Q7][Q8]. `testing.md` §5 keeps the main agent's rules and says that a subagent's rules are in
that section [Q8]. Alternative rejected: a separate protocol file for subagents, which the subagent would still read
as an extra file [Q8].

### Where each main-agent rule goes

| Rule | Place |
|---|---|
| `Quick check` item, its placeholder, its paths, never proposed | `testing.md` §8 [Q4][Q11][Q17][Q26] |
| log file, no rerun only for output, failed-only only while no subagent runs | `testing.md` §5 [Q5][Q15][Q18][Q19][Q24] |
| one-file rerun after the end-run fix, full quality checks only in the end run | `testing.md` §6, `subagents.md` §8 [Q3][Q16] |
| the stops "failing check" and "run cut at the time limit", with independent groups first, the command and the log end shown, no background run by the main agent | `apply.md` §2, `subagents.md` §7 [Q22][Q25] |
| the hand-off no longer names `testing.md` for the subagent | `subagents.md` opening paragraph [Q8] |

### Log file names

The rule names the place and the uniqueness, and gives one form as an example:
`${TMPDIR:-/tmp}/sdd-<change>-<group or task>-<YYYYMMDDTHHMMSS>.log`, written with `> <log> 2>&1` [Q24]. Parallel
groups differ by their group number, and runs of one group differ by the timestamp [Q24]. Alternative rejected:
`mktemp`, whose options differ between Linux and macOS [Q24].

### No stamp gate

No text names a kit version for the new rules, and no section keeps the earlier rules, as in R81 [Q9]. The release is
0.13.0, a MINOR entry without **Breaking** [Q9]. The decision goes into `docs/decisions.md` as R88 [Q9].

## Risks / Trade-offs

- [A subagent's run of more than 10 minutes now stops the group instead of running in the background] → the stop
  report names the command and its log, and the developer writes the duration or a narrower command; such runs are
  rare for single test files [Q14][Q25].
- [A text rule can be ignored by the agent] → the rules are short and stated where the agent reads them; the profiler
  measures the effect on the next changes of the main client project [D1][Q9].
- [A quick check that exits 0 with warnings lets warnings through] → the project's command decides what fails; the
  end run still runs the full quality checks [Q29][Q3].
- [Without `Failed only` in subagents, a rerun of a large own test file takes longer] → the file is the group's own,
  and the failed-only state is unreliable in a shared working folder [Q19].

## Migration Plan

Changes in flight switch at `node installer/sdd-kit.mjs update`; nothing in a project needs editing. A project adds
the `Quick check` item by hand when it wants quick checks in groups [Q9][Q17].

## Assumptions & Open Questions

- A command written as exactly 10 minutes is not longer than the limit: a subagent starts it in the foreground
  [assumption].
