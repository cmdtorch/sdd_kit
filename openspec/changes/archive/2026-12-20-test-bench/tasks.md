# Tasks

Own test files run with `node --import ./tests/helpers/isolate-tmp.mjs --test tests/<name>.test.mjs`. No test calls
a real model or the network. `bench/project/` has its own tests (`npm test` and `npm run e2e` inside that folder);
they are not part of the repository's suite.

## 1. The base project

Depends on: none
Area: bench/project/
Shared: none

- [x] 1.1 Create `bench/project/` as `design.md` "The base project" says: `apps/api/store.mjs`, `apps/api/server.mjs` (`createServer({ dataFile })`), `apps/api/main.mjs` (`PORT`, default 4310; `DATA_FILE`), `apps/web/index.html` and `app.js` (list, add form, delete button), `package.json` (scripts `start`, `test`, `e2e`; `@playwright/test` pinned to `1.63.0`, the version of the Chromium build in the machine's Playwright cache), `playwright.config.mjs` (starts `main.mjs` on 4310 with a temporary data file, one worker, Chromium only), `.gitignore` (`node_modules/`, `data/`, `test-results/`, `playwright-report/`)
- [x] 1.2 Write the project's own tests: `tests/api.test.mjs` (list, add, delete, through `createServer()` on a random port and a temporary data file) and `e2e/tasks.spec.mjs` (add a task and see it, delete it); run `npm install`, `npm test` and `npm run e2e` inside `bench/project/` and fix what fails; commit `package-lock.json` so installs are repeatable, never `node_modules/`
- [x] 1.3 Write `bench/project/CLAUDE.md` (what the app is, the layout, start command `npm start`, address `http://localhost:4310`, test commands) and `bench/project/openspec/test-commands.md` (one file, full suite, E2E as `openspec/protocols/testing.md` §8 asks) and `bench/project/openspec/project-tools` (node, npm, npx playwright), in English

## 2. The features

Depends on: 1
Area: bench/features/
Shared: none

- [x] 2.1 Write `bench/features/1-trim-titles/` (`Change: trim-titles`, `Schema: lean`), `2-due-dates/` (`Change: add-due-dates`, `Schema: clarify`, `Depth: medium`) and `3-done-toggle/` (`Change: done-toggle`, `Schema: clarify`, `Depth: medium`): `feature.md` with a `## Request` written as a developer would, naming the outward contract of `design.md` "The features" (paths, status codes, response fields, the texts on the page)
- [x] 2.2 Write each feature's `answers.md` (`## Questions` and `## Chat` entries, format of spec `bench/answers` "The answers file"): answers for the questions the kit is likely to ask (UI mockups: no; the date format; whether done tasks count in overdue; the counter's wording; where the done state is stored), so a run is decided by the file and not by recommendations
- [x] 2.3 Write each feature's hidden acceptance tests in `acceptance/`: `*.test.mjs` against `createServer()` for features 1 and 2 and for the API part of 3, and one `*.spec.mjs` (Playwright) for the page of feature 3; they use only the contract named in the request. Verify, in a scratch copy of `bench/project/` outside the repository (deleted afterwards, never committed), that each acceptance file fails on the base project and passes after a minimal implementation of the feature

## 3. Answers

Depends on: none
Area: bench/lib/feature.mjs, bench/lib/answers.mjs, tests/bench-answers.test.mjs
Shared: none

- [x] 3.1 Write failing tests in `tests/bench-answers.test.mjs` for every scenario of spec `bench/answers` and for "Feature read" and "Feature without a schema" (bench/run), each with its `@scenario` marker and the data of `verification-plan.md`; verify they fail
- [x] 3.2 Implement `bench/lib/feature.mjs` (read `feature.md`; read `answers.md`; errors that name the file and the missing item) and `bench/lib/answers.mjs` (`answerQuestions(text, entries)` returning the new text and the log lines with sources; `chatReply(message, entries)`); verify the tests pass

## 4. Running a feature

