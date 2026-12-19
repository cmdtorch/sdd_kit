# Proposal

## Why

A feature built with the kit can take three hours of which only one is useful work; the rest is waiting, reruns and
tokens spent on context a small task does not need, and nobody can see where [desc]. Every kit release since 0.6.1
aimed at speed, but none was measured against the one before, and the measuring scripts of 2026-11-26 were deleted
[D1]. A profiler of the session logs gives each kit version a measured baseline before the QA schemas are removed and
the kit is cleaned up [D1][Q11].

## What Changes

- A maintainers' tool in the kit's repository, outside the installed kit: it is never copied into a project [Q2][D1].
- It reads the Claude Code session logs of one change (found by the change's name), or the session files named on the
  command line, subagent logs included [Q3].
- It splits the elapsed time into the model writing, tools running (test and E2E runs apart), subagents running,
  hooks running, failed API requests and retries, waiting for a human, and breaks [Q4]; a pause before a human reply
  longer than 30 minutes is a break, changeable by an option, and the report names the threshold [Q5].
- It splits the change into stages by the first write of the change's files: questions, specs, tasks, apply, E2E,
  verify, archive [Q6][Q16], with the time and the tokens of each stage.
- It counts tokens by kind (fresh input, cache read, cache write, output), per stage and per subagent, without money
  [Q10].
- It looks for waste: repeated reads of an unchanged file, repeated test runs without a code change, failed tool calls,
  commands cut by the 10-minute limit, hooks that blocked a call or kept a turn going, a subagent with a small result
  and a large starting context, long turns with almost no output, and large context growth from one tool result [Q7].
- It writes a Markdown report and a JSON result, and a second command compares two JSON results [Q8].
- A report holds only numbers, tool names, file paths, subagent descriptions and the start of each command, with
  values that look like secrets masked [Q9].
- Out of scope: the test bench with a fixed project, the removal of the QA schemas and the cleanup of the kit; they
  are later changes [Q11][D1].

## Capabilities

### New Capabilities
- `profiler/session-report`: reading the session logs of a change and reporting its time, tokens, stages, subagents and waste, as Markdown and JSON [Q3][Q4][Q5][Q6][Q7][Q8][Q9][Q10].
- `profiler/comparison`: comparing two JSON results, for example two kit versions on the same kind of feature [Q8][D1].

### Modified Capabilities

None.

## Impact

- New folder `profiler/` at the repository root with a command-line script and its library, in plain Node.js without
  dependencies, like the rest of the repository's tooling [Q2].
- New tests in `tests/` that build synthetic session logs with a helper in `tests/helpers/`; `CLAUDE.md` and `CONTRIBUTING.md` name the tool
  [Q2].
- No file of `kit/` or `installer/` changes, so projects and `docs/how-it-works.md` are not affected [Q2][Q11].

The defaults and thresholds (logs folder, 120-character commands, the waste thresholds, ten examples and ten places
per list) are settled by an answer and fixed in the tool [Q17].

## Assumptions & Open Questions

- The format of the session logs is not documented and changes between Claude Code versions; the report states the
  share of records it did not recognise [assumption].
- Where kinds of time overlap in one session, one kind wins in the order subagents, E2E runs, test runs, hooks, tools,
  API retries, model, waiting for a human, break; two sessions at the same time are added up, not merged
  [assumption].
- The secrets masked in commands are a fixed list of patterns: `Bearer` and `Authorization:` values, options and
  variables named like a token, secret, password or key, passwords in URLs, and common key prefixes such as `sk-` and
  `ghp_` [assumption].
- A repeated test run is the same command text with no file write between the runs; only the `Write`, `Edit`,
  `MultiEdit` and `NotebookEdit` tools count as a write, not a shell command; a repeated read is the same file and
  range, and its cost is the context growth after it [assumption].
- Subagent records count for the test runs, the waste, the top lists, the hooks and the tokens, while the kinds of
  time are counted on the main session only [assumption].
- A stage event that comes before the stage before it starts no stage [assumption].
- The tokens of a tool call are the context growth it caused; the token top list holds subagents and tool calls
  [assumption].
- A session given as a file without a change name has no stages and no change name in its result [assumption].
