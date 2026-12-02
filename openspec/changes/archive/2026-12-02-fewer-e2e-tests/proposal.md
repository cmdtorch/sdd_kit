# Proposal

## Why

Every case labelled `e2e` (and every listed scenario on `clarify` / `lean`) gets a Playwright test that stays in the project for good. In a project that already has backend and frontend tests this duplicates them: the E2E folder grows with every change, a full run takes long, and tests break on interface edits [desc].

E2E should check only what the tests below the interface cannot: that the frontend and the real backend work together on the user's main path [desc].

## What Changes

- **Fewer E2E cases at planning.** A case gets the `e2e` label (and a scenario is listed for E2E on `clarify` / `lean`) only when it checks the frontend together with the real backend: the main path of the feature, access rights on a screen, data updated across screens. Field validation, boundary values, calculation variants, sorting and filters go to backend tests or frontend integration tests, not to E2E [desc]. The rule lands in `test-cases.md`, `questions.md` and `e2e.md` §6 [desc].
- **A guide of 1–3 E2E cases per capability.** When there are more, the AI shows the list to the developer and says why each one is needed [desc].
- **The AI QA reviewer checks the rule.** `test-cases-reviewer` reports an `e2e` label on a case that does not need the interface with the real backend as a `major` finding, so the review loop removes it and the case stays `automated` [desc][Q3].
- **Pruning after the archive.** Right after a successful `openspec archive`, a kit hook tells the AI to prune the change's E2E tests; the archive gate and `check-e2e` stay as they are, and no new run is needed [Q1]. The archived `e2e-runs.json` stays the evidence [desc].
  - The AI splits the change's E2E tests into **keep** (main path, usually 1–3 per capability) and **delete** (the rest), and for each test to delete names the test below the interface that covers the same case, or "not covered" [desc].
  - A test below the interface covers a case only when it lies outside the `Tests:` folder and carries the same `@case` / `@scenario` reference; a kit script finds them [Q2].
  - A test whose case is not covered is deleted only with the developer's explicit consent [desc].
  - The snapshot steps of the visual check (`e2e.md` §9) are always deleted [desc].
  - Deleted tests are not copied into the archive; git history keeps them [desc].
  - Kept tests get a mark (e.g. the tag `@regression`) that tells them from the tests of open changes [desc].
  - The lists of kept and deleted tests are recorded in the archived change [desc].
- **A one-off command for accumulated tests.** `/sdd:e2e-prune [<change>]` runs the same step on archived changes whose tests are still in the E2E folder (all of them without a name). It first shows the list of tests to delete and deletes only after the developer agrees [Q4].
- **Existing rules adjusted.** "Never skip, delete or weaken a test" (`e2e.md` §8) keeps holding until the archive, with an exception for the pruning step; the rule that every `e2e` case has a test in the `Tests:` folder holds only before the archive and never fails on archived changes [desc].
- **Versions.** The planning rules (the `e2e` label, the 1–3 guide, the reviewer check) apply only to changes stamped with the new kit version; pruning after the archive applies to every archived kit change with E2E tests [Q5].

## Capabilities

### New Capabilities
- `e2e/pruning`: pruning a change's E2E tests after its archive and over accumulated tests: the keep / delete split, coverage below the interface, consent, the `@regression` mark, the record, the one-off command [desc][Q1][Q2][Q4][Q5].

### Modified Capabilities
- `test-cases/document`: the `e2e` label only for cases that check the frontend with the real backend, and the 1–3 per capability guide [desc][Q5].
- `test-cases/review`: the AI QA reviewer reports an unneeded `e2e` label as a `major` finding [desc][Q3].
- `e2e/tests`: which scenarios are listed for E2E on `clarify` / `lean`, the same guide, and the exception to "never delete a test" for pruning [desc].
- `e2e/stage`: the coverage check of `check-e2e` applies only to changes not yet archived [desc].

## Impact

- Protocols: `kit/openspec/protocols/e2e.md` (§6, §8, a new pruning section), `test-cases.md`, `questions.md`, `review-test-cases.md`, `testing.md` where it repeats the rules [desc].
- Agent: `kit/claude/agents/test-cases-reviewer.md` [desc][Q3].
- Tooling: a new hook after `openspec archive`, a script that lists a change's E2E tests with their coverage below the interface, the settings merge that registers the hook [Q1][Q2].
- Command: `kit/claude/commands/sdd/e2e-prune.md` [Q4].
- Docs: `docs/how-it-works.md`, the documentation site pages that describe E2E, the kit version and its changelog [desc].
- Not changed: `e2e-run.mjs`, `retries: 0`, the test-data rules, accepted cases [desc]; the QA stage, `clarify-ai-qa` / `clarify-qa`, an optional `design.md`, and pruning of tests below the interface stay out of this change [Q6].
- No UI mockups; UI mode is off [Q7].

## Assumptions & Open Questions

- [assumption] The pruning step, after the archive and in `/sdd:e2e-prune`, always shows the whole keep / delete list and deletes nothing before the developer agrees; a "not covered" test needs its own explicit consent within that answer (the answer to Q4 extended to the archive step for one behaviour).
- [assumption] The mark of a kept test is the Playwright tag `@regression` (in the test title or the `tag` option), so `--grep @regression` selects them.
- [assumption] The lists of kept and deleted tests go into a new section of the archived change's `e2e.md`, the stage record; `apply-report.md` stays the report for QA.
- [assumption] A test the developer does not allow to delete is kept and gets the `@regression` mark like the main-path tests.
- [assumption] The pruning leaves the skipped test of an accepted case as it is (neither deleted nor tagged), since the rules about accepted cases do not change.
- [assumption] A test of the archived change whose file also holds a test of an open change is left for later (neither group, file unchanged), so the pruning never touches what an open change needs.
- [assumption] A declined pruning is recorded as postponed, so `/sdd:e2e-prune` offers it again; the record is a `## Pruning` section with status `done` or `postponed`, checked by `check-e2e` on the archived change.
- [assumption] Access-rights and cross-screen tests are kept only when they are the main path; otherwise they go under delete with their coverage, like any other test.
- [assumption] The new planning rules switch on with kit version 0.9.0, the next release.
- [assumption] With more than three E2E items in one capability, the list with the reasons is shown at the end of the test-cases stage (test-case schemas) or together with the scenario list before the E2E tests are written (`clarify`, `lean`).
- [assumption] A kept test that references only a case or scenario of the archived change keeps its `@case` / `@scenario` reference; the traceability check already accepts references to archived cases.