Depends on: 1, 3
Area: bench/bench.mjs, bench/lib/agent.mjs, bench/lib/project.mjs, bench/lib/drive.mjs, tests/helpers/bench-stub-claude.mjs, tests/bench-run.test.mjs, .gitignore
Shared: none

- [x] 4.1 Write the stub agent `tests/helpers/bench-stub-claude.mjs` as `verification-plan.md` "Environment" says (a JSON script from an environment variable; per turn: files to write or delete relative to the working folder, session id, cost, exit code, sleep; it appends its arguments to a calls file and prints `system`/`init` and `result` stream-json lines)
- [x] 4.2 Write failing tests in `tests/bench-run.test.mjs` for the scenarios of spec `bench/run` "The command", "A fresh project per feature", "Setup failure", "The kit of a git ref", "The agent command", "Agent failure", "The next message in planning", "The next message after planning", "The start message" and "Limits", each with its `@scenario` marker and the data of `verification-plan.md`; verify they fail
- [x] 4.3 Implement `bench/lib/agent.mjs`, `bench/lib/project.mjs` (copy, `git init` and one commit, `${BENCH_NPM:-npm} install`, the kit of a ref through `git archive`, the installer, the refusal of a work folder inside the repository) and `bench/lib/drive.mjs` (the stages, the next message, the answers written before the answers message, the limits between turns, `run.log`), and `bench/bench.mjs run` with its options and errors; add `bench/results/` to `.gitignore`; verify the tests pass

## 5. Grading, results and compare

Depends on: 4
Area: bench/lib/grade.mjs, bench/lib/results.mjs, bench/bench.mjs, tests/bench-grade.test.mjs, tests/bench-results.test.mjs
Shared: bench/bench.mjs (group 4)

- [x] 5.1 Write failing tests in `tests/bench-grade.test.mjs` for every scenario of spec `bench/grading`, each with its `@scenario` marker; the Playwright part through a recorded JSON report passed to the parser; verify they fail
- [x] 5.2 Implement `bench/lib/grade.mjs` (copy the acceptance files after the feature, run each file alone with `node --test --test-reporter=tap` or `npx playwright test <file> --reporter=json`, a file that does not load counts as one failed test, the change state, `grade.json`, the verdict); verify the tests pass
- [x] 5.3 Write failing tests in `tests/bench-results.test.mjs` for "Results", "Summary" and "Comparing two runs" (bench/run), each with its `@scenario` marker; session logs built with `tests/helpers/session-log.mjs` under a temporary `CLAUDE_CONFIG_DIR`; verify they fail
- [x] 5.4 Implement `bench/lib/results.mjs` (find the session files by id, copy them with their folders, the profiler's report for the change, `summary.md` and `summary.json`) and `bench/bench.mjs compare`; call grading and results from `run`; verify the tests of groups 4 and 5 pass

## 6. Docs

Depends on: 5
Area: CONTRIBUTING.md, CLAUDE.md, docs/decisions.md, bench/README.md
Shared: none

- [x] 6.1 Write `bench/README.md` (what the bench is, how to run and compare, the features, the cost and the limits, how to add a feature) and a section "Running the bench" in `CONTRIBUTING.md` that points to it; add `bench/` to the layout line of `CLAUDE.md`
- [x] 6.2 Add R89 to `docs/decisions.md`: the bench as a maintainers' tool (Q2), a fixed web project, three features, an answers file with the recommendation as fallback, the state on disk drives the run, all permissions skipped in a copy outside the repository; rejected: a second agent as the developer, reading the agent's message to find the stage, a kit command; verify `tests/release.test.mjs` passes

## 7. Final checks

Depends on: 1, 2, 3, 4, 5, 6
Area: none
Shared: none

- [x] 7.1 Run the `test-reviewer` subagent and fix its blocker and major findings
- [x] 7.2 Run the change's own test files once (`tests/bench-*.test.mjs`, `tests/release.test.mjs`) and `node openspec/tooling/bin/doctor.mjs`; fix what fails
- [x] 7.3 Write `apply-report.md` and run `node openspec/tooling/checks/check-traceability.mjs --change test-bench --markers`
