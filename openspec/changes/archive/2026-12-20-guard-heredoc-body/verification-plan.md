# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| workflow/test-runs | How a command line is matched with the full-suite command | One-file command passes | integration | no | temporary project with ``Full suite: `make test` `` and ``One file: `make test FILE=<file>` ``; the hook run as a process with `agent_type` `task-implementer` (existing test, kept) | — |
| workflow/test-runs | How a command line is matched with the full-suite command | Full suite inside a longer command line | integration | no | same project and hook process (existing test, kept) | — |
| workflow/test-runs | How a command line is matched with the full-suite command | Full suite wrapped in another program | integration | no | same project and hook process (existing test, kept) | — |
| workflow/test-runs | How a command line is matched with the full-suite command | Full suite inside a quoted shell string | integration | no | same project and hook process (existing test, kept) | — |
| workflow/test-runs | How a command line is matched with the full-suite command | Extra spaces | integration | no | same project and hook process (existing test, kept) | — |
| workflow/test-runs | How a command line is matched with the full-suite command | Full suite with its output piped | integration | no | same project and hook process (existing test, kept) | — |
| workflow/test-runs | How a command line is matched with the full-suite command | Full suite as a line of a heredoc body | integration | yes | same project and hook process; command `cat > notes.md <<'EOF'`, `make test`, `EOF` joined by line breaks; also `<<EOF`, a body with an unbalanced quote (`don't`) and a body line `make test 2>&1 \| tail` | — |
| workflow/test-runs | How a command line is matched with the full-suite command | Full suite on the line of the heredoc operator | integration | yes | same project and hook process; command `make test <<EOF`, `input`, `EOF`; also `cat <<EOF && make test` with a body and delimiter | — |
| workflow/test-runs | How a command line is matched with the full-suite command | Heredoc with leading tabs before the delimiter | integration | no | same project and hook process; `<<-EOF` with tab-indented body and delimiter; also `<<EOF` with a tab-indented delimiter, where the body does not end and the rest is skipped | — |
| workflow/test-runs | How a command line is matched with the full-suite command | Heredoc with a double-quoted delimiter | integration | no | same project and hook process; command `cat > notes.md <<"EOF"`, `make test`, `EOF`; also `<< 'EOF'` with a space after the operator | — |
| workflow/test-runs | How a command line is matched with the full-suite command | Full suite after the delimiter line | integration | yes | same project and hook process; command `cat > notes.md <<EOF`, `text`, `EOF`, `make test`; also a body line `EOF2` that is not the delimiter | — |
| workflow/test-runs | How a command line is matched with the full-suite command | Two heredocs on one line | integration | no | same project and hook process; command `cat > a.md <<A && cat > b.md <<B`, `make test`, `A`, `make test`, `B` | — |
| workflow/test-runs | How a command line is matched with the full-suite command | Heredoc without a delimiter line | integration | no | same project and hook process; command `cat > notes.md <<EOF`, `make test` | — |
| workflow/test-runs | How a command line is matched with the full-suite command | Here-string is not a heredoc | integration | yes | same project and hook process; command `cat <<<EOF`, `make test`; also `cat <<< "text"`, `make test` | — |

## Exclusions

| Capability | Scenario | Reason |
|---|---|---|
| — | — | None. |

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| workflow/test-runs | How a command line is matched with the full-suite command | [desc], proposal: Clarifications |

## Environment

- Node.js and the repository's test helpers only; each test writes `openspec/test-commands.md` into a temporary
  project and runs `kit/openspec/tooling/hooks/test-run-guard.mjs` as a process with a JSON hook input.
- Running application: no
