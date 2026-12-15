# Tasks

Own test files of this repository run with the one-file command of `openspec/test-commands.md`:
`node --import ./tests/helpers/isolate-tmp.mjs --test tests/<name>.test.mjs`.

## 1. Testing and apply protocols

Depends on: none
Area: kit/openspec/protocols/testing.md, kit/openspec/protocols/apply.md, tests/test-runs-protocol.test.mjs, tests/apply-protocol.test.mjs, tests/test-commands-protocol.test.mjs, docs/how-it-works.md
Shared: none

- [x] 1.1 Write failing tests in `tests/test-runs-protocol.test.mjs` for the wording of `testing.md` for "Group runs its two test files", "Fix after a failing own test", "Change stamped by an older kit", "Review fix", "End run of the change's own test files", "Only the failing files run again", "Tests of two groups after a collision", "Developer asks for the full suite", "Full suite on request without a duration", "Apply ends without the full suite", "Full suite of 12 minutes" (workflow/test-runs) and "Testing protocol agrees" (workflow/subagent-apply); drop the markers and assertions of the removed scenarios "Neighbouring test broken by a group", "Fix subagent reruns only the failing tests", "No test is left out" and "Protocol limits the new rule to new changes"; verify they fail
- [x] 1.2 Rewrite `kit/openspec/protocols/testing.md` §1 (the full-suite row: only at the developer's request), §5 (own test files on every change, no "Earlier changes" exception, "Wider runs at the end" replaced by the end run of the change's own test files), §6 (the end run of own test files plus quality checks, fixes rerun only failing files, the full suite only on request with its duration said first, its absence never blocks apply or the archive) and §7 if it names full-suite fixes; verify the tests of 1.1 pass
- [x] 1.3 Write failing tests in `tests/apply-protocol.test.mjs` for "Planning complete, nothing blocks" (workflow/autonomous-apply), "E2E only after the end run" (apply.md part) and "Report records the subagent runs" (workflow/manual-checks: the `own tests` line of the §7 example), then rewrite `kit/openspec/protocols/apply.md` (the intro "Run to the end", §1 step 3 "Test review and the change's own tests", §1 note on who runs what, §7 example and the `Subagent runs` line format); verify the tests pass
- [x] 1.4 Update `tests/test-commands-protocol.test.mjs` where it asserts the replaced wording, and the testing and apply parts of `docs/how-it-works.md`; verify `node --import ./tests/helpers/isolate-tmp.mjs --test tests/test-runs-protocol.test.mjs tests/apply-protocol.test.mjs tests/test-commands-protocol.test.mjs` passes

## 2. Subagent, meta-repository and implementer texts

Depends on: 1
Area: kit/openspec/protocols/subagents.md, kit/openspec/protocols/metarepo.md, kit/claude/agents/task-implementer.md, tests/subagents-protocol.test.mjs, tests/subagents.test.mjs, tests/metarepo.test.mjs, tests/helpers/metarepo.mjs, docs/how-it-works.md
Shared: none

