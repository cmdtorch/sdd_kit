# Roadmap

## Done

- [x] **Test cases before code.** Test cases are written in plain-text Gherkin before any code. *Removed in
  0.12.0 with the test-case schemas (see "QA stage and E2E rework" below).*
- [x] **TDD.** Apply writes the failing test first, then the code.
- [x] **E2E stage.** End-to-end tests run after the unit and integration tests.
- [x] **QA-reviewed Gherkin.** The generated test cases are reviewed by a QA engineer. *Removed in 0.12.0.*
- [x] **Full pipeline.** Developer questions → answers checked, follow-up questions until none are left →
  specs → test cases → QA questions and review rounds → TDD tests → code checked by the tests → E2E tests.
- [x] **Iterative test-cases stage.** Like clarifications: the AI asks QA questions or shares documents,
  QA reviews and answers, and the AI reworks the test cases until no questions or remarks are left. *Removed in
  0.12.0.*
- [x] **Loop guard.** The AI QA review loop stops after three rounds. *Removed in 0.12.0; the run limit of the
  spec reviewer stays (`review-run-limit`).*
- [x] **UI screenshots.** UI mockups and screenshots are clarify sources for frontend work.
- [x] **Autonomous apply.** After the planning rounds apply runs to the end without the developer, stopping
  only for decisions that belong to them.
- [x] **Meta-repositories.** One root with the kit and application clones in sub-folders, each with its own git.
- [x] **Planning without stops.** Planning goes on to the next artifact by itself and stops only where a human is
  needed: two question rounds without `Looks correct`, recommended answers, depth levels, a digest after the
  specs. Replaces "`/openspec-continue-change` from the menu".
- [x] **QA stage and E2E rework.** Remove the test-case schemas and rework the E2E stage. 0.6.1: two Playwright
  workers, a running application reused, only failing tests rerun while they are fixed, one fix subagent per E2E
  run. 0.12.0: the schemas `clarify-ai-qa` and `clarify-qa`, their protocols, the AI QA reviewer and the test-case
  check are removed; the E2E stage works only from the scenarios listed in `e2e.md`; `update` stops while an open
  change uses a removed schema.

## Planned

- [ ] **Quality metrics.** Measure how well the kit works.
- [ ] **Apply through subagents.** The main chat splits `tasks.md` into small batches by dependency and hands
  each batch to a fresh subagent, one after another, so neither the main chat nor a subagent overflows
  its context.
- [ ] **Parallel subagents.** Tests and code are written by separate subagents in parallel to speed up apply.
- [ ] **Tests for the kit itself.** Decide how to test sdd-kit end to end.
- [ ] **Stage indicator.** A Claude Code plugin that shows the current stage.
- [ ] **A lighter apply.** Make the implementation stage faster and simpler. *Partly done in 0.6.1: the main
  agent runs the end tests itself, and one fix subagent takes every finding of a test review. In 0.11.0 apply runs
  only the change's own tests; the full suite runs only on the developer's request.*
- [ ] **Early environment check.** Find environment problems before the implementation starts.

## Raw ideas

Not planned; may never be done.

- **Auto mode.** The AI settles minor questions itself and asks a human only the important ones. *Partly done:
  the depth levels decide what the agent settles itself.*
- **Less chat dependence.** The workflow runs without a human watching the chat.
