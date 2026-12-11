# Design

## Context

The kit is Node ESM without npm dependencies (decision R8), installed into a project as `openspec/` and `.claude/`
and wired through Claude Code hooks registered in `.claude/settings.json` [D1]. `clarifications.md` is parsed by
`openspec/tooling/lib/clarifications.mjs`, which already reads both round formats and gives each question its
number, round, title, options, answer and answer line [Q3]. Hooks share `lib/hook-io.mjs` and fail open; session
state lives in the system temporary folder (`lib/session-state.mjs`), never in a change [D1]. The Hub website does
not exist yet; this change writes the contract it will implement and the kit side that calls it [Q2][desc].

## Goals / Non-Goals

**Goals:**

- The kit module of the brief: contract, parser output for the Hub, upload, pull with conflict detection, hooks and
  a local MCP server, all inert unless `SDD_HUB_URL` and `SDD_HUB_TOKEN` are set [Q2][D1].
- Tests that run the kit against a fake Hub (a `node:http` server started by the test), so the suite needs no
  network and no real Hub [Q2].

**Non-Goals:**

- The Hub website, its login, storage, link pages and notifications [Q2][D1].
- Choosing questions for the client or creating links from the kit [D1].

## Decisions

### 1. Files

| File (installed path) | Role |
|---|---|
| `openspec/tooling/lib/hub-client.mjs` | configuration from the environment, HTTP requests with timeout, headers, error mapping, the API version [D1] |
| `openspec/tooling/lib/hub-sync.mjs` | the upload manifest, parsed questions, the local upload record, upload, status, address, pending answers, archive mark [D1] |
| `openspec/tooling/lib/hub-pull.mjs` | formatting a client answer in the kit syntax, the question-text check, the three-way rule, writing `[Answer]:` lines, summary reset, settle [D1] |
| `openspec/tooling/bin/hub.mjs` | the command line: `upload`, `url`, `status`, `pull`, `settle`, `pending` (`--change`, `--question`, `--keep repository\|client`, `--json`) [D1] |
| `openspec/tooling/bin/hub-mcp.mjs` | the stdio MCP server; calls the same library functions as `hub.mjs` [D1] |
| `openspec/tooling/hooks/hub-upload.mjs` | Stop: upload the changed changes and resend archive marks; PostToolUse Bash: the archive mark [D1] |
| `openspec/tooling/hooks/hub-answers.mjs` | SessionStart and UserPromptSubmit: unpulled answers and saved notices [D1] |
| `openspec/protocols/hub.md` | the agent's rules for the Hub [D1] |
| `docs/hub-api.md` (kit repository only) | the HTTP API contract [D1] |

The MCP server imports the library instead of starting `hub.mjs` as a child process: the brief's "runs the sync
script" is kept in substance (one code path for tools, commands and hooks) without a second process per call [D1].

### 2. Switch and configuration

`hubConfig()` returns `null` unless both variables are non-empty after trimming; a value still holding a literal
`${` (an unexpanded reference) counts as empty. Every hook returns at once on `null`; every tool and command
answers `Hub is not configured: set SDD_HUB_URL and SDD_HUB_TOKEN` [D1][Q9].

### 3. HTTP contract (written out in `docs/hub-api.md`)

Every request: `Authorization: Bearer <token>`, `X-SDD-Hub-API: 1`, JSON bodies except file contents. The project
is the token's project; change names are path segments [D1].

| Method and path | Body / answer |
|---|---|
| `POST /api/v1/changes/{change}/upload` | `{branch, schema, kitVersion, files: [{path, sha256, size}], questions: [...]}` → `{url, missing: [sha256]}`; the file list replaces the previous one [D1] |
| `PUT /api/v1/blobs/{sha256}` | raw bytes → `204`; `413` when too large [D1] |
| `GET /api/v1/changes/{change}` | `{url, archived, links: [{label, open, questions: [n], answered: [n]}]}` [D1] |
| `GET /api/v1/answers/pending` | `{changes: [{change, questions: [{number, answerId}]}]}` [D1] |
| `GET /api/v1/changes/{change}/answers?pending=1` | `{answers: [{question, answerId, choice: {letters, other, note}, asked: {text, options: [{letter, text}]}, synced}]}` [D1] |
| `POST /api/v1/changes/{change}/answers/pulled` | `{items: [{question, answerId, synced}]}` → `204` [D1] |
| `POST /api/v1/changes/{change}/archive` | → `204` [D1] |

