## Why

A review of PR #19–#21 found three bugs that matter before the next step of the plan (profiling features on 0.13):
after `sdd-kit update` from a project whose default schema was `clarify-qa` or `clarify-ai-qa`, `openspec new change`
fails because the default names a schema that no longer exists; the profiler drops a subagent started by the last
tool call that names the change; and it counts a session twice when the same session file lies in two project folders.

## What Changes

- `sdd-kit install` and `update` replace a default schema that the kit removed (`clarify-qa`, `clarify-ai-qa`) with
  `clarify` in `openspec/config.yaml`, with a warning that names the old value. The misleading warning "it is not
  spec-driven" is no longer given for these values.
- Profiler: the last span of the change in a session ends when the last call that names the change ends (its
  result), not when it starts. A subagent that this call starts, and the model calls and test runs inside that
  call, now count.
- Profiler: session files with the same session id (one session found in two project folders) are read as one
  session; a record found in both files counts once. Subagents of both copies are joined by subagent id.
- Patch release 0.13.1 (CHANGELOG). Not Breaking.

## Clarifications

- **UI mockups:** none. The change has no UI. (Maintainer decision; the owner delegated all decisions.)
- **Default schema fix scope:** only the removed schemas are replaced; any other non-kit default (for example a
  project's own schema) is kept with the existing warning.
- **Duplicate records:** a record is the same when its `uuid` is the same; a record without `uuid` is the same when
  its JSON text is the same.
- **Left out (found by the review, judged minor):** heredoc parser edge cases in `test-run-guard` (`$((1<<2))`, an
  apostrophe in a `#` comment, CRLF), reruns after edits made in a subagent log, permission waits counted as tools,
  the doctor warning for a change on a removed schema merged later, and the docs step for a change already in apply.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `kit/openspec-cli`: the default schema is reset from a removed schema on install and update.
- `profiler/session-report`: the end of the last span of the change; one session in two files.

## Impact

- `installer/sdd-kit.mjs` (config plan), `tests/installer.test.mjs`.
- `profiler/lib/change.mjs` (span end), `profiler/profile.mjs` (session merge), `profiler/lib/logs.mjs` if needed,
  profiler tests.
- `docs/how-it-works.md` where it describes the default schema, `CHANGELOG.md`, versions in `package.json` and
  `kit/openspec/tooling/kit.json`.
