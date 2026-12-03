# Tasks

All kit edits go into `kit/` (never the installed copy `openspec/` or `.claude/`); tests into `tests/`. Every
test carries its scenario marker. The scenarios of each task are those of the named requirements in the
change's delta specs; `verification-plan.md` lists them all.

## 1. Version, the pruning record and `check-e2e` on archived changes

Depends on: none
Area: package.json, kit/openspec/tooling/kit.json, site/src/content/docs/start/install.md, CHANGELOG.md, kit/openspec/tooling/lib/e2e-record.mjs, kit/openspec/tooling/checks/check-e2e.mjs, kit/openspec/tooling/hooks/artifact-feedback.mjs, tests/e2e-pruning-record.test.mjs, tests/e2e-check.test.mjs, docs/how-it-works.md
Shared: none

- [x] 1.1 Set the kit version to 0.9.0 in `package.json`, `kit/openspec/tooling/kit.json` and the install commands of the site's Install page, with a `CHANGELOG.md` entry under `## Unreleased` (design D6, assumption on 0.9.0); verify the release and site-sync tests pass
- [x] 1.2 Write failing tests in `tests/e2e-pruning-record.test.mjs` for `e2e/pruning` "The pruning is recorded in the archived change" (all four scenarios: `check-e2e --change archive/<name>` on an archived `e2e.md`, and the artifact feedback hook run as a process on a write of that file) and in `tests/e2e-check.test.mjs` for `e2e/stage` "Test results stay valid until the code they tested changes" ("Another change's test file deleted by pruning", "Pruned file the open change never ran") and `e2e/pruning` "Pruning keeps the results of open changes valid"; verify they fail
- [x] 1.3 Parse `## Pruning` in `lib/e2e-record.mjs` and check it in `check-e2e` format mode; let `check-e2e` take `--change archive/<name>` in format mode only, archive mode there being a usage error; run it from `artifact-feedback` when an archived `e2e.md` is written (design D3, D4); verify the record tests of 1.2 pass and the present `check-e2e` and artifact-feedback tests still pass
- [x] 1.4 Count every test file recorded by any change's run, active or archived, as a test's own file in `checkRuns` (design D5); verify the validity tests of 1.2 pass and the present validity scenarios ("Rerun of a test fixed in its own file completes the stage", "Shared E2E helper change needs every test again", "Application fix needs every test again") still pass
- [x] 1.5 Write tests for `e2e/stage` "E2E coverage is checked only before the archive" (`doctor` and the archive gate of an open change run as processes in a project holding a pruned archived change; the open change without an E2E test is still blocked); verify they pass, or fix what reports the archived change
- [x] 1.6 Describe the `## Pruning` record, `check-e2e` on archived changes and the validity rule in `docs/how-it-works.md`; verify the kit-file mention test passes

## 2. The pruning script

Depends on: 1
Area: kit/openspec/tooling/bin/e2e-prune.mjs, kit/openspec/tooling/lib/e2e-prune.mjs, tests/e2e-prune.test.mjs, docs/how-it-works.md
Shared: none