- A parsed question: `{number, round, text, why, multiple, options: [{letter, text}], recommended, answer,
  followUpOf}`; `multiple` is true when the question text holds `(select all that apply)`. The text is the file's,
  unchanged [D1].
- The Hub keeps `synced` per question: the repository answer of the latest upload when the question is put on a
  link, then the value each pull reports. It refuses a question already on another open link (`409`), so an answers
  response holds one answer per question [Q7][D1].
- Errors: `401` token rejected; `404` unknown change; `413` file too large; `426` with `{minApiVersion}` when the
  kit is too old; anything else is "other error" [D1].

### 4. Upload

- The candidates are the active changes on `clarify`, `clarify-ai-qa` or `clarify-qa` with `clarifications.md`
  (`isClarifyFamily`) [Q3].
- The manifest is every regular file under the change folder, recursively, with its SHA-256 and size; symlinks are
  skipped. The manifest's own hash decides whether a change differs from the last successful upload [Q5].
- The local upload record is `<tmp>/sdd-kit-hub/<key of the canonical project root>.json`: per change the manifest
  hash of the last successful upload, refused blobs (hash → path), the pending archive marks, and per session the
  notice kinds already shown, saved notices and the questions announced as unsettled. One record per working copy,
  so two worktrees upload independently; a lost record only costs one more upload [Q4].
- An upload sends the manifest, then `PUT`s the missing blobs one by one while the time budget lasts; the record is
  updated only when no blob is missing (refused ones aside), so an interrupted upload resumes on the next turn
  without sending finished blobs again [Q5][Q10].

### 5. Hooks and time limits

| Hook | Event | Budget |
|---|---|---|
| `hub-upload.mjs` | Stop | 3 s per request, 10 s in all; registered with a 15 s hook timeout [D1] |
| `hub-upload.mjs` | PostToolUse `Bash` | the archive mark after a successful `openspec archive` (same success test as `e2e-prune-reminder`: active folder gone, archive folder present); a failed mark is queued [D1] |
| `hub-answers.mjs` | SessionStart, UserPromptSubmit | one `GET /answers/pending`, 3 s; registered with a 5 s hook timeout [D1] |

- The Stop hook never blocks the stop and runs beside `planning-continue`. A Stop hook cannot hand the agent
  context, so its notices are saved in the record and delivered by `hub-answers.mjs` with the next prompt, and
  shown to the developer as a `systemMessage` at once [Q10][D1].
- A notice kind (`unreachable`, `token`, `too-old`, `too-large:<path>`, `other`) is shown once per session [D1].
- `hub-answers.mjs` drops changes that have no active folder here and questions announced as unsettled in this
  session with the same `answerId`; the notice names each change and its questions and points to `hub_pull` and
  `openspec/protocols/hub.md` [D1].
- Tools and commands wait up to 60 s per request and report errors as tool errors; they never retry [D1].

### 6. Pull

For each pending answer, in order [Q6][Q11][D1]:

1. The question is missing from the file → `missing` [D1].
2. Several answers for the same question → `conflict` (several answers) [Q7].
3. The question line or an option line differs from `asked` (spaces at the ends ignored) → `conflict` (text
   changed), with both texts [Q11].
4. A letter is not an option of the question, or several letters on a question without `multiple` → `invalid` [D1].
5. Format the value: letters joined by `, `; `X — <other>` for Other; ` — <note>` after a choice; line breaks
   become spaces; then ` (client)` [Q6].
