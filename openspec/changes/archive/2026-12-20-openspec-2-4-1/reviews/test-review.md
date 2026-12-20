# Test review — openspec-2-4-1

Verdict: READY

Second round. The first round found T1 (major) and T2 (minor). Both are fixed. T3 (minor) stays open as an optional improvement.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T3 | minor | tests/delta-specs.test.mjs:77–154 | checks/delta-specs scenarios | Not changed since round 1. The requirement says "as `openspec validate` 2.4.1 reads them". The marked tests run only `check-specs`. No test compares its result with the real `openspec validate` 2.4.1 on the same delta. The proposal states that the validator rules did not change, so the risk is small. | If OpenSpec 2.4.1 had changed how it reads `**Given:**` or a bare keyword, these tests would still pass. | Optional: add one parity test behind `cliSkipReason()`. It runs `openspec validate` on two or three of these deltas and asserts that both tools agree. |

## Round 1 findings: status

- **T1 (major), fixed.** `tests/openspec-cli-update.test.mjs:98` now builds the GIVEN of the scenario. It installs, rewrites `kit.json` to kit 0.8.0 pinned to OpenSpec 2.2.0, and records that hash in the manifest. It adds `add-export` and runs `update --yes`. It asserts status 0, that neither `add-export` nor `/openspec-continue-change` is in the output, and that the pin is `PINNED_VERSION` after the update. The last assertion proves that the update replaced the old `kit.json`. So the negative assertions run on a real 2.2.0 → 2.4.1 update.
  - Mutation check: I changed the guard in `activeChangesBeforeOpenspec2` (`installer/sdd-kit.mjs:287`) to fire for every pin except `2.4.1`. The test failed. I restored the file, and `git diff` shows no change.
- **T2 (minor), fixed.** The install-only test no longer carries the marker. `tests/openspec-cli-install.test.mjs:186` is now the one marked test. It runs both WHEN steps of the scenario: `sdd-kit install --yes`, then the kit wrapper with `init --scope global --tools claude`. Both steps use the same `CLAUDE_CONFIG_DIR`. After each step, it compares the full snapshot of `skills/` with the snapshot from before. In round 1, I checked that a reverted wrapper makes this test fail.

## Notes

- Run with OpenSpec 2.4.1 first on PATH: `tests/openspec-cli-update.test.mjs` and `tests/openspec-cli-install.test.mjs` gave 15 tests, 15 pass, 0 fail, 0 skipped.
- Round 1 judged the other marked tests: lint-kit in `tests/checks.test.mjs`, the pin tests, gitignore-skills, skill-drift and doctor. They did not change since then. My round 1 judgement stands.

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
