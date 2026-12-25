# The bench

The bench runs a fixed set of features against one version of the kit, with no human in the loop. Every run uses
the same small project, the same three features and the same answers. After each feature it grades the result with
hidden acceptance tests and profiles the sessions with `profiler/`. So you can compare two kit versions before a
release: which one is faster, which one uses fewer tokens, and whether both still build the right thing.

The bench is a tool for the maintainers of this repository. The installer copies only `kit/`, so the bench never
reaches a project. It is plain Node.js 22 with no dependencies, like `profiler/`.

## Requirements

- The `claude` CLI, logged in. Each run costs real tokens on that account.
- Node.js 22 or later, and `npm`.
- The OpenSpec CLI that the kit under test pins (`openspecVersion` in `kit/openspec/tooling/kit.json`; 2.4.1 for
  kit 0.14.0 and later, 2.2.0 for older kits), first on `PATH`. The bench reads the change state with `openspec status`,
  and the installed kit calls it too.
- Playwright browsers for `@playwright/test` 1.63.0 in the machine's Playwright cache. `npm install` in a project
  copy does not download browsers. If the cache does not have them, run `npx playwright@1.63.0 install chromium` once.
- Network access for `npm install` in each project copy (the npm cache makes repeats fast).

## Run

```bash
# every feature, the kit of the working tree
node bench/bench.mjs run

# the kit of a git ref (a tag, a branch or a commit), only some features
node bench/bench.mjs run --kit v0.13.1 --features 1-trim-titles,2-due-dates
```

Options of `run`:

| Option | Meaning | Default |
|---|---|---|
| `--kit <git-ref>` | Install the `kit/`, `installer/` and `package.json` of this ref, taken with `git archive` | the working tree |
| `--features <id>,...` | Run only these features, in the given order | every folder of `bench/features/`, in name order |
| `--model <model>` | The model of the agent, written into the results | `opus` |
| `--out <folder>` | The results folder of the run | `bench/results/<UTC time YYYYMMDD-HHMMSS>-<kit label>/` |
| `--work <folder>` | The folder for the project copies; it must be outside this repository | a new folder in the system temporary folder |
| `--claude <command>` | The agent command, split on spaces (the tests pass `node <stub>`) | `claude` |
| `--max-cost <usd>` | The cost limit of one feature | `40` |
| `--max-minutes <n>` | The time limit of one feature, from its first agent call | `120` |
| `--max-turns <n>` | The turn limit of one stage of one feature | `40` |

The kit label is `<kit version>-worktree` without `--kit` and `<kit version>-<short commit id>` with it.

The bench checks everything it can before the first feature starts: an unknown option or a bad value, a feature
folder that does not read, an unknown feature, a work folder inside the repository, an unknown git ref. Each of
these ends the run with exit code 1 and an error. After that, a stopped feature does not stop the run: the bench
goes on with the next feature and exits with 0.

### What one feature does

1. The bench copies `bench/project/` into a new folder under the work folder. It makes the copy a git repository
   with one commit.
2. It runs `npm install` in the copy and installs the chosen kit with `installer/sdd-kit.mjs install --yes`. This
   time is not in the sessions, so the profiler does not count it. When a step fails, the feature stops with the
   reason `setup`.
3. It sends the start message: `/openspec-new-change <change> --schema <schema>`, for `clarify` a line
   `Depth: <depth>. Answer mode: file.`, an empty line and the request of `feature.md`.
4. After each turn it reads the change on disk and picks the next message:
   - Planning: blank answers in `clarifications.md` get the answers (written into the file first) and the message
     `The answers are in clarifications.md. Go on.` A planning artifact that is not done means a question in the
     chat, which gets the chat reply. When every planning artifact is done or skipped, the bench sends
     `/openspec-apply-change <change>` in a new session.
   - After planning, the first that applies: open tasks, no `apply-report.md`, `/openspec-verify-change <change>`,
     `/openspec-archive-change <change>`, then a message to fix what blocks the archive. A message that is not a
     slash command answers the agent's last message, like a chat question: the first matching
     `## After planning` entry, else the bench's message with `Where a choice is open, take your recommendation.`
     added.
5. The feature ends when the change is archived, or stops at a limit or an agent error.
6. The bench copies the acceptance tests into the copy, runs them and writes the grade. Then it keeps the session
   logs and writes the profile.

Planning runs in one session; apply, verify and archive run in a second session. The project copies stay in the
work folder after the run, so you can look at what the agent built. Delete them yourself.

### Compare two runs

```bash
node bench/bench.mjs compare bench/results/<base run> bench/results/<new run>
```

For each feature in both folders, `compare` prints the two verdicts and the profiler's comparison of the two
`profile.json` files (`no profile` when one is missing). It names the features that are in only one folder. It
exits with code 1 when a folder has no `summary.json`, or when the two runs used different models: the model changes
time and tokens as much as the kit does.

## The features

| Id | Change | Schema | What it checks |
|---|---|---|---|
| `1-trim-titles` | `trim-titles` | `lean` | A small API fix: `POST /api/tasks` trims the title, and an empty title gets `400` with `{ "error" }`. The lean path of the kit. |
| `2-due-dates` | `add-due-dates` | `clarify`, depth `medium` | A backend feature: an optional `dueDate` (`YYYY-MM-DD`), `400` on a bad date, `GET /api/tasks?overdue=true`. The clarify path with questions and no UI. |
| `3-done-toggle` | `done-toggle` | `clarify`, depth `medium` | A feature with UI and E2E: a `Done <title>` checkbox, done titles struck through, a counter `N of M done`, `PATCH /api/tasks/:id`. The clarify path with the E2E stage. |

