# Tasks

## 1. E2E without test cases

Depends on: none
Area: kit/openspec/tooling/lib/e2e-items.mjs, kit/openspec/tooling/lib/e2e-prune.mjs, kit/openspec/tooling/lib/markers.mjs, kit/openspec/tooling/checks/check-e2e.mjs, kit/openspec/tooling/checks/check-traceability.mjs, tests/e2e-check.test.mjs, tests/e2e-stage.test.mjs, tests/e2e-prune.test.mjs, tests/e2e-pruning-record.test.mjs, tests/e2e-hooks.test.mjs, tests/lib.test.mjs
Shared: none

- [x] 1.1 Update the tests of the scenarios of the deltas `e2e/stage`, `e2e/tests`, `e2e/pruning` and `metarepo/e2e` in the area's test files: drop the test-case cases, add tests for "Case references are no longer read" and the new scenarios of `e2e/stage`, and verify the new ones fail
- [x] 1.2 Remove the test-case items, the `@case` reading and the test-case branches from the area's libraries and checks, so E2E items come only from the scenarios listed in `e2e.md`; verify every test file of the area passes

## 2. Hooks and gates

Depends on: 1
Area: kit/openspec/tooling/hooks/, kit/claude-settings.fragment.json, tests/hooks.test.mjs, tests/qa-hooks.test.mjs, tests/review-run-limit.test.mjs, tests/answers-lock.test.mjs, tests/planning-continue.test.mjs, tests/ui-hooks.test.mjs, tests/hub-upload.test.mjs
Shared: settings

- [x] 2.1 Update the tests of the scenarios of the deltas `workflow/schema-starter`, `workflow/planning-flow`, `questions/rounds`, `hub/upload` and `hub/answers` that hooks implement; move the spec-reviewer run-limit tests of `tests/qa-hooks.test.mjs` to `tests/review-run-limit.test.mjs` and the starter tests to `tests/hooks.test.mjs`, delete the test-case run-limit tests and `tests/qa-hooks.test.mjs`; verify the changed tests fail where behaviour changes
- [x] 2.2 Rename `test-cases-run-limit.mjs` to `review-run-limit.mjs` keeping only the spec-reviewer limit, name it in `kit/claude-settings.fragment.json` and drop the `check-test-cases.mjs` permission; remove the test-case branches from `answers-gate.mjs`, `archive-gate.mjs`, `planning-continue.mjs`, `session-start.mjs`, `schema-starter.mjs` and the other hooks; verify every test file of the area passes

## 3. Checks and libraries

Depends on: 2
Area: kit/openspec/tooling/checks/check-answers.mjs, kit/openspec/tooling/checks/check-grounding.mjs, kit/openspec/tooling/checks/check-ui.mjs, kit/openspec/tooling/lib/project.mjs, kit/openspec/tooling/lib/plan.mjs, kit/openspec/tooling/bin/doctor.mjs, tests/checks.test.mjs, tests/ui-sources.test.mjs, tests/doctor.test.mjs, tests/metarepo.test.mjs, tests/helpers/metarepo.mjs
Shared: none

- [x] 3.1 Update the tests of the scenarios of the deltas `questions/depth`, `questions/recommendations`, `ui-sources/coverage`, `ui-sources/screenshots`, `metarepo/test-discovery` and `workflow/task-groups` in the area's test files, and verify the changed ones fail where behaviour changes
- [x] 3.2 Remove the test-case schemas and test-case branches from the area's checks, libraries and `doctor.mjs`; verify every test file of the area passes

## 4. Protocols and schemas

Depends on: 3
Area: kit/openspec/protocols/, kit/openspec/schemas/clarify/, kit/openspec/schemas/lean/, kit/config-fragment.yaml, tests/schemas.test.mjs, tests/apply-protocol.test.mjs, tests/planning-protocol.test.mjs, tests/subagents.test.mjs, tests/subagents-protocol.test.mjs, tests/autonomous-apply.test.mjs, tests/test-commands.test.mjs, tests/test-commands-protocol.test.mjs, tests/e2e-protocol.test.mjs, tests/e2e-pruning-protocol.test.mjs, tests/hub-protocol.test.mjs, tests/test-runs-protocol.test.mjs
Shared: none

- [x] 4.1 Update the protocol and schema tests for the scenarios of the deltas `workflow/autonomous-apply`, `workflow/subagent-apply`, `workflow/subagent-delegation`, `workflow/manual-checks`, `workflow/environment-check` and `workflow/test-commands`, and verify the changed ones fail
- [x] 4.2 Rewrite `apply.md`, `e2e.md`, `hub.md`, `metarepo.md`, `planning.md`, `questions.md`, `subagents.md`, `testing.md`, `ui-inventory.md`, the `clarify` and `lean` schemas and their templates, and `kit/config-fragment.yaml` for `clarify` and `lean` only, keeping every rule that is not about test cases; verify every test file of the area passes

## 5. The update guard

Depends on: none
Area: installer/, tests/installer.test.mjs
Shared: none

- [x] 5.1 Write failing tests in `tests/installer.test.mjs` for every scenario of "Update stops on open changes of a removed schema" of the delta `kit/openspec-cli`, and verify they fail
- [x] 5.2 Implement the guard in `installer/` as design.md *The update guard* says; verify `tests/installer.test.mjs` passes

## 6. Deletions and documentation

Depends on: 1, 2, 3, 4, 5
Area: kit/openspec/schemas/clarify-ai-qa/, kit/openspec/schemas/clarify-qa/, kit/openspec/protocols/test-cases.md, kit/openspec/protocols/review-test-cases.md, kit/claude/agents/test-cases-reviewer.md, kit/openspec/tooling/checks/check-test-cases.mjs, kit/openspec/tooling/lib/test-cases.mjs, tests/test-cases.test.mjs, fixtures/projects/qa-good/, fixtures/projects/ai-qa-good/, docs/, site/src/, README.md, CHANGELOG.md
Shared: none

- [x] 6.1 Delete the files of design.md *Files deleted*, then search `kit/`, `installer/`, `tests/` and `fixtures/` for `clarify-qa`, `clarify-ai-qa`, `test-cases`, `@case` and `test-cases-reviewer` and remove what is left; verify the search finds nothing outside history files and that `tests/schemas.test.mjs`, `tests/installer.test.mjs` and `tests/skill-drift.test.mjs` pass
- [x] 6.2 Update `docs/how-it-works.md` (no entry of a deleted file, every kit file still named), `docs/guide/`, `docs/roadmap.md`, the site pages, and add a dated section to `docs/decisions.md` and `## 0.12.0` marked **Breaking** with an upgrade note to `CHANGELOG.md`; verify the kit test that checks `docs/how-it-works.md` and `tests/release.test.mjs` pass

## 7. Integration

Depends on: 1, 2, 3, 4, 5, 6

- [x] 7.1 Run the `test-reviewer` subagent on the change and fix its blocker and major findings (`openspec/protocols/review-tests.md`)
- [x] 7.2 Run the change's own test files (every test file the change created or changed) with the one-file command of `openspec/test-commands.md`, and fix what fails
- [x] 7.3 Write `apply-report.md` (`openspec/protocols/apply.md` section 7) and run `node openspec/tooling/checks/check-traceability.mjs --change remove-qa-schemas --markers`, and fix what it reports

## Workflow follow-up

- Archive the change; then delete the main spec folders of the four retired capabilities if the archive leaves them with only a Purpose, and rewrite the Purpose of `e2e/tests` and `ui-sources/coverage` without test cases.
- Refresh the installed copy with `node installer/sdd-kit.mjs update --yes`, commit, and open a pull request.
