# Contributing

Thanks for helping. sdd-kit is small on purpose; read [docs/decisions.md](docs/decisions.md) before proposing a
bigger change, and open an issue first for anything that changes the workflow.

## Rules

- **Stack- and layout-agnostic.** No presets, no framework-specific code, no role labels on questions.
- **Zero dependencies.** Plain Node.js ≥ 22.12, ES modules (`.mjs`), `node:test`.
- **English** for everything that ships in the kit.
- **Kit schemas are forks** of OpenSpec's `spec-driven`: the upstream instruction and template text stays
  verbatim at the start, kit rules are appended after it. `tests/schemas.test.mjs` checks this.
- Each change to behaviour comes with a test, a `CHANGELOG.md` entry under `## Unreleased` and, for a design
  decision, a row in `docs/decisions.md` (append-only).
- [docs/how-it-works.md](docs/how-it-works.md) describes every part of the kit. Update it with each change to
  `kit/` or `installer/`; `npm test` fails when a kit file is not mentioned there.

## Setup

```bash
git clone https://github.com/cmdtorch/sdd_kit.git && cd sdd_kit
npm i -g @fission-ai/openspec@2.2.0      # the pinned version: some tests run the real CLI
npm test
```

There is nothing to install: the repository has no dependencies.

## Repository layout

```
installer/        sdd-kit installer (install / update / status / uninstall)
kit/openspec/     copied into the project's openspec/: protocols, schemas, tooling (checks, hooks, bin, lib)
kit/claude/       copied into the project's .claude/: subagents and the /sdd:clarify command
kit/*.json|yaml   fragments merged into .claude/settings.json and openspec/config.yaml
fixtures/         sample projects used by the tests; fixtures/upstream/ is a pristine copy of spec-driven
tests/            node:test suites
docs/             guides, decisions, verified OpenSpec facts
profiler/         the session profiler, a maintainers' tool; never installed into a project
bench/            the bench: fixed features run headless against a kit version; a maintainers' tool, never installed
```

Try a change in a scratch project:

```bash
node installer/sdd-kit.mjs install --target /path/to/scratch-repo --dry-run
node installer/sdd-kit.mjs install --target /path/to/scratch-repo
```

## Profiling a change

`profiler/profile.mjs` reads the Claude Code session logs of one change and shows where its time and tokens went:
stages, kinds of time (model, tools, test and E2E runs, subagents, hooks, background work, waiting for a human,
breaks), subagents, hooks and waste. It is a tool for the maintainers of this repository: the installer copies only
`kit/`, so it never reaches a project. Plain Node.js 22, no dependencies.

```bash
# the report of one change, from the logs folder ($CLAUDE_CONFIG_DIR/projects, otherwise ~/.claude/projects)
node profiler/profile.mjs report --change <name> --out <folder>

# options: another logs folder, another break threshold (default 30 minutes), or named session files
node profiler/profile.mjs report --change <name> --logs <folder> --break-after 60
node profiler/profile.mjs report <session.jsonl> [<session.jsonl>...]

# a project's own test command (repeatable): a shell command that starts with these words is a test run
node profiler/profile.mjs report --change <name> --test-command "mise run be:test"

# compare two results, e.g. the same kind of feature on two kit versions
node profiler/profile.mjs compare <base>/profile.json <new>/profile.json
```

- `report` prints a Markdown report. With `--out` it also writes `report.md` and `profile.json` (format version 2)
  into that folder, creates the folder when missing and overwrites both files. It needs a change name, session
  files, or both; with only files it covers each whole file and shows no stages. The kit version comes from a read
  of the change's `.openspec.yaml` in a log; when no log shows it, from `openspec/changes/<name>/.openspec.yaml`
  (otherwise the archived folder) under the working folder (`cwd`) of the covered sessions.
- **The current change.** Inside a session, a main-session tool call that names exactly one change makes it the
  current change; a call that names none or several keeps it, and a read of another change's archived folder names
  nothing. The report counts only the spans in which the profiled change is current: a span ends where another
  change becomes current, the last one at the last call that names the change. The "Sessions" table names each other
  change current between the first and the last span, with its minutes. When two changes are worked on in parallel
  in one session, each moment goes to the current change only: a change whose subagents run while the main session
  works on another change is under-counted, so read the report of such a session with that in mind.
- **Runs and time differ.** "Test and E2E runs" counts every run that starts in the counted part, with its whole
  time; "Test and E2E time in all" clips the time to the counted part. So the two can differ.
- `compare` prints one table row per metric with both values, the difference and the difference in percent, and
  marks a metric that grew by more than 10 % as `grown`. It exits 1 only on a missing or unreadable result or a format
  version other than 1 and 2, never because a metric grew. After the kinds of time come the rows
  `time: tests inside subagents`, `time: E2E inside subagents` and `time: test and E2E in all`; after the subagent
  count come `test runs`, `E2E runs`, `reruns after a failure` and `red runs` (the last two count test and E2E runs
  together). A format-1 result has no value (`—`) in these rows. A format-1 and a format-2 result still compare, with a
  note above the table that names both versions: format 2 counts the elapsed time, the kinds of time, the test and
  E2E rows and the hook blocks differently, so read those rows as different counts, not as a change of the kit.
