# Clarifications — session-profiler

Depth: medium
Answer mode: discussion

Every answer below is a maintainer decision: on 2026-12-19 the owner delegated the questions of this change to the
second maintainer and left ("сам отвечал на вопросы и дальше продвигал по workflow"). The owner reviews them in
this file afterwards.

## Sources

- [desc] Developer description: "Подготовить какой то слой чисто что бы тестить sdd kit. Давай что то такое написем что бы потом каждую версию sdd кит мы могли ооочень глобокой и четко тестить. Где зависает, на что тратит лишее время, где токенов уходит много и т.д. Что бы не было такого что у нас фича делается 3 часа, а из них на деле только 1 час полезные а остальные 2 часа застой не нужный. Или трата много тоенов просто потому что одну супер менльную задачу часто даем субагенту но загружая в нее много контекста и т.д."
- [D1] Agreed plan from the chat of 2026-12-19 — `sources/D1.md`

## Main round

### Q1. Are there UI mockups for this change? (UI mockups)
Why this is asked: screenshots switch on the UI inventory and the UI decisions of the plan.
- A. Yes
- B. No
- X. Other (please specify)

[Answer]: B

### Q2. Where does the profiler live and who runs it?
Why this is asked: this decides whether the profiler is a kit file installed into projects, with the rules for kit files, or a tool of the kit's maintainers.
- A. A maintainers' tool in the kit's repository, outside the installed kit; it reads logs that teams send or that exist on the maintainer's machine
- B. A kit command installed into every project
- C. A separate repository
- D. Not yet defined
- X. Other (please specify)

Recommended: A — `docs/goals.md` lists "dashboards and metric collection inside the kit" as a non-goal, and [D1] places it outside `kit/`.

[Answer]: A

### Q3. Which sessions does one report cover?
Why this is asked: this decides how the profiler finds its input and what one report compares.
- A. Every session of one change, found by the change's name in the session's file operations and commands, subagents included
- B. Every session in a time range
- C. Both: by change by default, or the session files named on the command line
- D. Not yet defined
- X. Other (please specify)

[Answer]: C

### Q4. Into which parts does the report split the elapsed time? (select all that apply)
Why this is asked: this decides the time categories of the report and of the comparison between kit versions.
- A. The model writing an answer
- B. Tools running, with test and E2E runs shown apart from other commands
- C. The developer answering or reading (waiting for a human)
- D. Hooks running
- E. Failed API requests and their retries
- F. Breaks when nobody works (a long pause before a human reply)
- G. Subagents running, with the main chat waiting for them
- H. None
- X. Other (please specify)

[Answer]: A, B, C, D, E, F, G

### Q5. How long must a pause before a human reply be to count as a break rather than waiting for the developer?
Why this is asked: this decides whether a night or a lunch inflates the "waiting for a human" time of a feature.
- A. Longer than 30 minutes
- B. Longer than 2 hours
- C. Never; every pause counts as waiting
- D. Not yet defined
- X. Other (please specify)

[Answer]: X — longer than 30 minutes by default, changeable by an option of the command; the report names the threshold it used

### Q6. How does the report split one change into stages?
Why this is asked: this decides where the time and the tokens of "questions", "planning", "apply", "E2E" and "verify" are counted.
- A. By the moments the change's files are first written: the clarifications, the proposal, the tasks, the first code edit, the first E2E run, the verify, the archive
- B. By the developer's commands only (`/openspec-apply-change` and the like)
- C. No stages, one total
- D. Not yet defined
- X. Other (please specify)

[Answer]: A

### Q7. Which kinds of waste does the report look for? (select all that apply)
Why this is asked: each kind is a separate check with its own threshold in the report.
- A. The same file read again without a change between the reads
- B. The same test command run again without a code change between the runs
- C. Failed tool calls
- D. Commands cut by the 10-minute tool limit
- E. Hooks that blocked a tool call or kept a turn going
- F. A subagent with a small result and a large starting context
- G. Long model turns with almost no output, and large context growth from a single tool result
- H. None
- X. Other (please specify)

[Answer]: A, B, C, D, E, F, G

### Q8. In which form does the profiler give its result?
Why this is asked: this decides whether two kit versions can be compared by a script, not only by eye.
- A. A readable Markdown report only
- B. A machine-readable JSON file only
- C. Both, plus a command that compares two JSON results and shows the differences
- D. Not yet defined
- X. Other (please specify)

[Answer]: C

