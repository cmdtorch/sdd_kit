## Why

Today a kit version is tested only on live client projects, which is slow and not repeatable [desc]. The profiler
(`profiler/`) measures where time and tokens go, but it needs real sessions [desc]. The bench gives every kit version
the same project, the same three features and the same answers, runs them without a human and profiles them, so
versions can be compared before a release [Q4] [Q5] [Q8].

## What Changes

- New maintainers' tool `bench/` in the kit's repository, not installed into projects [Q2].
  - `bench/project/`: a small web monorepo with a Node API, a web page the API serves, `node:test` unit tests and Playwright E2E tests [Q3].
  - `bench/features/<id>/`: three features — a small fix on `lean`, a backend feature on `clarify`, a feature with UI and E2E on `clarify` — each with the developer's request, a file of answers and hidden acceptance tests [Q4] [Q5] [Q8].
  - `bench/bench.mjs run`: each chosen feature runs on a fresh copy of the base project with the kit of a git ref, driven headless through planning, apply, verify and archive [Q6] [Q7].
  - Questions are answered from the answers file, or with the agent's recommendation [Q5].
  - After a feature the acceptance tests run, the change state is read and the profiler writes its report into a results folder outside git [Q8] [Q9].
  - `bench/bench.mjs compare`: compares two result folders with the profiler's comparison and the grades [Q9].
- `CONTRIBUTING.md` gets a section "Running the bench" [Q2].
- `npm test` covers the bench with a stub `claude` command and never calls a real model [Q10].

## Capabilities

### New Capabilities

- `bench/run`: running the features of the bench against a kit version and keeping the results. [Q4] [Q7] [Q9]
- `bench/answers`: answering the kit's questions during a run without a human. [Q5]
- `bench/grading`: judging the result of a feature. [Q8]

### Modified Capabilities

None.

## Impact

- New: `bench/` (runner, project, features), tests `tests/bench-*.test.mjs`, a `.gitignore` entry for the results [Q2] [Q9].
- `CONTRIBUTING.md`, the layout line of `CLAUDE.md` and `docs/decisions.md` (a new R entry) [Q2].
- The bench uses `profiler/profile.mjs` and changes nothing in `kit/` or `installer/`, so the kit version stays [Q2].

## Assumptions & Open Questions

- A run of the three features takes about one to three hours and costs real tokens; a maintainer starts it by hand, never CI [assumption].