The base project in `bench/project/` is a small task list: a Node API (`apps/api/`), the web page it serves
(`apps/web/`), `node:test` unit tests and Playwright E2E tests. Its `CLAUDE.md`, `openspec/test-commands.md` and
`openspec/project-tools` are already filled in, so a run does not spend a question on them.

## Results

The results go to `bench/results/<run>/` (or `--out`). `bench/results/` is in `.gitignore`: results are never
committed. A run folder holds:

- `summary.md` and `summary.json`: the kit label, the model and, per feature, the verdict, the elapsed minutes and
  the tokens (all kinds summed) of its profile, its cost in USD and the stop reason.
- `<feature id>/run.log`: each message sent, each turn's session id, cost, session total and end time, each answer
  and chat reply with its source (`file`, `recommendation` or `first option`), the setup commands, the acceptance
  runs and the end (`end: archived` or `stop: <reason>`).
- `<feature id>/grade.json`: `feature`, `change`, `archived`, `tasks: { done, total }`, `stopped` (`none`,
  `setup`, `agent-error`, `cost`, `time` or `turns`), `acceptance: { passed, total, failed }` and `verdict`. The
  verdict is `pass` when the change is archived, every task is done and every acceptance test passes (at least one).
- `<feature id>/sessions/`: copies of the feature's Claude Code session logs, with their subagent logs.
- `<feature id>/profile.md` and `profile.json`: the profiler's report of the feature's change, when there are
  session logs.

Session logs can hold the text of prompts and answers. Read them before you share a results folder; the profile
files hold only numbers, names and short commands.

## Cost and limits

Each run calls a real model and costs real tokens. A run of the three features takes about one to three hours.
Start it by hand; it is not for CI. The repository's own tests of the bench (`tests/bench-*.test.mjs`) use a stub
agent and never call a model.

Each feature has limits, checked after each turn (a running turn is never cut):

- Cost: the sum of the feature's turn costs reaches `--max-cost` (default 40 USD). The CLI reports the total of
  the whole session so far, so a turn costs that total minus the total of the previous turn of the same session
  (the whole total on the first turn of a session).
- Time: the time since the feature's first agent call reaches `--max-minutes` (default 120).
- Turns: the turns of one stage (planning, apply, verify, archive) reach `--max-turns` (default 40).

A feature that hits a limit stops with the reason `cost`, `time` or `turns`. It is graded like any other feature,
and the run goes on with the next one.

## Permissions

The agent runs with `--dangerously-skip-permissions`, because nobody is there to answer a permission prompt. It
works only in a throwaway copy of the project outside this repository. The bench refuses a `--work` folder inside
the repository.

## Environment variables

- `BENCH_ROOT`: the folder that holds `project/` and `features/`. Default: the `bench/` folder. The default `--out`
  is `<BENCH_ROOT>/results/`. The tests point it at a test folder.
- `BENCH_NPM`: the npm command of the setup (`${BENCH_NPM:-npm} install`). Default: `npm`. The tests set it to a
  stub, so they need no network.
- `CLAUDE_CONFIG_DIR`: where the bench looks for the session logs (`<dir>/projects`). Default: `~/.claude/projects`.

## Add a feature

1. Create a folder `bench/features/<n>-<name>/`. The features run in name order.
2. Write `feature.md`:

   ```markdown
   Change: <change name>
   Schema: clarify
   Depth: medium

   ## Request

   <the request, written as a developer would write it>
   ```

   `Schema` is `lean` or `clarify`; `Depth` (`low`, `medium` or `high`) is needed only for `clarify`. The request
   names the outward contract that the acceptance tests use: paths, status codes, response fields, the texts on
   the page. Leave everything else to the kit's questions.
3. Write `answers.md` with the answers to the questions the kit is likely to ask:

   ```markdown
   ## Questions

   ### due date, format
   Answer: YYYY-MM-DD

   ### overdue, today
   Answer text: No. A task due today is not overdue.

   ## Chat

   ### consent
   Answer text: I agree to all of them.

   ## After planning

   ### playwright, run
   Answer text: 1A, 2A
   ```

   - An entry is a `### ` heading with comma-separated match words. Every word must appear in the text, as a part
     of a word, case ignored. The first matching entry wins, so put the more specific entries first.
   - `## Questions` entries answer blank `[Answer]:` lines of `clarifications.md`; they match the question title.
     `Answer: <words>` picks the first option that holds every word (all such options for a
     `(select all that apply)` question). `Answer text: <text>` writes `X` and the text.
   - `## Chat` entries answer a question in the chat during planning; they match the agent's last message. The
     reply is the answer text, or the answer words.
   - `## After planning` entries do the same after planning (apply, verify, archive). They are a section of their
     own because a planning entry such as `### consent` also matches apply messages and would give a wrong reply
     there.
   - Without a matching entry, a question gets the option marked recommended, else the first option. A chat
     question in planning gets `Use your recommendation and go on.`; after planning, the bench's own message with
     `Where a choice is open, take your recommendation.` added. The source of each answer is in `run.log`.
   - The file is optional, but a run should be decided by the file, not by recommendations. Look at the `run.log`
     of a first run and add entries for the questions that fell back.
4. Write the hidden acceptance tests in `acceptance/`: `*.test.mjs` files run with `node --test` (use
   `createServer()` of `apps/api/server.mjs` on a random port and a temporary data file), `*.spec.mjs` files run
   with Playwright. They use only the contract named in the request. A file that does not load counts as one
   failed test.
5. Check the acceptance tests in a scratch copy of `bench/project/` outside the repository. Each file must fail on
   the base project and pass after a minimal implementation of the feature. Delete the scratch copy; never commit
   the implementation.
6. Run the new feature alone: `node bench/bench.mjs run --features <n>-<name>`.