- [x] 2.1 Write failing tests in `tests/e2e-prune.test.mjs` for `e2e/pruning` "A change's E2E tests are the tests its runs recorded", "Tests that open changes need are left out", "Each test to delete names its coverage below the interface", the listing part of "Snapshot steps of the visual check are always deleted", and, running the script as a process, "Accumulated tests are pruned with a command" ("Unknown change name", "Open change named", "Change already pruned", "Named change without E2E runs", "Nothing to prune", and `--pending` for "Command without a name" and "Tests left for later become free"); verify they fail
- [x] 2.2 Write `lib/e2e-prune.mjs` and `bin/e2e-prune.mjs` (design D2: tests from the runs, kind, coverage below the interface from `lib/markers.mjs`, left for later by active changes' cases and scenarios, `--pending`, `--json`, the errors, `check-e2e` format mode on the record); verify the tests of 2.1 pass
- [x] 2.3 Describe the script in `docs/how-it-works.md`; verify the kit-file mention test passes

## 3. The reminder after the archive

Depends on: 1
Area: kit/openspec/tooling/hooks/e2e-prune-reminder.mjs, kit/openspec/tooling/hooks/archive-gate.mjs, kit/openspec/tooling/lib/project.mjs, kit/claude-settings.fragment.json, kit/openspec/tooling/bin/doctor.mjs, tests/e2e-prune-reminder.test.mjs, tests/hooks.test.mjs, docs/how-it-works.md
Shared: settings

- [x] 3.1 Write failing tests in `tests/e2e-prune-reminder.test.mjs`, running the hook as a process with a prepared `PostToolUse` input, for `e2e/pruning` "The archive reminds the AI to prune" ("Successful archive of a change with E2E tests", "Archive of a change without E2E", "Failed archive"), and a `doctor` test that reports the hook missing from the settings; verify they fail
- [x] 3.2 Move `archiveTargets` from `archive-gate.mjs` to `lib/project.mjs`; verify the present archive-gate tests pass unchanged
- [x] 3.3 Write `hooks/e2e-prune-reminder.mjs` (design D1), register it under `PostToolUse` with matcher `Bash` in `kit/claude-settings.fragment.json`, and add it to the hook list of `doctor`; verify the tests of 3.1 and the present settings-merge and doctor tests pass
- [x] 3.4 Describe the hook in `docs/how-it-works.md` (hook table and the E2E part); verify the kit-file mention test passes

## 4. Protocols, the reviewer and the command

Depends on: 2, 3
Area: kit/openspec/protocols/e2e.md, kit/openspec/protocols/test-cases.md, kit/openspec/protocols/review-test-cases.md, kit/openspec/protocols/questions.md, kit/openspec/protocols/testing.md, kit/openspec/protocols/ui-inventory.md, kit/openspec/schemas/clarify-ai-qa/schema.yaml, kit/openspec/schemas/clarify-qa/schema.yaml, kit/openspec/tooling/checks/check-test-cases.mjs, tests/ui-sources.test.mjs, kit/claude/agents/test-cases-reviewer.md, kit/claude/commands/sdd/e2e-prune.md, tests/e2e-pruning-protocol.test.mjs, site/src/content/docs/, docs/how-it-works.md, docs/decisions.md
Shared: none

- [x] 4.1 Write failing text tests in `tests/e2e-pruning-protocol.test.mjs` for `e2e/tests` "Only scenarios that join the frontend and the real backend are listed for E2E", "More than three E2E items in a capability are explained", "E2E tests are deleted only by pruning"; `test-cases/document` "The e2e label is kept for the frontend with the real backend", "More than three e2e cases in a capability are explained"; `test-cases/review` "The AI QA reviewer reports an unneeded e2e label"; and `e2e/pruning` "Tests are split into keep and delete", "Deletion only with the developer's consent", "Snapshot steps of the visual check are always deleted" (the deletion part), "Deleted tests leave the project", "Kept tests carry the regression tag", "Accepted cases are left as they are" and the command part of "Accumulated tests are pruned with a command" ("Command with a name"); verify they fail
- [x] 4.2 Write `e2e.md` §6 (selection rule and the 1–3 guide, stamped 0.9.0 or later), §8 (the exception) and the new §13 *Pruning after the archive*, and the pointer in `testing.md` §7 (design D6); verify the `e2e/tests` and `e2e/pruning` text tests of 4.1 pass
- [x] 4.3 Write the `e2e` label rule and the 1–3 list in `test-cases.md` §2, the `major` finding in `review-test-cases.md` and `kit/claude/agents/test-cases-reviewer.md`, and the rule in the E2E question of `questions.md` §3 (design D6); verify the `test-cases/*` text tests of 4.1 pass
- [x] 4.4 Write `kit/claude/commands/sdd/e2e-prune.md` (`/sdd:e2e-prune [<change>]`, design D6) and add it to the site's Commands page; verify the command text test of 4.1 and the site-sync command test pass
- [x] 4.5 Update `docs/how-it-works.md` (E2E selection, pruning, the command), the site's E2E pages, and add a decision entry to `docs/decisions.md`; verify the kit-file mention test and `lint-kit` pass
- [x] 4.6 Check that the present tests of the modified requirements "Every e2e case gets an E2E test" and "Test cases carry verification labels" carry the markers of their scenarios; verify `node openspec/tooling/checks/check-traceability.mjs --change fewer-e2e-tests --markers` reports none of them as missing
- [x] 4.7 Write failing tests in `tests/ui-sources.test.mjs` for `ui-sources/coverage` "UI test cases carry the e2e label" ("One e2e case per UI scenario is enough", "UI scenario without any e2e case is reported", `check-test-cases` on a change stamped 0.9.0), mark the present "UI case without e2e is reported" test as stamped below 0.9.0, and add "Only e2e case of a UI scenario is not reported" to the text tests of 4.1; verify the new ones fail
- [x] 4.8 Require at least one `e2e` case per UI scenario in `check-test-cases` on changes stamped 0.9.0 or later, and say so in `ui-inventory.md` §6, the case instructions of both test-case schemas, `review-test-cases.md` and the `test-cases-reviewer` definition (design D7); verify the tests of 4.7 and the present `ui-sources` and `test-cases` tests pass

## 5. Final verification

Depends on: 1, 2, 3, 4
Area: unknown
Shared: none

- [x] 5.1 Run the `test-reviewer` subagent and fix its blocker and major findings (`openspec/protocols/review-tests.md`); verify `reviews/test-review.md` says READY
- [x] 5.2 Run the full suite of `openspec/test-commands.md` and `node openspec/tooling/bin/doctor.mjs`, fix what fails; verify both pass
- [x] 5.3 Run `node openspec/tooling/checks/check-traceability.mjs --change fewer-e2e-tests --markers`; verify it reports no error
- [x] 5.4 Write `apply-report.md` (`openspec/protocols/apply.md` §7); verify `node openspec/tooling/checks/check-apply-report.mjs --change fewer-e2e-tests` passes

## Workflow follow-up

- Archive the change with `/openspec-archive-change`, then refresh the installed copy: `node installer/sdd-kit.mjs update --yes`.
- Release 0.9.0 per `CONTRIBUTING.md` (move `## Unreleased`, tag `v0.9.0`).
- Run `/sdd:e2e-prune` in the projects that already hold E2E tests.
