# Tasks

All kit edits go into `kit/` (never the installed copy `openspec/` or `.claude/`); tests into `tests/`. Every
test carries its scenario marker. The scenarios of each task are those named, all listed in `verification-plan.md`.
No test uses the network: every Hub is the fake of `tests/helpers/fake-hub.mjs`.

## 1. Contract, Hub client and version

Depends on: none
Area: docs/hub-api.md, kit/openspec/tooling/lib/hub-client.mjs, tests/helpers/fake-hub.mjs, tests/hub-client.test.mjs, package.json, kit/openspec/tooling/kit.json, CHANGELOG.md, site/src/content/docs/start/install.md, docs/how-it-works.md
Shared: none

- [x] 1.1 Set the kit version to 0.10.0 in `package.json`, `kit/openspec/tooling/kit.json` and the install commands of the site's Install page, with a `CHANGELOG.md` entry under `## Unreleased`; verify the release and site-sync tests pass
- [x] 1.2 Write `docs/hub-api.md` from design §3 (every endpoint, bodies, `synced`, the one-open-link rule, errors, `X-SDD-Hub-API`) and `tests/helpers/fake-hub.mjs` (a `node:http` Hub on a free port that records requests, answers per test, can delay or refuse); verify the helper starts and stops in a smoke test
- [x] 1.3 Write failing tests in `tests/hub-client.test.mjs` for `hub/api-contract` "Request headers", "Token kept out of messages", "Hub requires a newer API" and "Contract names every call the kit makes" (every path the client builds appears in `docs/hub-api.md`); verify they fail
- [x] 1.4 Write `lib/hub-client.mjs` (design §2–§3: `hubConfig`, requests with a per-request timeout and the `SDD_HUB_TIME_SCALE` test setting, error kinds `unreachable` / `token` / `too-old` / `too-large` / `not-found` / `other`, no retry, the token never in a message); verify the tests of 1.3 pass
- [x] 1.5 Describe `lib/hub-client.mjs` in `docs/how-it-works.md`; verify the kit-file mention test passes

## 2. Upload, address and status

Depends on: 1
Area: kit/openspec/tooling/lib/hub-sync.mjs, kit/openspec/tooling/bin/hub.mjs, tests/hub-upload.test.mjs, docs/how-it-works.md
Shared: none

- [x] 2.1 Write failing tests in `tests/hub-upload.test.mjs` (library and `hub.mjs` run as a process) for `hub/upload` "Which changes are uploaded" and "What an upload holds" (all their scenarios), `hub/api-contract` "Same change from two worktrees", and `hub/tools` "Address of a change", "Address of a change never uploaded", "Status of a change", "Status without links", "Status with a closed link", "Change without clarifications" and "Unknown change"; verify they fail
- [x] 2.2 Write `lib/hub-sync.mjs` (design §4: candidates, manifest, parsed questions with `multiple`, the local upload record per working copy, upload with missing blobs and the time budget, refused blobs, status, address that uploads first) and the `upload`, `url`, `status` commands of `bin/hub.mjs`; verify the tests of 2.1 pass
- [x] 2.3 Describe `lib/hub-sync.mjs` and `bin/hub.mjs` in `docs/how-it-works.md`; verify the kit-file mention test passes

## 3. Pull and settle

Depends on: 2
Area: kit/openspec/tooling/lib/hub-pull.mjs, kit/openspec/tooling/bin/hub.mjs, tests/hub-pull.test.mjs, docs/how-it-works.md
Shared: none

- [x] 3.1 Write failing tests in `tests/hub-pull.test.mjs` for `hub/answers` "The pull writes client answers into clarifications.md", "Three-way conflict detection", "A question changed after the client answered is a conflict", "The developer settles a question the pull did not write" and "Rounds and confirmations after a pull" (all their scenarios, the answers-gate block run as a process for "Pulled answer differs from what an artifact was written from"), `hub/api-contract` "Two answers for one question", and `hub/tools` "Pull from a terminal" and "No file content in results"; verify they fail
- [x] 3.2 Write `lib/hub-pull.mjs` (design §6: the check order, formatting, the three-way rule ignoring ` (client)`, writing the answer line and its continuation lines, the summary reset on changes that keep the confirmation, marking pulled, the upload after the pull, settle) and the `pull`, `settle`, `pending` commands of `bin/hub.mjs`; verify the tests of 3.1 pass
- [x] 3.3 Describe `lib/hub-pull.mjs` and the new commands in `docs/how-it-works.md`; verify the kit-file mention test passes

## 4. Hooks

Depends on: 3
Area: kit/openspec/tooling/hooks/hub-upload.mjs, kit/openspec/tooling/hooks/hub-answers.mjs, kit/claude-settings.fragment.json, kit/openspec/tooling/bin/doctor.mjs, tests/hub-hooks.test.mjs, docs/how-it-works.md
Shared: settings

