# Test review — fewer-e2e-tests

Verdict: READY

Round 2. Input: `node openspec/tooling/bin/review-input.mjs --change fewer-e2e-tests` (73 scenarios, every one with at
least one marked test). This round I re-read the tests changed since round 1: the new describe block "e2e/pruning: the
record of a finished pruning" in `tests/e2e-pruning-protocol.test.mjs`, and the tests at
`tests/e2e-prune.test.mjs:243` and `:268`. I also checked them against `kit/openspec/protocols/e2e.md` §13.7. All 54
tests in `tests/e2e-pruning-protocol.test.mjs` and `tests/e2e-prune.test.mjs` pass. None is skipped or marked todo.

Round 1 findings that are now resolved:

- **T1 (major), Finished pruning recorded.** Fixed. `tests/e2e-pruning-protocol.test.mjs:269` checks the §13.7 rule:
  write the `## Pruning` section at the end of the archived `e2e.md`, `Status:` is `done`/`postponed`, the entry
  forms, and the three `delete` endings, including `not covered — consent: <the developer's words>`. It also checks
  that the example shows a kept test, a deleted test with `covered by <file>:<line>`, and a deleted test with consent.
  `:282` checks that step 3 of the command ends each change with the `## Pruning` record and limits edits to the
  pruned E2E files and the archived `e2e.md`. If either rule is removed, a test fails. Together with the existing
  check and parser tests in `tests/e2e-pruning-record.test.mjs`, the THEN is covered.
- **T6 (minor), Reference only in another E2E test.** Fixed. `tests/e2e-prune.test.mjs:243` now checks that the text
  output ends the main path's entry with "— not covered" on the line under its title. It also checks that no
  `covered by e2e/` appears.
- **T7 (minor), Accepted case during pruning.** Fixed. `tests/e2e-prune.test.mjs:268` now has the marker.

Round 1 findings that remain (all minor, so they do not block):

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T2 | minor | tests/e2e-check.test.mjs:210 | e2e/stage :: Archived change after pruning | The doctor half only asserts `doesNotMatch` on doctor's output. It never checks that doctor actually ran. No test runs `check-e2e --change archive/<name>` on the archived change whose case lost its test. | If doctor crashed, or `check-e2e` started reporting coverage for archived changes, this test would still pass. | Assert doctor's exit code or a known output line. Add `checkE2e` on `archive/2026-11-20-sale-export` and assert there is no error naming "Export of an empty month". |
| T3 | minor | tests/e2e-prune.test.mjs:274 and the following error tests | e2e/pruning :: Unknown change name / Open change named / Change already pruned / Named change without E2E runs / Nothing to prune | The script side is asserted well: exit 1, the message, and no file changed. The AI-side rule is not asserted: relay the script's error and change no file; say "nothing to prune" when none is listed. | If §13.1 or command steps 1–2 stopped telling the AI to stop on an error, the AI could edit files anyway, and these tests would still pass. | Add text assertions for the §13.1 error rule and for command steps 1–2. |
| T4 | minor | tests/e2e-prune.test.mjs:331; tests/e2e-pruning-protocol.test.mjs | e2e/pruning :: Command without a name | "Each with its own list and consent" is not asserted. Only "one at a time" is. | A reworded command that shows one combined list with a single consent would still pass. | Assert the "each with its own list and consent" wording. |
| T5 | minor | tests/e2e-prune.test.mjs:183 | e2e/pruning :: File shared with an open change | The AI rule in §13.2, "name it to the developer and record it as `later`", is not asserted. | If that rule were removed, the tests left for later would never be offered again, and these tests would still pass. | Assert the §13.2 sentence in the protocol text tests. |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
