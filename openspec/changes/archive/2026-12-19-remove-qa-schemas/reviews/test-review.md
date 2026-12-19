# Test review — remove-qa-schemas

Verdict: READY

Second round. All findings of the first round (T1–T8) are fixed. There are no new blocker or major findings.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T9 | minor | tests/hooks.test.mjs:400 | workflow/schema-starter :: Choosing the high level | The fix for T8 added a real-CLI test that creates the change with `--schema clarify` and reads `schema: clarify` back from `.openspec.yaml`. That test has no marker. The marked test is still a text test of the menu. The `Depth: high` line is written by the agent, so a text test of the instruction is acceptable for that half. | None in the suite as a whole: the unmarked real-CLI test catches a wrong schema. Only the trace does not link it to the scenario. | Optional: put the same marker above the real-CLI test "the rerun with --schema clarify creates the change on clarify". |

## Check of the first-round findings

- **T1 (fixed).** `tests/e2e-protocol.test.mjs:130` is marked. It asserts the Main round row and the rule in `questions.md`, the `clarify` schema instruction, and §1 of `e2e.md`. All of them must say "whether the change needs E2E and against which backend".
- **T2 (fixed).** `tests/e2e-protocol.test.mjs:140` is marked. It asserts the `lean` schema instruction ("before the first task ask … and record the answer in `e2e.md`") and the `lean` paragraph of §1.
- **T3 (fixed).** `tests/e2e-protocol.test.mjs:116` is marked. It asserts all three parts of the THEN: `write no E2E test, set Mode: skipped`, the skip note, and "tell the developer that E2E was skipped".
- **T4 (fixed).** `tests/e2e-protocol.test.mjs:106` is a separate marked test. It asserts "at the end of the implementation", the QA list in §11 and §12, and the message to the developer.
- **T5 (fixed).** `tests/e2e-protocol.test.mjs:99` now also asserts "tell the developer that E2E was skipped".
- **T6 (fixed).** `tests/installer.test.mjs:772` removes the questions-language line first. I checked `installer/sdd-kit.mjs:354–360`: without the guard, an interactive update with no language asks for it. So `asked` being empty now proves that the guard runs before any question.
- **T7 (fixed).** `tests/e2e-check.test.mjs:216` and `:238` assert `DOCTOR_END`, the doctor summary line. A doctor run that crashes early now fails both tests.
- **T8 (fixed, see T9).** A real-CLI test now proves that the rerun creates the change on `clarify`.

## Notes for the main agent

- The review input lists a marked test for every scenario of the change. No planned scenario is left without a test.
- I ran `tests/e2e-protocol`, `installer`, `e2e-check`, `hooks`, `e2e-stage`, `e2e-hooks` and `e2e-prune`. Result: 222 tests, 222 pass, 0 skipped.

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
