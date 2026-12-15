# Test review — own-tests-only

Verdict: READY

Round 2, after the fixes of T1–T3 from round 1. All 57 planned scenarios have a marked test. The nine test files
pass: 384 tests, 0 failed, 0 skipped, 0 todo.

- T1 (major) is fixed. `tests/schemas.test.mjs:378` is a new test with the marker
  `e2e/tests :: Protocol forbids a run of the whole folder`. For each of the four kit schemas it checks the E2E
  sentence of the flattened apply instruction: `e2e-run.mjs --change <name> -- <files>`, with only the change's E2E
  test files after `--` and never the whole E2E test folder. It also has a `doesNotMatch` that fails on
  `e2e-run.mjs --change <name>` followed by a closing backtick, which is the old wording. The four schema texts now
  carry the new sentence (`lean` :429, `clarify` :582, `clarify-qa` :639, `clarify-ai-qa` :630).
- T2 (minor) is fixed. `tests/e2e-protocol.test.mjs:50-55` now checks every command line in §7 that runs
  `e2e-run.mjs --change <change>`, except `--state`, and requires ` -- ` followed by a file or a title. It also
  asserts that §7 has at least one such line.
- T3 (minor) is fixed. `tests/test-runs-protocol.test.mjs:58` now does three checks. The four own-test-file bullets
  must name no version and have no version wording. §5 and §6 must have no `stamped below`, `stamped before` or
  `without the stamp` exception. The only full version that §5 and §6 may name is `0.5.0`. A wording like "Changes
  stamped below 0.8.0 still run the full suite" in §6 now fails twice.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T4 | minor | tests/e2e-protocol.test.mjs:51-52 | e2e/tests :: Protocol forbids a run of the whole folder | The per-line check only finds runs written on one raw line as `e2e-run.mjs --change <change>`. | A prose sentence in §7 that wraps between `e2e-run.mjs` and `--change <change>` and passes no files would not be checked line by line. The flattened sentence assertions still cover the stated rule. | Optional: apply the same check to the flattened section, with every `e2e-run.mjs --change <change>` not followed by `--state` followed by ` -- `. |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
