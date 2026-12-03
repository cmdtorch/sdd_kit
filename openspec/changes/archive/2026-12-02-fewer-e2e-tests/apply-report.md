# Apply Report

## Manual checks

None.

## Not verified automatically

None.

## Weakened tests

None.

## Notes

- Task 1.1 as written (version 0.9.0 with the entry under `## Unreleased`) contradicts `tests/release.test.mjs`,
  which requires a `## <version> — <date>` heading and the `#v<version>` tag in `README.md` and
  `docs/guide/install.md`. Following the design's assumption (the change sets the version, as the 0.7.0 change
  did), `## Unreleased` became `## 0.9.0 — 2026-12-02` and both files name `#v0.9.0`. The tag still follows the
  archive.
- Apply round Q10 (answer B) added the delta spec `ui-sources/coverage`, design D7 and tasks 4.7–4.8: in UI mode a
  change stamped 0.9.0 or later needs at least one `e2e` case per scenario that a built element names.
- Minor test-review findings left open (T2–T5 in `reviews/test-review.md`): the doctor half of "Archived change
  after pruning" cannot fail on its own, and some AI-behaviour wording (relaying script errors, "each with its own
  list and consent", naming tests left for later) is not asserted.

## Subagent runs

- 1. Version, the pruning record and check-e2e on archived changes — 1.2–1.6 — opus — tests pass; stopped on 1.1
- 1. Version, the pruning record and check-e2e on archived changes — 1.1 — opus — release tests pass
- 2. The pruning script — 2.1–2.3 — opus — tests pass
- 3. The reminder after the archive — 3.1–3.4 — opus — tests pass
- 4. Protocols, the reviewer and the command — none — opus — stopped on a requirement gap (Q10)
- 4. Protocols, the reviewer and the command — 4.1–4.8 — opus — tests pass
- fix: test review T1, T6, T7 and the CHANGELOG line for D7 — — opus — touched tests pass
- full suite — — opus — 1156 tests pass, 0 fail
