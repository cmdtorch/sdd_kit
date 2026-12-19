# Spec review — remove-qa-schemas

Verdict: READY

Second run, after the fixes of S1–S8 of the first run. Each REMOVED + ADDED pair (a requirement removed and added
again under a new name, because OpenSpec 2.2.0 rejects a MODIFIED block that drops a scenario) was judged as intended.

Status of the first-run findings:
- S1 fixed: workflow/environment-check "Failed start is decided by the developer" is MODIFIED; both AND lines now say
  "every scenario listed for E2E in `e2e.md`".
- S2 fixed: metarepo/e2e "E2E tests live in the root …" is MODIFIED without "the `e2e` cases".
- S3 fixed: workflow/manual-checks "Unverified automated checks need consent to archive" speaks of scenarios with a
  `unit`/`integration` plan row; both scenarios can be set up.
- S4 fixed in substance: the new e2e/stage requirement "A case of the E2E stage is a listed scenario" defines "case" and
  "accepted case"; the ADDED gate requirement uses "listed scenario". One residual wording point is S10.
- S5 fixed: "Effort given as the reason" checks the text of `testing.md` and the verification-plan instructions.
- S6 fixed: "Skip before the stage lists the listed scenarios for QA" covers the skip before the stage.
- S7 open (minor, see S11): a delta cannot change a Purpose; nothing in the specs says what happens to it.
- S8 fixed: "Update without --yes stops the same way" and "Change without a readable schema does not stop the update".

| ID | Severity | Where | Finding | Evidence | Suggested action |
|---|---|---|---|---|---|
| S9 | minor | e2e/stage › "A case of the E2E stage is a listed scenario" | The requirement says an accepted case SHALL be a listed scenario, but no scenario says what `check-e2e` does when `## Accepted cases` names a scenario that `## Scenarios` does not list. A developer may ask whether that is an error or ignored. | delta `e2e/stage/spec.md:6-11` | Add a scenario: `## Accepted cases` names `inventory/sale-export :: Export starts`, which is not listed; `check-e2e` reports an error that names "Export starts" (or state that it is ignored). |
| S10 | minor | e2e/stage › "Skipped E2E lists the e2e cases for QA" | The scenario name still says "e2e cases", while its text and the sibling scenario speak of listed scenarios. The name is a test key, so keeping it may be deliberate. | delta `e2e/stage/spec.md:79` | Keep the name if the existing test key must stay; otherwise rename it to "Skip during the stage lists the listed scenarios for QA". |
| S11 | minor | Purpose of ui-sources/coverage and e2e/tests; the four retired capabilities | Carried over from S7. `ui-sources/coverage` Purpose still says "in the test-case workflows its test cases are labelled …"; `e2e/tests` Purpose still says "which cases or scenarios". After the archive `test-cases/document`, `test-cases/review`, `test-cases/coverage` and `workflow/test-case-schemas` keep only a Purpose. The specs cannot fix this; it must be handled outside the deltas. | main `ui-sources/coverage/spec.md:4`, `e2e/tests/spec.md:4`; proposal.md "Modified Capabilities" | Make sure the tasks delete the four retired spec folders after the archive and rewrite the two Purpose lines by hand. |

No blocker and no major. Coverage of Q2 (A–D), Q3 and Q4 is complete. Every main requirement that named
`clarify-ai-qa`, `clarify-qa`, test cases, `@case` coverage or the AI QA reviewer is MODIFIED, REMOVED, or REMOVED and
ADDED again in a delta. `@case` references are not selected, not counted as coverage, and not warned about.
