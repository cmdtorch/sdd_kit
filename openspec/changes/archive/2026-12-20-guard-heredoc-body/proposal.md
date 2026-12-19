# Proposal

## Why

The `test-run-guard` hook blocks a `task-implementer` subagent that writes a file with a heredoc when one line of
the heredoc body equals the project's full-suite command (for example a notes file with the line `npm test`). The
body is data, not a command, but the hook splits the whole command line at line breaks and looks at every line.
This was seen twice in real subagent runs: the subagent could not write its file and lost time working around the
block.

## What Changes

- The `test-run-guard` hook skips the body of every heredoc in a Bash command line: the lines after a heredoc
  operator (`<<WORD`, `<<-WORD`, `<<'WORD'`, `<<"WORD"`) up to the line that holds only the delimiter word are not
  looked at. With `<<-` the delimiter line may start with tabs. Several heredocs on one line are skipped one after
  the other.
- The command line that holds the `<<` operator is still looked at, and so is every line after the delimiter line:
  `npm test <<EOF` still matches, and a full-suite command after the heredoc still matches.
- A here-string `<<<` is not a heredoc: nothing after it is skipped.
- An unterminated heredoc (no delimiter line) skips the rest of the command line.
- Nothing else changes: the split points, the dropped wrappers and redirections, the quoted-string rule, the two
  block rules and the fail-open behaviour stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `workflow/test-runs`: the requirement "How a command line is matched with the full-suite command" adds the rule
  that a heredoc body does not match, with its scenarios.

## Impact

- `kit/openspec/tooling/hooks/test-run-guard.mjs` (the heredoc skip before the command line is split) and its
  tests in `tests/test-run-guard.test.mjs`.
- `docs/how-it-works.md` (the row of `test-run-guard`) and `CHANGELOG.md` (a bullet in the `0.13.0` entry).
- `openspec/tooling/lib/command-line.mjs`, shared with `boundary-guard`, does not change.
- Projects: no action. The hook blocks less than before; it never blocks more.

## Clarifications

Every answer below is a maintainer decision: the owner delegated the decisions on 2026-12-20.

- **Does the change have UI mockups?** No. The change is a hook fix with no UI.
- **Is a heredoc body looked at?** No. The lines after a heredoc operator up to its delimiter line are skipped, for
  every heredoc on the line. `<<-` allows leading tabs before the delimiter.
- **Is the line with the `<<` operator looked at?** Yes. `npm test <<EOF` still matches.
- **Is a here-string `<<<` a heredoc?** No. Nothing is skipped after it.
- **What does an unterminated heredoc do?** It skips to the end of the command line.
- **Does fail-open behaviour change?** No.
- **Is a new decision record needed in `docs/decisions.md`?** No. The change applies the existing rule that data is
  not a command (as for quoted strings) to one more shell form; no new trade-off is made.
