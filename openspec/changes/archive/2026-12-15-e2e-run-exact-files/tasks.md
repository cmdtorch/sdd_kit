# Tasks

Own test files run with `node --import ./tests/helpers/isolate-tmp.mjs --test tests/<name>.test.mjs`.

## 1. Exact file patterns

Depends on: none
Area: kit/openspec/tooling/bin/e2e-run.mjs, kit/openspec/tooling/lib/e2e-items.mjs, kit/openspec/protocols/e2e.md, tests/e2e-stage.test.mjs, tests/e2e-protocol.test.mjs, docs/how-it-works.md, CHANGELOG.md
Shared: none

- [x] 1.1 Write failing tests in `tests/e2e-stage.test.mjs` for "A file with a similar name is not run" and "A file in a subfolder keeps its folder", and change the argument assertions of "Another change's E2E test is not run", "Case references select the files", "Title filter stays within the change's files", "Options keep the selection" and "The output names the selected files" to the exact patterns (e2e/tests); verify they fail
- [x] 1.2 In `e2e-run.mjs` (or `lib/e2e-items.mjs`) pass each selected file as `/(?:^|\/)<escaped folder-relative path, slashes as \/>$/`; files named after `--` stay as given; update the usage text, the header comment, `e2e.md` §7 where it shows what the script passes, `docs/how-it-works.md` and the 0.11.0 item of `CHANGELOG.md`; verify the tests of 1.1 and `tests/e2e-protocol.test.mjs` pass

## 2. Final checks

Depends on: 1
Area: none
Shared: none

- [x] 2.1 Run the `test-reviewer` subagent and fix its blocker and major findings
- [x] 2.2 Run the change's own test files once and `node openspec/tooling/bin/doctor.mjs`; fix what fails
- [x] 2.3 Write `apply-report.md` and run `node openspec/tooling/checks/check-traceability.mjs --change e2e-run-exact-files --markers`