- Neither output holds a prompt, an answer or file content: only numbers, times, names, file paths, the start of
  each shell command and the first line of each hook block message (120 characters at most, secrets masked as
  `***`). Still read a report before you share it.
- The thresholds of the waste list are fixed, so two reports compare; only the logs folder, the break threshold and
  the test commands have options. `profile.json` records the `--test-command` prefixes in `thresholds.testCommands`.
- A test run is a shell command of a common test runner (`npm test`, `pytest`, `go test` and others, also after
  `time`, `npx` or inside `for … do …; done`) or a task-runner task named with `test` (`mise run be:test`,
  `make test`, `npm run test:unit`). An E2E run runs `e2e-run.mjs` or `playwright test`, or a task named with `e2e`;
  only `e2e-run.mjs` starts the E2E stage. Give a project's other test commands with `--test-command <prefix>`, once
  per prefix, such as `--test-command "mise run fe:integration"`.
- **Background and subagent test time.** A background test or E2E run lasts from its call to the task notification
  that carries its tool-use id, and counts as test or E2E time, not as background work. The kinds of time give every
  moment one kind (subagents first), so a run inside a subagent is under `subagents`; the lines "Tests inside
  subagents" and "E2E inside subagents" under the kinds show those moments, counted once, and "Test and E2E time in
  all" adds them to the test and E2E kinds. "Test time by stage" shows per stage the runs that start in it and the
  minutes of that time in all.
- **The "Test runs" section** counts the test and E2E runs, subagent runs included, by scope read from the path
  words of the run command (no disk access): full suite (no path, or only `.` or `./...`), one file (one path with a
  file extension), folder (paths without one), other (several files, a glob, a `$variable`). Option values are no
  paths. Each log apart, in run order, it counts reruns without a write, reruns after a failure (and of these the
  narrowed ones) and red runs. A run failed when its result is an error (a pipe such as `npm test | tail` hides the
  exit code) or its background notification has the status `failed`; a red run is a failed run after writes only to
  test files (a `test`, `tests`, `spec`, `__tests__` or `e2e` folder, or `test`/`spec` as a word of the file name).
- **Hook blocks.** A tool call blocked by a hook counts once, whether the log shows a hook blocking attachment, an
  error result starting `PreToolUse:<tool> hook error` or `PostToolUse:<tool> hook error`, or both. The "Hook
  blocks" table lists the blocks by hook and message (the first line of the block, masked and cut like a command).
- Give `--logs` a folder that holds only the profiled project, so your own session (which runs the profiler and may
  name the change) is not counted. Its project folders may be symbolic links to the real ones in
  `~/.claude/projects`; a broken link is skipped.

**Profile a feature before and after a release.** Run `report` on a change built with the released kit and on a
similar change built with the new one, then `compare` the two `profile.json` files: a grown row shows where the new
kit costs more time or tokens.

## Running the bench

`bench/bench.mjs` runs three fixed features on a small web project against one kit version, with no human: the
answers come from a file per feature. It grades each feature with hidden acceptance tests and profiles it with
`profiler/`. Use it to compare a release with the one before. It is a tool for the maintainers of this repository
and never reaches a project. Each run calls a real model: it costs real tokens and takes about one to three hours.

```bash
node bench/bench.mjs run --kit v0.13.1            # the kit of a tag; without --kit the working tree
node bench/bench.mjs run                          # the working tree
node bench/bench.mjs compare bench/results/<base run> bench/results/<new run>
```

Requirements, every option, the features, the results, the limits and how to add a feature:
[bench/README.md](bench/README.md).

## Upgrading the pinned OpenSpec version

1. `npm i -g @fission-ai/openspec@<new>` and read the upstream changelog since the pinned version.
2. Replace `fixtures/upstream/spec-driven-<old>/` with a byte-for-byte copy of the new built-in schema.
3. Re-base `kit/openspec/schemas/clarify` and `lean`: swap the upstream prefix of each instruction and template;
   keep the kit rules unchanged unless the new upstream text contradicts them.
4. Raise `openspecVersion` in `kit/openspec/tooling/kit.json` and `PINNED_VERSION` in `tests/helpers/openspec.mjs`.
5. Re-verify the facts the tooling relies on in `docs/openspec-facts.md`, then `npm test`.

## Releasing

1. Move `## Unreleased` in `CHANGELOG.md` to `## <version> — <date>`.
2. Set the same version in `package.json` and `kit/openspec/tooling/kit.json`, and in the install commands of
   `README.md`, `docs/guide/install.md` and the site's Install page `site/src/content/docs/start/install.md`
   (`npm test` checks that they agree).
3. Commit, then tag and push: `git tag -a v<version> -m "sdd-kit <version>" && git push origin main v<version>`.
   The release workflow runs the tests and publishes a GitHub release with the changelog section as notes.

Versions follow [Semantic Versioning](https://semver.org/) as described at the top of the changelog.

A pre-release for a pilot (`<version>-beta.<n>`, e.g. `0.4.0-beta.1`) is cut from a branch, not `main`:
the same steps, but push the branch and the tag (`git push origin <branch> v<version>`). A tag with a hyphen is
published as a GitHub pre-release and never becomes "Latest".
