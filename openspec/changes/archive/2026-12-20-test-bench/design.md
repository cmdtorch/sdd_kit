## Context

The kit is tested on live client projects only [desc]. `profiler/` turns session logs into time and token reports and
compares two reports [desc]. Claude Code runs headless with `claude -p`, resumes a session with `--resume <id>`, and
with `--output-format stream-json --verbose` prints one JSON object per line: a `system`/`init` object with
`session_id`, and a final `result` object with `session_id`, `total_cost_usd` and `is_error` [Q11] [Q14].

## Goals / Non-Goals

**Goals:** one command runs three fixed features against a kit version without a human and leaves comparable,
graded results [Q4] [Q5] [Q8] [Q9].

**Non-Goals:** running in CI [Q10]; testing other stacks than the bench project [Q3]; judging code quality beyond
the acceptance tests [Q8].

## Decisions

### Layout

```
bench/
  bench.mjs            CLI: run | compare
  lib/feature.mjs      read feature.md and answers.md
  lib/answers.mjs      answer clarifications.md, pick the chat reply
  lib/project.mjs      project copy, git, npm install, kit of a ref, kit install
  lib/agent.mjs        one agent turn: spawn, parse stream-json
  lib/drive.mjs        the stages and the next message, limits
  lib/grade.mjs        acceptance tests, change state, verdict
  lib/results.mjs      session logs, profiler report, summary, compare
  project/             the base project
  features/<id>/       feature.md, answers.md, acceptance/
  results/             git-ignored
```

All files are ES modules without dependencies, like `profiler/` [Q2].

### The base project

`bench/project/` is an npm workspace-free monorepo [Q3]:
- `apps/api/`: `store.mjs` (tasks in `data/tasks.json`: `{ id, title, createdAt }`), `server.mjs` (`createServer()`
  with `GET /api/tasks`, `POST /api/tasks`, `DELETE /api/tasks/:id`, and the static files of `apps/web/`), and
  `main.mjs` that listens on `PORT` (default 4310) [Q3].
- `apps/web/`: `index.html` and `app.js`: the list of tasks, an add form, a delete button [Q3].
- `tests/*.test.mjs` (`node:test`, the API through `createServer()` on a random port) and `e2e/*.spec.mjs`
  (Playwright, `playwright.config.mjs` starts `main.mjs` on port 4310 with a temporary data file) [Q3].
- `package.json` with `@playwright/test` pinned to the version on the maintainer's machine, scripts `start`, `test`,
  `e2e` [Q3] [Q16].
- `CLAUDE.md` with the start command, the address, the test commands and the layout; `openspec/test-commands.md` and
  `openspec/project-tools` already filled, so the run does not spend a question on them [Q3].

### The features

| Id | Change | Schema | Request in short |
|---|---|---|---|
| `1-trim-titles` | `trim-titles` | lean | trim task titles; reject an empty title with 400 and `{ error }` [Q4] |
| `2-due-dates` | `add-due-dates` | clarify, medium | optional ISO due date; 400 on a bad date; `GET /api/tasks?overdue=true` [Q4] |
| `3-done-toggle` | `done-toggle` | clarify, medium | mark a task done or not done on the page; done tasks struck through; a counter `N of M done` [Q4] |

The request names the outward contract (paths, status codes, the texts on the page) that the acceptance tests use;
everything else is left to the kit's questions, and `answers.md` pins those answers [Q5] [Q8].

### Driving

`drive.mjs` holds one feature's state: `stage` (`planning`, `apply`, `verify`, `archive`), the session id, turns per
stage, the cost sum, the start time and the commands sent. After each turn it reads the change folder
(`openspec/changes/<change>/` or an archive folder ending in `-<change>`), runs `openspec status --change <change> --json`
in the copy, and picks the next message as the spec orders it [Q11] [Q19]. Answers are written into
`clarifications.md` before the answers message [Q12] [Q13].

`agent.mjs` spawns `<claude>` split on spaces (so tests pass `node <stub>`), with the project copy as working folder,
reads stdout line by line, and returns `{ sessionId, cost, isError, exitCode, output }`. No timeout cuts a turn; the
limits are checked between turns [Q14].

### The kit of a ref

Without `--kit` the installer of the working tree runs. With `--kit <ref>`: `git rev-parse --verify <ref>^{commit}`,
then `git archive <ref> kit installer package.json` extracted into a temporary folder, whose
`installer/sdd-kit.mjs install --yes` runs in the copy [Q7].

### Setup in tests

`npm install` runs as `${BENCH_NPM:-npm} install`; the tests set `BENCH_NPM` to a stub, so `npm test` needs no
network. The kit install in tests is real (the working tree's installer) [Q10] [Q16].

### Session logs and the profile

Claude Code writes `<id>.jsonl` and the folder `<id>/` under a project folder of `$CLAUDE_CONFIG_DIR/projects` or
`~/.claude/projects`. `results.mjs` finds each session id of the feature there by file name (not by the folder-name
rule of the CLI), copies the file and the folder into the results, and calls the profiler's `gather` with the copied
files and `--change <change>`, then its renderers for `profile.md` and `profile.json` [Q9]. Tokens in the summary are
the sum of the token kinds of `profile.json`.

### Grading

The acceptance files are copied after the feature ends: `*.test.mjs` into `.bench-acceptance/`, each run alone with
`node --test --test-reporter=tap`; `*.spec.mjs` into `e2e/.bench-acceptance/`, each run alone with
`npx playwright test <file> --reporter=json`. One file per run, so a file that does not load counts as one failed
test and does not stop the others [Q8].

### Compare

`compare` reads both `summary.json`, refuses different models [Q18], and for each common feature prints the two
verdicts and the output of `profiler/profile.mjs compare` on the two `profile.json` files.

## Risks / Trade-offs

- [Each run costs real tokens] → limits per feature; the maintainer starts runs by hand [Q14].
- [`--dangerously-skip-permissions`] → the copy is outside the repository, and the bench refuses a work folder inside
  it [Q15].
- [Answers matched by words can pick a wrong option when the kit words a question differently] → every answer and its
  source are in `run.log`, and the grade shows a wrong result [Q13].
- [The stream-json format of the CLI can change] → `agent.mjs` reads only `session_id`, `total_cost_usd` and
  `is_error`, and a missing session id stops the feature as `agent-error` [Q11].
- [Playwright's browser version must match the pinned package] → the package is pinned to the machine's version;
  a mismatch fails the E2E stage and the grade shows it [Q16].

## Assumptions & Open Questions

- The pre-filled `openspec/test-commands.md` and `openspec/project-tools` match a project after its first change, so leaving their question out keeps runs close to real work [assumption].