- [x] 2.1 Write failing tests in `tests/subagents-protocol.test.mjs` / `tests/subagents.test.mjs` for "Final group", "End-of-apply suite passes", "End-of-apply suite fails", "End run finished", "Full-suite subagent finished", "Full-suite subagent ignores the setting", "Subagent definition states the limits" and "Change stamped by an older kit" / "Change without a stamp" (workflow/subagent-apply) where their wording changes; verify they fail
- [x] 2.2 Rewrite `kit/openspec/protocols/subagents.md` (intro "full-suite subagents", §5 "On a change stamped 0.7.0 or later", §8 step 2: the change's own test files plus quality checks, fixes rerun only failing files, the full suite only on request; §8 step 3 E2E with the change's files; §9 subagent kinds and the progress line `own tests`) and `kit/claude/agents/task-implementer.md` (no "main agent runs the full suite at the end", no stamp exception); verify the tests of 2.1 pass
- [x] 2.3 Write failing tests in `tests/metarepo.test.mjs` for the protocol wording behind "Report with a section per repository" (metarepo/apply: `metarepo.md` §5 runs the change's own test files per repository, not the full suite), then rewrite `kit/openspec/protocols/metarepo.md` §5; keep the marker comments of every metarepo/apply scenario; verify the tests pass
- [x] 2.4 Update the subagent and meta-repository parts of `docs/how-it-works.md`; verify the own test files of this group pass with the one-file command

## 3. E2E protocol

Depends on: 2
Area: kit/openspec/protocols/e2e.md, tests/e2e-protocol.test.mjs, tests/e2e-stage.test.mjs, docs/how-it-works.md
Shared: none

- [x] 3.1 Write failing tests in `tests/e2e-protocol.test.mjs` for "Protocol limits reruns to the failing tests", "Another change's E2E test is not run" and "Protocol forbids a run of the whole folder" (e2e/tests) and the E2E part of "E2E only after the end run" (workflow/test-runs); verify they fail
- [x] 3.2 Rewrite `kit/openspec/protocols/e2e.md` §7 (every run passes the change's E2E test files after `--`: the files of the `Tests:` folder that hold a test referencing the change's cases or scenarios; never the whole folder; start only after the run of the change's own tests and every subagent's tests) and §8 (one run of the change's E2E files after the fixes instead of "one full run"), and the E2E part of `docs/how-it-works.md`; verify the tests of 3.1 pass

## 4. Schemas, hooks and checks

Depends on: 3
Area: kit/openspec/schemas/, kit/openspec/tooling/hooks/test-run-guard.mjs, kit/openspec/tooling/hooks/artifact-feedback.mjs, kit/openspec/tooling/hooks/session-start.mjs, kit/openspec/tooling/checks/check-apply-report.mjs, kit/openspec/tooling/lib/apply-report.mjs, tests/schemas.test.mjs, tests/test-run-guard.test.mjs, tests/hooks.test.mjs, tests/metarepo.test.mjs, fixtures/projects/, docs/how-it-works.md
Shared: none

- [x] 4.1 Write failing tests for "Final group names no full suite" (workflow/task-groups) and "No task for the developer in the task list" where needed in `tests/schemas.test.mjs`, and for the guard message of "Subagent runs the full suite" and "Fix subagent at the end of apply" in `tests/test-run-guard.test.mjs` (the message says the full suite runs only at the developer's request); verify they fail
- [x] 4.2 Rewrite the apply instructions and the tasks instruction (final group) of the four schemas `kit/openspec/schemas/{clarify,clarify-ai-qa,clarify-qa,lean}/schema.yaml`, and the message of `hooks/test-run-guard.mjs` (still blocks in a subagent and a long foreground run; the full suite is optional); verify the tests of 4.1 pass
- [x] 4.3 Update the hints of `hooks/artifact-feedback.mjs` (all tasks checked: run the change's own test files, not the full suite) and `hooks/session-start.mjs` ("all tasks done — run the change's own tests, then archive"), the hint of `checks/check-apply-report.mjs` and the comment of `lib/apply-report.mjs` (the change's own test files per repository), with their tests in `tests/hooks.test.mjs` and `tests/metarepo.test.mjs` (existing metarepo/apply markers stay); update the final groups of the fixture `tasks.md` files that name the full suite; verify those test files pass
- [x] 4.4 Write a test in `tests/hooks.test.mjs` (or the archive gate's test file) for "Archive needs no full-suite result": a fixture change with every task done, its test review and `apply-report.md`, and no full-suite run, is not blocked by the archive gate; plus the protocol scenario markers "Apply ends without the full suite" where it is asserted; update `docs/how-it-works.md` for the hooks and schemas; verify the tests pass

## 5. Docs, site and release

Depends on: 4
Area: README.md, docs/guide/workflow.md, docs/decisions.md, docs/roadmap.md, site/src/, CHANGELOG.md, package.json, kit/openspec/tooling/kit.json, tests/release.test.mjs, tests/installer.test.mjs
Shared: none

- [x] 5.1 Update every remaining place that describes the full suite at the end of apply: `README.md`, `docs/guide/workflow.md`, `site/src/content/docs/{index.mdx,start/first-change.md,reference/commands.md,practices/keeping-it-fast.md}`, `site/src/data/flows/promo-code.ts`; append a row to `docs/decisions.md` (own tests only, full suite on request, no stamp gate); verify `grep -rni "full suite" README.md docs/guide site/src` shows only the optional, on-request full suite
- [x] 5.2 Raise the version to 0.11.0 in `package.json` and `kit/openspec/tooling/kit.json`, write the `## 0.11.0` entry of `CHANGELOG.md` (what developers do differently: no full suite at the end, ask for it explicitly, E2E runs only the change's files, the guard stays), and update `tests/installer.test.mjs` / `tests/release.test.mjs` where they pin the version; verify those test files pass

## 6. Final checks

Depends on: 1, 2, 3, 4, 5
Area: none
Shared: none

- [x] 6.1 Run the `test-reviewer` subagent and fix its blocker and major findings (`openspec/protocols/review-tests.md`)
- [x] 6.2 Run the project's full test suite and quality checks (`npm test`, required by the installed 0.10.0 rules this change runs under) and `node openspec/tooling/bin/doctor.mjs`; fix what fails
- [x] 6.3 Write `apply-report.md` (`openspec/protocols/apply.md` section 7) and run `node openspec/tooling/checks/check-traceability.mjs --change own-tests-only --markers`

## Workflow follow-up

- Archive the change, refresh the installed copy with `node installer/sdd-kit.mjs update --yes`, commit and open the pull request.
