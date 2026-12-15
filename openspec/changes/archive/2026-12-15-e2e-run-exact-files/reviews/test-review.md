# Test review — e2e-run-exact-files

Verdict: READY

All 11 scenarios have marked tests, and they pass. The integration tests run `e2e-run.mjs` as a process with
the fake `npx`. They compare the full Playwright argument list after `--reporter=json` with `deepEqual`, so
three breaks would fail them: a missing file, an extra file such as `login.spec.ts`, or a plain name in place
of the exact pattern. The pattern scenarios read the argument the way Playwright 1.63 does (`parseLocationArg`,
then `forceRegExp`). They test it on absolute paths and include a control check showing that the plain name
`export.spec.ts` also matched the similar names. The protocol scenario checks the exact sentence in section 7
of `e2e.md`, and `tests/schemas.test.mjs:378` checks the same rule in the apply instruction of every schema.
No test is skipped or marked as an expected failure.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T1 | minor | tests/e2e-stage.test.mjs:779 | No E2E test of the change yet | The folder is checked only with `/e2e\//` anywhere in stderr. The `clarify-ai-qa` half does not check the folder at all. | Suppose the message dropped the phrase "in e2e/" but still printed some path under `e2e/`. The test would still pass. On `clarify-ai-qa`, an error with no folder name would pass too. | Assert the folder phrase itself, e.g. `/no test in e2e\/ references/` and `/E2E tests in e2e\/ with/`, in both halves. |
| T2 | minor | tests/e2e-stage.test.mjs:705, :715 | Options keep the selection; Files named after the separator are run as given | The second run in each test (`--project=chromium --retries 0`; `-g "signs in" login.spec.ts`) checks the arguments but not the exit code. | If that second run failed after Playwright was called, for example while recording the run, the test would still pass. | Add `assert.equal(<run>.code, 0, <run>.err)` for the second runs. |
| T3 | minor | tests/e2e-stage.test.mjs:678, :696 | Another change's E2E test is not run; Title filter stays within the change's files | `pwArgsOf(r).includes('login.spec.ts') === false` repeats what the `deepEqual` on the arguments already proves. It would also miss `login.spec.ts` sent as a pattern. | None while the `deepEqual` stays. On its own, this check would let `/(?:^|\/)e2e\/login\.spec\.ts$/` through. | Keep the `deepEqual`. Drop the extra check, or apply `playwrightFileFilter` to each file argument and assert that none matches `e2e/login.spec.ts`. |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