6. Compare, ignoring spaces at the ends and a trailing ` (client)`: repository answer blank or equal to `synced` →
   write; equal to the client value → keep, mark pulled; otherwise → `conflict` with both values [D1].

Writing replaces the `[Answer]:` line and the continuation lines `readAnswer` reads with one line. On a change that
keeps the summary confirmation (`!usesNewPlanning` on a clarify-family schema), a write that changes a non-blank
answer in a round whose summary answer is `Looks correct` blanks that summary's `[Answer]:`. The written and kept
questions are marked pulled in one request with `synced` = the value now in the file. The result lists `written`,
`unchanged`, `conflicts`, `invalid`, `missing`; it holds answer values and, for a text change, the question texts,
never whole files. The pull ends with an upload of the change so the Hub mirrors the file at once [Q8].

`settle --keep repository` marks the answer pulled with `synced` = the repository answer; `--keep client` writes
the client value (steps 4–5, no three-way check) and marks it pulled [D1].

The pull writes through the file system, not through Write or Edit, so `answers-gate` and `artifact-feedback` do
not see it; `answers-lock.json` still catches a changed answer at the next artifact write, as the specs require
[Q8].

### 7. MCP server

- Newline-delimited JSON-RPC 2.0 on stdin/stdout; `initialize` (answers the client's protocol version),
  `notifications/initialized`, `ping`, `tools/list`, `tools/call`; logs only on stderr [Q9].
- Tools: `hub_upload`, `hub_url`, `hub_status`, `hub_pull`, `hub_settle` (`change`; `hub_settle` also `question`
  and `keep`). Results are short text; failures set `isError` [D1].
- `.mcp.json` entry, merged by the installer:
  `"sdd-hub": {"command": "node", "args": ["${CLAUDE_PROJECT_DIR:-.}/openspec/tooling/bin/hub-mcp.mjs"],
  "env": {"SDD_HUB_URL": "${SDD_HUB_URL:-}", "SDD_HUB_TOKEN": "${SDD_HUB_TOKEN:-}"}}`. Claude Code expands the
  references, so the token stays in the environment and never in the file [Q9][D1].

### 8. Installer, doctor, agent rules and docs

- `installer/lib/mcp-config.mjs` merges and removes the `sdd-hub` entry like `settings-merge.mjs` does for hooks;
  invalid JSON stops install and update before any write; uninstall removes the file when only `sdd-hub` was in it
  and the kit created it [Q9].
- Doctor: a `hub` line: `off` without the variables; with them a reachability check of
  `GET /api/v1/answers/pending` (warning on failure); a warning when `.mcp.json` lacks `sdd-hub` [Q9].
- `kit/config-fragment.yaml` gets one line pointing to `openspec/protocols/hub.md` when `SDD_HUB_URL` is set; the
  protocol holds the agent's rules of the `hub/tools` spec and the pull follow-up (analysis, follow-ups, planning
  as after the developer's answers) [Q8][D1].
- The kit version becomes 0.10.0; `docs/how-it-works.md`, `docs/guide/`, `docs/decisions.md`, the CHANGELOG and
  the documentation site describe the module [D1].

## Risks / Trade-offs

- Every developer message waits up to 3 s when the Hub is slow; the per-session notice keeps it quiet, not fast
  [Q10][D1].
- A Stop hook cannot talk to the agent, so an upload failure reaches it one message late [Q10].
- The fake Hub in the tests follows `docs/hub-api.md`; the real Hub can still drift from it until it is built
  against the same document [Q2].

## Assumptions & Open Questions

- [assumption] The MCP server imports the library instead of spawning `hub.mjs`; behaviour is the same.
- [assumption] The pull ends with an upload of the change, so the Hub shows the written answers at once.
- [assumption] A Stop hook's notices reach the agent with the next prompt and the developer at once as a system
  message.
- [assumption] The config fragment line names the Hub protocol; the agent reads it only when the module is on.
