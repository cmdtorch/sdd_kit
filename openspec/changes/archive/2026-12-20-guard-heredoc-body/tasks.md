# Tasks

Own test files run with `node --import ./tests/helpers/isolate-tmp.mjs --test tests/<name>.test.mjs`.

## 1. Heredoc bodies in test-run-guard

Depends on: none
Area: kit/openspec/tooling/hooks/test-run-guard.mjs, tests/test-run-guard.test.mjs
Shared: none

- [x] 1.1 Write failing tests in `tests/test-run-guard.test.mjs`, in the describe block of the matching rules, for "Full suite as a line of a heredoc body", "Heredoc with leading tabs before the delimiter", "Heredoc with a double-quoted delimiter", "Two heredocs on one line" and "Heredoc without a delimiter line" (workflow/test-runs), with the data of `verification-plan.md`, each test with its `@scenario` marker; verify they fail
- [x] 1.2 Write tests for "Full suite on the line of the heredoc operator", "Full suite after the delimiter line" and "Here-string is not a heredoc" (workflow/test-runs), each with its `@scenario` marker; verify they pass before the fix and keep passing after it
- [x] 1.3 In `test-run-guard.mjs` drop the body lines of every heredoc from the command line before quotes are masked and the line is split: an operator `<<` or `<<-` (not `<<<`), with an optional space and the word bare, in single or double quotes; the body ends at the first line equal to the word (with `<<-`, after leading tabs); several heredocs on one line take their bodies in order; no delimiter line drops the rest; the line with the operator and the lines after the delimiter stay; a `<<` inside quotes starts no heredoc. Leave `lib/command-line.mjs` unchanged. Update the header comment of the hook. Verify every test of `tests/test-run-guard.test.mjs` passes, the earlier ones included

## 2. Docs

Depends on: 1
Area: docs/how-it-works.md, CHANGELOG.md
Shared: none

- [x] 2.1 In the `test-run-guard.mjs` row of `docs/how-it-works.md` add that the lines of a heredoc body (`<<WORD`, `<<-WORD`, quoted word) up to the delimiter line are never looked at, while the line with the operator and the lines after the delimiter are, and that a here-string `<<<` is not a heredoc; verify `tests/release.test.mjs` passes
- [x] 2.2 Add a bullet to the existing `## 0.13.0` entry of `CHANGELOG.md`: the `test-run-guard` hook no longer looks at heredoc bodies, so a subagent can write a file with a line equal to the full-suite command; the operator line and the lines after the delimiter are still matched; verify the entry keeps its other bullets and its upgrade line

## 3. Final checks

Depends on: 1, 2
Area: none
Shared: none

- [x] 3.1 Run the `test-reviewer` subagent and fix its blocker and major findings
- [x] 3.2 Run the change's own test files once (`tests/test-run-guard.test.mjs`, `tests/release.test.mjs`) and `node openspec/tooling/bin/doctor.mjs`; fix what fails
- [x] 3.3 Write `apply-report.md` and run `node openspec/tooling/checks/check-traceability.mjs --change guard-heredoc-body --markers`
