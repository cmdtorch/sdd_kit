# Tasks

Own test files run with `node --import ./tests/helpers/isolate-tmp.mjs --test tests/<name>.test.mjs`.

## 1. Renamed requirements in check-specs

Depends on: none
Area: kit/openspec/tooling/checks/check-specs.mjs, tests/delta-specs.test.mjs, docs/how-it-works.md, CHANGELOG.md
Shared: none

- [x] 1.1 Write a failing test for "A renamed requirement keeps its scenario names" (checks/delta-specs) and a test for "Name used twice", in the test file that covers `check-specs` delta rules, each with its `@scenario` marker; verify the first fails and the second passes
- [x] 1.2 In `check-specs.mjs` add the old names of RENAMED requirements to the requirements the delta replaces, so their scenario names are not taken; verify the tests pass
- [x] 1.3 In the `check-specs` row of `docs/how-it-works.md` say that scenario names must be unique within a capability, a requirement the delta modifies, removes or renames excluded; add a `## Unreleased` entry to `CHANGELOG.md` (above `## 0.13.1`) with the fix; verify `tests/release.test.mjs` passes

## 2. Final checks

Depends on: 1
Area: none
Shared: none

- [x] 2.1 Run the `test-reviewer` subagent and fix its blocker and major findings
- [x] 2.2 Run the change's own test files once and `node openspec/tooling/bin/doctor.mjs`; fix what fails
- [x] 2.3 Write `apply-report.md` and run `node openspec/tooling/checks/check-traceability.mjs --change check-specs-renamed --markers`

## 3. Rename without MODIFIED

Depends on: 1
Area: kit/openspec/tooling/checks/check-specs.mjs, tests/delta-specs.test.mjs, docs/how-it-works.md
Shared: none

- [x] 3.1 Write a failing test for "A rename alone keeps the scenarios taken" (checks/delta-specs) with its `@scenario` marker; verify it fails
- [x] 3.2 In `check-specs.mjs` exclude the old name of a RENAMED requirement only when its new name is under MODIFIED; update the header comment and the `check-specs` row of `docs/how-it-works.md`; verify every test of `tests/delta-specs.test.mjs` passes
