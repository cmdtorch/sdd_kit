# Test review — e2e-run-own-files

Verdict: READY

All 8 scenarios have marked tests that exercise the behaviour: `e2e-run.mjs` is run as a process against a temp
project, with a fake `npx` that records its arguments. The selection tests assert the exact Playwright argument
list after `--reporter=json` with `deepEqual`. So an extra file (for example `login.spec.ts`), a missing file, a
dropped option or a lost selection fails the test. The protocol scenario is checked against both
`kit/openspec/protocols/e2e.md` §7 and the apply instruction of every schema. Multi-file selection is also covered
by the existing tests that expect `OWN_FILES` (two files). The marked tests pass (12/12), and none are skipped.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T1 | minor | tests/e2e-stage.test.mjs:723 | No E2E test of the change yet | The folder is checked with the loose `/e2e\//`. The match can come from any part of the message, not from where it names the folder to write the tests in. | An error that names another folder (for example `tests/`) but has `e2e/` anywhere else in the text would still pass. | Assert the exact phrase, for example `r.err.includes('in e2e/ with')`, or match `/no test in e2e\/ references/`. |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
