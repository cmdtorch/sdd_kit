# Design

## Context

The repository's tooling is plain Node.js 22 with ES modules and no dependencies, tested with `node:test` [Q2]. The
package published to npm holds only `installer/`, `kit/`, `LICENSE` and `CHANGELOG.md`, and the installer copies only
`kit/`, so a new root folder is never installed into a project [Q2]. Claude Code writes one JSON record per line per
session, with subagents in a sub-folder and a description file each; the record facts used here are in `sources/D1.md`
[D1]. Hook records carry `durationMs`; a hook that blocks writes an attachment record of type `hook_blocking_error`
with its `hookEvent` (`Stop` keeps a turn going, `PreToolUse` blocks a call); a stop hook's message reaches the model
as a user record starting with `Stop hook feedback:` [D1].

## Goals / Non-Goals

**Goals:**
- One script with two sub-commands (`report`, `compare`), testable from small synthetic logs [Q8][Q13].
- Each spec rule is a separate pure function over parsed records, so each can be tested alone [Q7].

**Non-Goals:**
- Reading a project's own files (test commands, changes on disk); the session's project may be gone [Q15].
- Charts or HTML; the report is Markdown and JSON only [Q8].

## Decisions

### Layout

| File | Role |
|---|---|
| `profiler/profile.mjs` | command line: parses arguments, calls `report` or `compare`, sets the exit code [Q13][Q14] |
| `profiler/lib/logs.mjs` | finds session files and subagent files, reads JSONL, counts unrecognised lines [Q3] |
| `profiler/lib/session.mjs` | turns records into one ordered event list per session: model calls (deduplicated by message id), tool calls with start and end, human messages, hook runs, hook blocks, API retries [Q4][Q7] |
| `profiler/lib/change.mjs` | matches the change name in tool inputs, cuts the counted part, finds the other changes, finds the stage events and the kit version [Q3][Q12][Q16] |
| `profiler/lib/timeline.mjs` | assigns every millisecond of the counted part one kind of time by priority [Q4][Q5] |
| `profiler/lib/waste.mjs` | the seven waste detectors and the top lists [Q7][Q17] |
| `profiler/lib/redact.mjs` | masks secrets, then cuts a command to 120 characters [Q9][Q17] |
| `profiler/lib/render.mjs` | the Markdown report and the JSON result [Q8] |
| `profiler/lib/compare.mjs` | flattens two results into metric rows and renders the comparison table [Q14] |

The tests are `tests/profiler-*.test.mjs`; synthetic logs are built in the tests by a small helper
`tests/helpers/session-log.mjs` that writes records with chosen timestamps, so every scenario states its own times
instead of sharing a large fixture file [Q2]. Alternative rejected: real logs as fixtures, because they hold client
data [Q9].

### Kinds of time by intervals and priority

Each kind is a list of intervals: a tool call from its `tool_use` record to its result (an `Agent` call goes to
subagents; a shell command to E2E or test runs by its command text, otherwise tools); a hook run as `durationMs`
ending at its record; an API retry as `retryInMs` starting at the error record; model time from the record before a
model call's first record to its last record; a human pause from the last assistant record of a turn to the next human
message, as waiting or as a break by the threshold [Q4][Q5]. A sweep over the sorted interval edges gives each span the
highest-priority kind that covers it; a span no interval covers is `other` [Q4]. Alternative rejected: summing
intervals, because parallel tool calls and hooks inside a tool call would count twice and the parts would not add up
[Q4].

### Human messages

A user record is a human message when its content is text (not tool results), it has no `isMeta` flag, and its text
does not start with `Stop hook feedback:`, `[Request interrupted` or a `<system-reminder>`, `<command-name>`,
`<command-message>`, `<task-notification>` or `<local-command-` tag, and is not a compact summary
(`isCompactSummary: true`) [Q5]. The extra prefixes were found in real logs during apply.

### Change matching

A regular expression built from the escaped change name matches `openspec/changes/<name>` and
`openspec/changes/archive/\d{4}-\d{2}-\d{2}-<name>` followed by `/`, a quote, whitespace or the end, and
`--change[ =]["']?<name>` followed by a quote, whitespace or the end. It is applied to the JSON text of every tool
call's input, and to a Skill call's arguments [Q3]. The counted part runs from the first to the last matching record;
other change names are found inside it with the same pattern for any name [Q12].

### Commands and written text

A shell command is split into simple commands at `&&`, `||`, `;`, `|` and new lines, with here-document bodies
removed; a simple command runs a program after leading variable assignments and wrappers (`cd <dir>` as its own
command, `env`, `timeout <n>`, `npx`). `e2e-run.mjs` counts only as the script `node` runs; a test runner only as the
program, or `npm test` / `npm run test`, `node --test`, `python -m pytest`. Change matching ignores the text a tool
writes into a file (`content`, `old_string`, `new_string`, `edits`) and matches only paths, commands, arguments and
prompts. Both rules were found on real logs during apply [Q3][Q15].

### Stages

Stage events come from tool inputs only: the `file_path` of `Write`/`Edit`/`MultiEdit` for the change's files and code
writes, `e2e-run.mjs` in a shell command, the Skill names `openspec-verify-change` and `openspec-archive-change`, an
`Agent` call of type `change-verifier`, and `openspec archive` in a shell command [Q16]. Stages are walked in the
fixed order; a stage starts at its first event after the start of the stage before it [Q16]. Time and tokens go to a
stage by the timestamp of the model call or of the interval's start [Q6].

### Waste

- Repeated read: key = path + offset + limit; reset by a write tool on that path [Q7].
- Repeated test run: key = trimmed command text; reset by any write tool call [Q7].
- Context growth after a tool result = context of the next model call minus that of the call before the tool call
  [Q7][Q17].
- Timed out = a shell result with `is_error` whose text contains `timed out` [Q7].

### Result format

`profile.json` holds `format: 1`, `change`, `kitVersion`, `thresholds`, `sessions`, `elapsedMs`, `time` (per kind),
`stages`, `tokens`, `subagents`, `hooks`, `tests`, `waste`, `top`, `unrecognised`. `compare` reads only `format: 1` and
builds its rows from `time`, `stages`, `tokens`, `subagents.length`, `waste` and `hooks` [Q8][Q14].

### Documentation

`CLAUDE.md` names the folder in its layout line, `CONTRIBUTING.md` gets a section "Profiling a change" with the two
commands and a note to profile a feature before and after a release, and `docs/decisions.md` gets a row [Q2][D1].
`docs/how-it-works.md` is not changed, because no kit file changes [Q11].

## Risks / Trade-offs

- [The log format changes in a Claude Code update] → unknown records are counted and shown; the parser reads fields
  defensively and a new field never fails a run [D1].
- [A shell command that writes files does not reset a repeated read or test run] → the report may count a few false
  repeats; the examples let a maintainer check them [Q7].
- [Two sessions at the same time are added up] → the elapsed time is effort, not calendar time; the report lists each
  session's part so the calendar span is visible [Q12].

- [Parallel tool calls of one model call share one context growth; each of them is listed with the whole growth]
  → the context-growth list can show one growth several times; its examples name the calls so a maintainer sees it
  [Q7].

- [A session that runs the profiler with `--change X` counts as a session of X, because the argument names the
  change] → profile from a session that does not work on the profiled change; the report's session list shows such
  a session [Q3].

## Assumptions & Open Questions

- The model time of a call starts at the record before its first record; time the client spends before it sends the
  request counts as model [assumption].
