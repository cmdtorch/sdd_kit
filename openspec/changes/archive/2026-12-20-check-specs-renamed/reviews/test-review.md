# Test review — check-specs-renamed

Verdict: READY

Both scenarios have a real test with exact assertions. A mutation check confirmed the key test: with the
`delta.renamed` exclusion removed from `check-specs.mjs` (in a scratch copy), "A renamed requirement keeps its
scenario names" fails and "Name used twice" still passes, as expected.

- "Name used twice" (tests/delta-specs.test.mjs:276) asserts `ok: false`, exactly one scenario-name error, the
  full message (names "Export starts" and requirement "Sales export" of the main spec) and the line (8).
- "A renamed requirement keeps its scenario names" (tests/delta-specs.test.mjs:308) builds the exact GIVEN
  (RENAMED FROM/TO plus MODIFIED with the same two scenario names) and asserts no scenario-name finding, no
  finding at all and `ok: true`.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T1 | minor | tests/delta-specs.test.mjs:308 | A renamed requirement keeps its scenario names | no test shows that a RENAMED section still leaves the other, untouched main-spec requirements in the uniqueness check | if the code dropped all main-spec scenarios whenever a delta has `## RENAMED Requirements`, both tests still pass | add a second requirement to the main spec that the delta does not touch, and an ADDED scenario in the same delta that reuses its scenario name; assert one error |
| T2 | minor | verification-plan.md | Name used twice | the plan names the capability `orders`; the test uses `inventory/export` | none (the capability name does not matter to the rule) | align the plan text with the test, or leave as is |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
