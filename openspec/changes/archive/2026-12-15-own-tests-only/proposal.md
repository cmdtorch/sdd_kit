# Proposal

## Why

At the end of apply the kit requires a full-suite run that "covers every test of the project". In a real
meta-repository change this took about 7.5 of about 11 hours (a frontend integration suite of 1908 tests ≈ 5 h, the
backend ≈ 20–50 min), while the change's own tests took 11 minutes. The E2E stage also runs every test of the E2E
folder, the tests of other changes included. Apply must run only what the change touched.

## What Changes

- **Only the change's own tests, on every change.** During and at the end of apply only the change's own test
  files run: the test files the change created or changed, plus the existing test files of the code it changed,
  each with the one-file command of `openspec/test-commands.md`. Never a folder run, never the full suite. This holds
  for unit, integration and E2E tests and for every change, stamped or not: the "Earlier changes" exception
  (stamps below 0.7.0 or none) is removed.
- **Order.** Task groups run their own test files during TDD, as now. After the last task group the main agent
  makes one run of all the change's own test files plus the quality checks; failures go to a fix subagent, and only
  the failing files run again. Then the E2E stage runs once, only the change's E2E test files through `e2e-run.mjs`
  (`-- <files>`), never the whole E2E folder; while tests are fixed only the failing ones run again, then one run
  of the change's E2E files proves the stage. No repeated wide runs, no E2E run after each task.
- **BREAKING (workflow): the full suite is optional.** It runs only when the developer explicitly asks for it; before
  starting it the agent says how long it takes (the duration in `openspec/test-commands.md`, or that none is
  written). Its absence never blocks apply or the archive. `Full suite` stays an optional line of
  `openspec/test-commands.md`.
- **The hook stays.** `test-run-guard` still blocks the `Full suite` command inside a `task-implementer` subagent and
  a long full suite started in the foreground by the main agent; only its message changes (the full suite is
  optional, on the developer's request).
- **Meta-repository.** At the end, each repository a task group names runs the change's own test files of that
  repository with its own commands; the `## Repository: <name>` sections of `apply-report.md` record those
  commands and their result (the check itself is unchanged; its hint text changes).
- **Progress line and report.** The main agent's end run is reported as `own tests — — <model> — <result>`; a
  `full suite` line appears only when the developer asked for one.
- Every place that says otherwise is updated: `testing.md` §1, §5–§7, `apply.md`, `subagents.md` §8–§9,
  `metarepo.md` §5, `e2e.md` §7–§8, the apply instructions and task templates of the four schemas,
  `task-implementer.md`, the hints of `artifact-feedback` and `session-start`, the docs and the site.
- Kit version 0.11.0 with release notes that say what developers do differently.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `workflow/test-runs`: own test files on every change; one run of the change's own tests at the end instead of the
  full suite; the full suite only on the developer's request, with its duration said first; the earlier-rules
  exception removed; the guard's message.
- `workflow/subagent-apply`: the final group runs the change's own tests, not the full suite; own-test fixes
  instead of full-suite fixes; the progress line `own tests`.
- `workflow/autonomous-apply`: apply runs to the end without the full suite.
- `workflow/task-groups`: the final group holds the run of the change's own tests, not the full suite.
- `workflow/manual-checks`: the "Subagent runs" line of the main agent's run is `own tests`.
- `metarepo/apply`: per repository the change's own test files, not the full suite.
- `e2e/tests`: the E2E stage runs only the change's E2E test files, never the whole E2E folder.

## Impact

- Protocols: `kit/openspec/protocols/{testing,apply,subagents,metarepo,e2e}.md`.
- Schemas: `kit/openspec/schemas/{clarify,clarify-ai-qa,clarify-qa,lean}/schema.yaml` (apply instructions, tasks
  instruction).
- Agent: `kit/claude/agents/task-implementer.md`.
- Tooling: `hooks/test-run-guard.mjs` (message), `hooks/artifact-feedback.mjs` and `hooks/session-start.mjs`
  (hints), `checks/check-apply-report.mjs` and `lib/apply-report.mjs` (hint and comment text). No archive gate
  checks a full-suite result, so no gate changes.
- Tests: the protocol wording tests and the hook tests under `tests/`.
- Docs: `docs/how-it-works.md`, `docs/guide/workflow.md`, `docs/decisions.md`, `README.md`, the site pages that
  describe the end of apply; `package.json` / `kit.json` version and `CHANGELOG`/release notes.
- In-flight changes in projects switch to the new rule at the next kit update: no stamp gate.

## Clarifications

- Mockups: none. The change edits kit protocols and tooling and has no user interface; settled from the request,
  not asked.
- The request (the owner, 2026-12-15) fixes the rules: only the change's own tests; one end run, then E2E once with
  only the change's E2E scenarios via `e2e-run.mjs`; failing files only on rerun; the full suite only on explicit
  request with its duration said first; no "Earlier changes" exception; keep the guard but do not require the full
  suite; bump the version, release notes, pull request.
