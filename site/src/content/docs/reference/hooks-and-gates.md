---
title: Hooks and gates
description: What blocks the next artifact and the archive, and why.
---

The kit's rules are held by Claude Code hooks, registered in `.claude/settings.json`. These are the ones you
will meet.

| Hook | When | What it does |
|---|---|---|
| schema starter | a change is created without a schema | stops the agent, which then asks you the depth level |
| answers gate | before an artifact is written | **blocks** the proposal, specs, design and verification plan while their question round has a blank answer |
| planning continue | the agent tries to end its turn during planning | sends it on to the next artifact |
| boundary guard | before a shell command | **asks you** before commands that act outside the project: `sudo`, global installs, `kill`, stopping containers |
| test-run guard | before a shell command | keeps a long full test suite in the background and out of implementation subagents |
| archive gate | before the archive | **blocks** the archive until the change is complete |
| pruning reminder | after a successful archive | tells the agent to prune the archived change's E2E tests; never blocks |
| Hub upload | the agent ends its turn, with the Hub on | uploads the changes whose files or client language changed to the Hub, with the saved translations, and marks archived changes there; never blocks and never writes a file |
| Hub answers | session start and each message, with the Hub on | tells the agent which changes have client answers not pulled yet and, with your message, which questions have no translation into the client's language; never blocks and never writes a file |

The test-run guard judges only the full-suite command of `openspec/test-commands.md`. The other test-run rules
(output in a log file, a subagent's foreground runs with a 10-minute limit, the quick check) are rules the agent
reads, not hooks.

The two Hub hooks do nothing unless `SDD_HUB_URL` and `SDD_HUB_TOKEN` are set. A Hub that is down or slow costs
a few seconds and one line of notice per session. The translation notice comes only when `SDD_HUB_CLIENT_LANGUAGE`
is `az`, `ru` or `en`, and names each question once per session, unless the question changed since.

## What the archive gate needs

- every task is done;
- every kit check passes: answers, grounding, specs, traceability;
- every scenario planned as `unit` or `integration` has a test that carries its marker;
- the test review is `READY`, or a human decision is recorded;
- the implementation report `apply-report.md` passes its check.
