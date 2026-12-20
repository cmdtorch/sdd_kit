# Test review — guard-heredoc-body

Verdict: READY

Second round. All 14 scenarios of the requirement have a marked test in `tests/test-run-guard.test.mjs`. Each test
runs the hook as a real process with the scenario's given data (`MAKE`, `agent_type` `task-implementer`). Block cases
assert exit code 2 and the rule text. Pass cases assert exit code 0 and an empty stderr. The file passes (34/34, none
skipped).

The first-round findings are fixed:

- T1 (`<<-` with tabs): a `make test` line after the tab-indented `\tEOF` is now asserted blocked (line 201). A hook
  that ignored `-` or did not strip leading tabs would now fail. The `<<EOF` + `\tEOF` case still passes, so a hook
  that stripped tabs for plain `<<` would fail too.
- T2 (quoted delimiters): `<<"EOF"` and `<< 'EOF'` each get a trailing `make test` line asserted blocked (line 211).
  `<<'EOF'` gets the same check in the heredoc-body test (line 186). A hook that kept the quotes or the space in the
  delimiter word would now fail.
- T3 (two heredocs): a `make test` line after `B` is now asserted blocked (line 227). A hook that never ended the
  second body would now fail.

No blocker, major or minor findings remain.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| — | — | — | — | None. | — | — |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