- [x] 4.1 Write failing tests in `tests/hub-hooks.test.mjs`, running each hook as a process with a prepared input, for `hub/upload` "The upload hook" and "Archived changes are marked in the Hub", `hub/answers` "The agent is told about new client answers" and "An unsettled question is announced once per session", and `hub/api-contract` "Neither variable set", "Hub unreachable at the end of a turn", "Hub slower than the timeout" and "Repeated failure in one session"; verify they fail
- [x] 4.2 Write `hooks/hub-upload.mjs` (Stop: changed changes and queued archive marks within 3 s per request and 10 s in all, notices saved for the next prompt and shown as a `systemMessage`; PostToolUse Bash: the archive mark after a successful archive) and `hooks/hub-answers.mjs` (SessionStart, UserPromptSubmit: pending answers of active changes, saved notices, once per session) per design §5; verify the tests of 4.1 pass
- [x] 4.3 Register both hooks in `kit/claude-settings.fragment.json` (Stop and PostToolUse `Bash` with a 15 s timeout, SessionStart and UserPromptSubmit with 5 s) and add them to the hook list of `doctor`; verify the present settings-merge, doctor and hooks tests pass
- [x] 4.4 Describe both hooks in the hook table of `docs/how-it-works.md`; verify the kit-file mention test passes

## 5. MCP server, installer and doctor

Depends on: 3
Area: kit/openspec/tooling/bin/hub-mcp.mjs, installer/lib/mcp-config.mjs, installer/sdd-kit.mjs, kit/openspec/tooling/bin/doctor.mjs, tests/hub-mcp.test.mjs, tests/installer.test.mjs, tests/doctor.test.mjs, docs/how-it-works.md, docs/guide/install.md
Shared: settings

- [x] 5.1 Write failing tests in `tests/hub-mcp.test.mjs` (the server started as a child process, JSON-RPC over stdio) for `hub/tools` "Tools listed without the variables", `hub/api-contract` "Only the address set", "Tool waits longer than a hook" and "Tool call while the Hub is down", and in `tests/installer.test.mjs` / `tests/doctor.test.mjs` for `hub/tools` "Project with its own MCP servers", "Uninstall", "Update restores a removed entry", "Invalid .mcp.json", "Doctor without the entry" and "Project without .mcp.json"; verify they fail
- [x] 5.2 Write `bin/hub-mcp.mjs` (design §7: `initialize`, `notifications/initialized`, `ping`, `tools/list`, `tools/call` with `hub_upload`, `hub_url`, `hub_status`, `hub_pull`, `hub_settle`; 60 s per request; logs on stderr); verify the server tests of 5.1 pass
- [x] 5.3 Write `installer/lib/mcp-config.mjs` and use it in install, update, status and uninstall of `installer/sdd-kit.mjs` (the `sdd-hub` entry of design §7, invalid JSON stops before any write, the file removed when the kit created it and only `sdd-hub` is left); add the `hub` and `.mcp.json` lines to `doctor`; verify the installer and doctor tests of 5.1 and the present installer and doctor tests pass
- [x] 5.4 Describe the server, the installer part and the doctor lines in `docs/how-it-works.md` and `docs/guide/install.md` (setting the two variables, the approval prompt of Claude Code); verify the kit-file mention test passes

## 6. Agent rules and documentation

Depends on: 4, 5
Area: kit/openspec/protocols/hub.md, kit/config-fragment.yaml, tests/hub-protocol.test.mjs, docs/how-it-works.md, docs/decisions.md, docs/guide/workflow.md, site/src/content/docs/reference/hooks-and-gates.md, site/src/content/docs/reference/commands.md, site/src/content/docs/practices/answering-questions.md
Shared: none

- [x] 6.1 Write failing tests in `tests/hub-protocol.test.mjs` for `hub/tools` "Developer asks for the link" and the agent-rule part of `hub/answers` "Pull closes the Main round" (the protocol text holds each rule; the config fragment points to it); verify they fail
- [x] 6.2 Write `kit/openspec/protocols/hub.md` (the link request, pulling what a notice names, conflicts shown with both values and settled only by the developer, never choosing questions or creating links, no client answer written outside the pull, the analysis and planning after a pull) and its line in `kit/config-fragment.yaml`; verify the tests of 6.1 and the present config and lint tests pass
- [x] 6.3 Describe the module in `docs/how-it-works.md` (at a glance, protocols, what the kit does not do), add the decision to `docs/decisions.md`, and describe it in `docs/guide/workflow.md` and the site pages on hooks, commands and answering questions; verify the kit-file mention test and the site checks pass

## 7. Final checks

Depends on: 1, 2, 3, 4, 5, 6
Area: openspec/changes/hub-client-answers/
Shared: none

- [x] 7.1 Run the `test-reviewer` subagent and fix its blocker and major findings (`openspec/protocols/review-tests.md`); verify `reviews/test-review.md` is READY
- [x] 7.2 Run the full suite `npm test` and fix what fails; verify it passes
- [x] 7.3 Run `node openspec/tooling/checks/check-traceability.mjs --change hub-client-answers --markers`; verify it passes
- [x] 7.4 Write `apply-report.md` (`openspec/protocols/apply.md` §7); verify `check-apply-report` passes

## Workflow follow-up

- After the archive: refresh the installed copy between changes with `node installer/sdd-kit.mjs update --yes`.
- The Hub website is built next in its own repository against `docs/hub-api.md`.
