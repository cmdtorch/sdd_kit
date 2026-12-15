# Tasks

Own test files of this repository run with the one-file command of `openspec/test-commands.md`:
`node --import ./tests/helpers/isolate-tmp.mjs --test tests/<name>.test.mjs`.

## 1. The script selects the change's files

Depends on: none
Area: kit/openspec/tooling/bin/e2e-run.mjs, kit/openspec/tooling/checks/check-e2e.mjs, kit/openspec/tooling/lib/, tests/e2e-stage.test.mjs, tests/e2e-hooks.test.mjs, tests/e2e-check.test.mjs, tests/e2e-prune.test.mjs, tests/metarepo.test.mjs, tests/helpers/, docs/how-it-works.md
Shared: none

- [x] 1.1 Write failing tests in `tests/e2e-stage.test.mjs` (fake npx, `e2e-run.mjs` as a process) for "Another change's E2E test is not run", "Case references select the files", "Title filter stays within the change's files", "Options keep the selection", "Files named after the separator are run as given", "The output names the selected files" and "No E2E test of the change yet" (e2e/tests); verify they fail
- [x] 1.2 Move the list of the change's E2E items out of `checks/check-e2e.mjs` into a shared exported function (cases labelled `e2e` on the test-case schemas, `## Scenarios` on `clarify`/`lean`, meta-repository `e2e` plan rows), plus a function that returns the files of the `Tests:` folder (relative to it) that reference those items; keep `check-e2e` behaviour unchanged; verify `tests/e2e-check.test.mjs` passes
- [x] 1.3 In `bin/e2e-run.mjs`: without a file or folder argument after `--` (options and their values such as `-g <title>`, `--workers <n>`, `--project <name>` do not count), pass the change's files before the developer's arguments; with one, pass the arguments as given; with no matching file, exit 1 with an error naming the folder and the `@case` / `@scenario` reference to write, before starting Playwright and without recording a run; update the usage text and header comment; verify the tests of 1.1 pass
- [x] 1.4 Update the existing tests that run `e2e-run.mjs` without files so their fixtures hold a test referencing the change (`tests/e2e-stage.test.mjs`, `tests/e2e-hooks.test.mjs`, `tests/e2e-prune.test.mjs`, `tests/metarepo.test.mjs`, helpers), and the `e2e-run.mjs` part of `docs/how-it-works.md`; verify those test files pass

## 2. Protocol, schemas and docs

Depends on: 1
Area: kit/openspec/protocols/e2e.md, kit/openspec/protocols/subagents.md, kit/claude/agents/task-implementer.md, kit/openspec/schemas/, tests/e2e-protocol.test.mjs, tests/schemas.test.mjs, tests/subagents-protocol.test.mjs, docs/, site/src/, CHANGELOG.md
Shared: none

- [x] 2.1 Write failing tests in `tests/e2e-protocol.test.mjs` and `tests/schemas.test.mjs` for "Protocol forbids a run of the whole folder" (e2e/tests): `e2e.md` §7 and the four schemas say `e2e-run.mjs --change <change>` runs only the change's E2E test files, which it selects itself, never the whole folder, and files after `--` only narrow a run while fixing; verify they fail
- [x] 2.2 Rewrite `kit/openspec/protocols/e2e.md` §7–§8 (and §10 if it names the file list), `subagents.md` §8 and `task-implementer.md` where they tell the agent to pass the change's files, and the four schemas' apply instructions; verify the tests of 2.1 and `tests/subagents-protocol.test.mjs` pass
- [x] 2.3 Update `docs/how-it-works.md`, `docs/guide/workflow.md`, site pages that show the E2E command, and add the item to the `## 0.11.0` entry of `CHANGELOG.md`; verify `tests/release.test.mjs` passes

## 3. Final checks

Depends on: 1, 2
Area: none
Shared: none

- [x] 3.1 Run the `test-reviewer` subagent and fix its blocker and major findings (`openspec/protocols/review-tests.md`)
- [x] 3.2 Run the change's own test files once, plus `node openspec/tooling/bin/doctor.mjs`; fix what fails
- [x] 3.3 Write `apply-report.md` (`openspec/protocols/apply.md` section 7) and run `node openspec/tooling/checks/check-traceability.mjs --change e2e-run-own-files --markers`

## Workflow follow-up

- Archive the change, refresh the installed copy, commit on the branch of PR #18 and push.
