# Test review — test-bench

Verdict: READY

All 44 scenarios have a marked test that exercises them. The four files ran here: 66 tests passed, 0 skipped
(`tests/bench-answers.test.mjs`, `tests/bench-run.test.mjs`, `tests/bench-grade.test.mjs`,
`tests/bench-results.test.mjs`). Assertions are exact: whole message lists, whole `grade.json` and `summary.json`
objects, exact error texts, the stub's recorded argv and cwd. Error scenarios assert the exit code, the message
and that the stub was never called. The stub agent is a test double for the external `claude` CLI only; the bench
under test is not mocked.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T1 | minor | tests/bench-run.test.mjs:232 | A tag | The test uses `--kit HEAD`, not a tag (the verification plan records this, because CI clones have no tags). So tag peeling is never exercised. The repository's release tags are annotated (`git cat-file -t v0.13.1` is `tag`). | If `resolveKit` dropped `^{commit}` and ran `git rev-parse --short <ref>` on the ref itself, an annotated tag would give the tag object's id, not the commit's. The label would then be wrong, but this test still passes because `HEAD` is already a commit. | Add a unit test of `resolveKit` (exported from `bench/lib/project.mjs`) on a temporary git repository with a kit `kit.json` and an annotated tag. Assert that `label` is `<version>-<short commit id>` and that `version` is read from the tagged commit. |
| T2 | minor | tests/bench-answers.test.mjs:127 | Malformed entry | The THEN says the bench "exits with code 1 before the feature runs". The test asserts only that `readAnswers` throws the right message. Through `readFeature` (line 136) and the integration test of a missing `Schema:` line, the same up-front read path is covered, but no test runs the bench with a bad `answers.md`. | If `bench.mjs` caught errors from `answers.md` per feature (for example, logged them and went on), the bench would not exit with 1. Every test would still pass. | Add a `bench-run` case like the one at line 164, with a malformed `answers.md` in `2-due-dates`. Assert status 1, the file and the heading in stderr, `calls` empty, and no `out` folder. |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