### Q9. What may a report contain from the sessions?
Why this is asked: session logs hold client data and secrets; reports are shared between maintainers and teams.
- A. Only numbers, tool names, file paths, subagent descriptions and the start of each command (cut to a fixed length)
- B. Also the text of prompts and answers
- C. Not yet defined
- X. Other (please specify)

[Answer]: A — and a value that looks like a token or a password in a command is masked

### Q10. Does the report show money as well as tokens?
Why this is asked: this decides whether the profiler keeps a price table per model.
- A. Tokens only, by kind (fresh input, cache read, cache write, output)
- B. Tokens and an estimate in dollars from a price table
- C. Not yet defined
- X. Other (please specify)

[Answer]: A — prices change and differ per plan; tokens compare across kit versions without them

### Q11. What is in and out of scope of this change?
Why this is asked: [D1] names four steps; this decides which of them this change delivers.
- A. Only the profiler of existing session logs and the comparison of two results; the test bench with a fixed project, the removal of the QA schemas and the cleanup of the kit are later changes
- B. The profiler and the test bench together
- C. The profiler, the bench and the cleanup together
- D. Not yet defined
- X. Other (please specify)

Recommended: A — [D1] orders the steps profiler, QA removal, cleanup, bench, and the profiler's baseline is needed before the others.

[Answer]: A

## Technical round

### Q12. A session that works on this change and on another change too: what does the report count?
Why this is asked: this decides the scenario for shared sessions and whether two reports can count the same hour twice.
- A. The whole session, and the report names the other changes the session touched
- B. Only the part from the first to the last record that touches this change
- C. Not yet defined
- X. Other (please specify)

[Answer]: B — and the report names the other changes found in that part

### Q13. Where does the profiler write its result?
Why this is asked: this decides the command-line options in the specs and whether a run can overwrite an earlier result.
- A. The Markdown report to the standard output; with an output folder option also `report.md` and `profile.json` in that folder, which is created when missing and whose files are overwritten
- B. Always into a fixed folder of the repository
- C. Not yet defined
- X. Other (please specify)

[Answer]: A

### Q14. How does the comparison show a difference?
Why this is asked: this decides the scenarios of the comparison command.
- A. One row per metric with both values, the difference and the difference in percent; a metric that grew by more than 10 % is marked
- B. Only the metrics that changed
- C. Not yet defined
- X. Other (please specify)

[Answer]: A — and the comparison exits with a non-zero code only on unreadable input, never because a metric grew

### Q15. How is a test run or an E2E run recognised among the commands?
Why this is asked: this decides how the tool time is split and how repeated test runs are found.
- A. By the project's own test commands in `openspec/test-commands.md` of the project the session ran in, plus `e2e-run.mjs` for E2E, plus a fixed list of common test runners (`npm test`, `pytest`, `node --test`, `vitest`, `jest`, `playwright test`, `go test`, `cargo test`)
- B. Only by the fixed list of common runners
- C. Not yet defined
- X. Other (please specify)

[Answer]: X — by the fixed list of common runners plus `e2e-run.mjs` for E2E; the session's project may no longer exist on the maintainer's machine, so the profiler does not read it

### Q16. Which stages does the report show, and what starts each? (follow-up to Q6)
Why this is asked: the spec review found that the agreed plan lists the stages questions, specs, tasks, apply, E2E and verify, while the first draft merged specs and tasks; this decides the stage rows of the report and of the comparison.
- A. Questions (first write of the clarifications or the proposal), specs (first spec file), tasks (first write of the tasks), apply (first check-off in the tasks or first write outside the change's folder after the tasks exist), E2E (first E2E run), verify (first run of the verify step or its subagent), archive (the move into the archive)
- B. Questions, planning (specs and tasks together), apply, E2E, verify, archive
- C. Not yet defined
- X. Other (please specify)

Recommended: A — the agreed plan [D1] names specs and tasks as separate stages.

[Answer]: A

### Q17. Are these defaults right: logs folder `$CLAUDE_CONFIG_DIR/projects` or `~/.claude/projects`; commands cut to 120 characters; a small subagent task is under 2 000 output tokens with a starting context over 30 000 tokens; a slow model call is over 2 minutes with under 200 output tokens; large context growth is over 20 000 tokens from one tool result; ten examples per kind of waste and ten places in each top list? (follow-up to Q7 and Q9)
Why this is asked: the spec review found these values only in the proposal's assumptions; they decide what the report flags.
- A. Yes, all of them, fixed in the tool; only the logs folder and the break threshold have options
- B. Yes, and every threshold gets an option
- C. Not yet defined
- X. Other (please specify)

[Answer]: A — thresholds stay fixed so that two reports compare; a change of a threshold is a new format version
