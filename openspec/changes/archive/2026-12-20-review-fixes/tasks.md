# Tasks

Own test files run with `node --import ./tests/helpers/isolate-tmp.mjs --test tests/<name>.test.mjs`.

## 1. Removed default schema reset

Depends on: none
Area: installer/sdd-kit.mjs, tests/installer.test.mjs
Shared: none

- [x] 1.1 Write failing tests in `tests/installer.test.mjs` for "clarify-qa default is reset on update" and "clarify-ai-qa default is reset on install" (kit/openspec-cli), with the data of `verification-plan.md`, each with its `@scenario` marker; verify they fail
- [x] 1.2 Write a test for "A project's own default schema is kept" (kit/openspec-cli) with its `@scenario` marker; verify it passes before and after the fix
- [x] 1.3 In the config plan of `installer/sdd-kit.mjs` set the default schema to `clarify` when it is in `REMOVED_SCHEMAS` (unless the default schema is kept on purpose by the existing option), with a warning that names the old value and `clarify`; keep the "is kept" warning for other non-kit values only. Verify all of `tests/installer.test.mjs` passes

## 2. Profiler: span end and one session in two files

Depends on: none
Area: profiler/, tests/profiler-*.test.mjs
Shared: none

- [x] 2.1 Write a failing test for "A subagent started by the last call counts" (profiler/session-report) with its `@scenario` marker, in the profiler test file that holds the scenarios of "The current change"; verify it fails
- [x] 2.2 In `profiler/lib/change.mjs` end the last span of the change at the end of its last call that names it (the latest result time among those calls; the start when a call has no result). Update the header comment. Check the four existing scenarios of "The current change" still pass; give their calls results in the same second where needed
- [x] 2.3 Write failing tests for "The same session in two project folders" and "Subagents of both copies count once" (profiler/session-report), each with its `@scenario` marker; verify they fail
- [x] 2.4 Read files with the same session id as one session: records joined once by `uuid`, or by JSON text without `uuid`, in file order of the longest copy first; subagents of every copy joined by subagent id. Apply it to the logs folder and to named files. Verify all `tests/profiler-*.test.mjs` pass

## 3. Docs and release

Depends on: 1, 2
Area: docs/how-it-works.md, CHANGELOG.md, package.json, kit/openspec/tooling/kit.json, CONTRIBUTING.md
Shared: none

- [x] 3.1 In `docs/how-it-works.md` say where the installer sets the default schema that a removed schema (`clarify-qa`, `clarify-ai-qa`) is replaced with `clarify`
- [x] 3.2 Add `## 0.13.1 — 2026-12-20` to `CHANGELOG.md` (fixes: the default schema reset; profiler span end and duplicate session files) and set version 0.13.1 in `package.json` and `kit/openspec/tooling/kit.json`, in the same way 0.13.0 did; verify `tests/release.test.mjs` passes

## 4. Final checks

Depends on: 1, 2, 3
Area: none
Shared: none

- [x] 4.1 Run the `test-reviewer` subagent and fix its blocker and major findings
- [x] 4.2 Run the change's own test files once (`tests/installer.test.mjs`, `tests/profiler-*.test.mjs`, `tests/release.test.mjs`) and `node openspec/tooling/bin/doctor.mjs`; fix what fails
- [x] 4.3 Write `apply-report.md` and run `node openspec/tooling/checks/check-traceability.mjs --change review-fixes --markers`
