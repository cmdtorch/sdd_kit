# Proposal

## Why

Many clarifying questions can only be answered by the client. Today the developer copies them into a messenger,
waits, and copies the answers back by hand: it is slow, answers get lost in the chat, and long questions with
options read badly there [D1]. A website, the Hub, will let the client answer by one link; this change builds
everything the kit needs for it, so that the Hub itself can be built next in its own repository [desc][Q2].

## What Changes

- An optional Hub module in the kit, off unless the two environment variables `SDD_HUB_URL` and `SDD_HUB_TOKEN`
  are set; with either missing every part of it does nothing [D1].
- A written, versioned contract of the HTTP API between the kit and the Hub, kept in the kit repository; the Hub
  website is not part of this change [Q2].
- A parser and a sync script: every active change that has a `clarifications.md`, on any schema of the clarify
  family and with any kit stamp, is uploaded with all files of its folder, `sources/` with PDFs and screenshots
  included, and with its questions parsed by the kit [Q3][Q5][D1].
- An upload hook: at the end of the agent's turn the changes whose files changed are uploaded automatically, with
  no opt-in per change; the hook waits for the Hub with a short timeout [Q4][Q10][D1].
- A new-answers hook: at session start and before each developer message it asks the Hub whether unpulled client
  answers exist and tells the agent which changes have them [D1].
- A local MCP server shipped with the kit: tools to upload a change, get its Hub address, read its status and pull
  its answers; they return short results, never file bodies [D1].
- The pull: client answers are written into the `[Answer]:` tags, marked with ` (client)`, with three-way
  conflict detection against the last synced value; after the pull the agent analyses the answers and goes on
  as with answers the developer gave [Q6][Q8][D1].
- Archiving a change marks it archived in the Hub [D1].
- Hooks never block the agent and never write into `clarifications.md`; a Hub that is down or slow costs a short
  timeout and one line of notice [D1].

## Capabilities

### New Capabilities

- `hub/api-contract`: the versioned HTTP API between the kit and the Hub, its authentication, the kit's API
  version on every call and the error when the kit is too old [Q2][D1].
- `hub/upload`: which changes and files are uploaded, the parsed questions sent with them, the upload hook and
  the archive mark [Q3][Q4][Q5][D1].
- `hub/answers`: the new-answers hook, the pull into `clarifications.md`, the ` (client)` mark, the three-way
  conflict rule and what the agent does after a pull [Q6][Q8][D1].
- `hub/tools`: the local MCP server and its tools, and the module switch by the two environment variables [D1].

### Modified Capabilities

None.

## Impact

- New files in `kit/openspec/tooling/` (a Hub library, the sync script, two hooks, the MCP server) and their
  registration in `kit/claude-settings.fragment.json` [D1].
- The MCP server must be registered for Claude Code at the project level, which the installer does not manage
  today; the installer, `doctor` and uninstall change accordingly [D1].
- The kit stays without npm dependencies (decision R8), so the MCP server speaks the protocol itself [D1].
- `openspec/protocols/` gains the pull rules the agent follows; `docs/how-it-works.md`, the guide and the
  documentation site describe the module [D1].
- One question may be in only one open link at a time; the Hub enforces it, so a pull gets at most one client
  answer per question [Q7].

## Assumptions & Open Questions

- [assumption] The Hub knows the project from the token, since a token belongs to one project; the kit sends the
  change name and the branch for reference, not a project name.
- [assumption] On changes stamped 0.6.0 or later there is no summary confirmation; a pulled answer that changes
  an answer already used by an artifact is handled by the existing changed-answer rule (`answers-lock.json`),
  not by resetting a confirmation. Older changes keep the confirmation reset.
- [assumption] The upload runs at every end of an agent turn and uploads each qualifying change whose files differ
  from the last successful upload from this machine; there is no separate upload after each edit, so the
  developer's hand edits and the pull's writes are uploaded the same way.
- [assumption] A hook waits at most 3 seconds for one Hub request and 10 seconds in all; a failure of one kind
  (unreachable, token rejected, kit too old, other) is shown to the agent at most once per session.
- [assumption] A first upload too large for one turn goes on in the following turns: files the Hub already holds
  are not sent again. A file the Hub refuses as too large is named in one notice; the others are uploaded.
- [assumption] An archive mark the Hub did not take is kept on the machine and sent again at the next end of a turn.
- [assumption] When two worktrees of one change upload different files, the Hub shows the later upload.
- [assumption] The API version header is `X-SDD-Hub-API`, starting at `1`; the contract lives in `docs/hub-api.md`.
- [assumption] The three-way comparison ignores spaces at the ends and a trailing ` (client)`; the question line and
  the option lines are what a client answered, not the `Why this is asked:` or `Recommended:` lines.
- [assumption] The address tool uploads a change that was never uploaded before it answers.
- [assumption] A tool waits at most 60 seconds for one Hub request.
- [assumption] A question the pull did not write (conflict, invalid answer, missing question) is announced once per
  session until its client answer changes, and the developer settles it by keeping the repository answer or taking
  the client's; line breaks in client text become spaces.
- [assumption] The record of the last upload is kept per working copy, so two worktrees on one machine upload
  independently.
- [assumption] The notice of new answers leaves out changes archived in the repository.
- [assumption] A pulled answer whose letter is not an option of its question is not written and stays unpulled.
- [assumption] A conflict is settled through a tool that keeps the repository answer or takes the client's, so it
  is not reported again.
- [assumption] The Hub's login, stack, link behaviour on archive and the client name prompt are decided in the
  Hub repository; the kit's contract does not depend on them.
