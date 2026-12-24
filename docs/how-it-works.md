# How sdd-kit works — what it adds to OpenSpec

This page lists everything sdd-kit adds on top of a plain OpenSpec install, layer by layer, with the file that
implements each part. Read it to understand what this repository is; read [workflow.md](guide/workflow.md) to
learn how to use it.

Paths are given as they appear in a project after installation. In this repository the sources live under
`kit/`: `kit/openspec/…` is installed as `openspec/…`, `kit/claude/…` as `.claude/…`.

## At a glance

| Plain OpenSpec 1.15.0 | sdd-kit adds |
|---|---|
| `spec-driven` schema: proposal → specs → design → tasks → apply | `clarify` and `lean` schemas: question rounds before the artifacts, a verification plan, TDD tasks |
| `openspec new change` takes the project's default schema | a starter hook that makes the agent ask the depth level of the questions and create the change on `clarify` |
| `continue` writes one artifact and ends the turn | planning that goes on by itself (changes stamped 0.6.0 or later on `clarify` and `lean`): a `Stop` hook keeps the agent writing the next artifact until a human is needed; two rounds closed without a confirmation; recommendations; a digest after the specs |
| an artifact is "done" as soon as its file exists | checks that read the content: answers, sources, specs, traceability |
| rules are text the agent may or may not follow | Claude Code hooks that block an artifact or an archive until its rules hold |
| `propose` writes every artifact in one pass | a workflow profile without `propose`, so no question round is skipped |
| no link between spec scenarios and tests | scenario markers in tests, a verification level per scenario, a test reviewer |
| requirement sources are text | UI screenshots as sources: a UI inventory of every element and state, a decision for each, a scenario for each built one |
| no browser tests | an E2E stage after the implementation: Playwright tests of the scenarios that need E2E, run through a kit script that records the results, and a comparison of the built screens with the screenshots |
| `openspec archive --yes` archives with open tasks | an archive gate: tasks, checks, marked tests, a test review, a complete E2E stage and an implementation report |
| apply asks the developer whenever it likes, and does whatever unblocks it | autonomous apply: after planning the agent stops only on decisions that belong to a human, checks the environment before the first task, asks before commands outside the project, and hands manual checks to QA in one report instead of tasks |
| `openspec init` / `update` | an installer that merges into existing settings, keeps local edits and uninstalls cleanly |
| clarifying questions are answered in the chat or the file | an optional Hub module (on only when `SDD_HUB_URL` and `SDD_HUB_TOKEN` are set): changes with questions are uploaded to the Hub website at the end of each turn, the client answers there by one link, the agent is told of new answers and pulls them into `clarifications.md` (marked ` (client)`, with three-way conflict detection); with `SDD_HUB_CLIENT_LANGUAGE` set the agent also translates the questions and the client reads them in Azerbaijani, Russian or English; through a local MCP server and a command-line script |
| one repository, one `openspec/` | meta-repositories: a root with the kit and application clones in sub-folders, each with its own git, listed in `openspec/clones`; tests are found in the clones, every plan row, task group and report section names its repository |

The kit never runs the project's tests and knows no stack. The agent runs the project's own commands. The two
exceptions run the project's own commands through kit scripts: the E2E stage (Playwright tests in their own
folder, run through the kit's script so the archive can trust their results) and the start check at the
beginning of apply (`start-check.mjs` starts the application, requests one address and stops it again).

## 1. Schemas

OpenSpec lets a project define its own schemas. The kit ships two, `clarify` and `lean`, both forked from `spec-driven`: the upstream
instruction and template text is kept verbatim at the start, and a `KIT RULES` block is appended after it.

**`openspec/schemas/clarify/schema.yaml`**, the default for new changes:

```
clarifications → proposal → specs → design → verification-plan → tasks → apply
```

- New artifacts: `clarifications.md` (questions and answers) and `verification-plan.md` (how each scenario is
  proven). Apply requires `tasks` and `verification-plan`.
- KIT RULES per artifact:
  - proposal: written only after the Main round is confirmed; every statement cites a source; scope comes only
    from confirmed answers.
  - specs: Specs round first; no source tags in spec text; stable scenario names (they are test keys); then the
    `spec-reviewer` subagent.
  - design: Design round first; always written; grounded like the proposal.
  - tasks: every task group starts with its failing tests (TDD) and every test carries a scenario marker; the
    final group runs the test review, the change's own test files and the quality checks (no full-suite task), and
    the manual checks. Under each group heading the plan lines `Depends on:` / `Area:` / `Shared:` (with an
    example and the seven shared resources), at most 5 tasks and about 10 touched files per group, and the final
    group depends on every other group. No check reads the plan lines or the group size.
  - apply: tests first and seen failing; only the change's own test files run, each with the one-file command,
    never a folder or the full suite; requirement gaps go to an Apply round instead of guesses; at the end the test
    review and one run of the change's own test files and the quality checks; the full suite only when the
    developer asks for it, its duration said first, and its absence never blocks. On a change stamped 0.5.0 or
    later: follow `openspec/protocols/subagents.md`, every group before the final one to `task-implementer`, no
    code edits by the main agent, verify through `change-verifier` (the verify skill reads this instruction too).
  - The tasks and apply rules above are the same on both schemas.
  - Changes stamped 0.6.0 or later: the proposal, specs, design, verification-plan and tasks rules start with a
    pointer to `openspec/protocols/planning.md`, which applies where it differs; the clarifications rules list
    what changes there (`Depth: low|medium|high`, `Answer mode:`, `Recommended:`, no summary confirmation, no
    `/opsx:continue`); apply runs `check-answers` before the first task and each task group and starts no task
    while an answer changed.

**`openspec/schemas/lean/schema.yaml`**, for small and clear changes: proposal → specs → verification-plan →
tasks → apply. No question rounds; tests, markers and gates are the same. If the agent would have to guess
behaviour, it stops and suggests `clarify`. On changes stamped 0.6.0 or later its instructions point to
`openspec/protocols/planning.md` too (the automatic continuation, its stops, the mockups question in the chat, the
end of planning).

The kit schemas `clarify-ai-qa` and `clarify-qa` (a stage of Gherkin test cases) were removed in 0.12.0; `sdd-kit
update` stops while an open change still uses one, and install and update replace a default schema that names one
with `clarify` (section 8).

**Planning rules of 0.6.0, on `clarify` and `lean`.** A change stamped 0.6.0 or later on `clarify` or `lean`
(`usesNewPlanning` in `openspec/tooling/lib/project.mjs`, the one gate every hook and check asks; a pre-release
counts as its base version) follows `openspec/protocols/planning.md`. On `clarify` the rounds are Main (before the
proposal), Technical (before the specs; the specs' completeness and the design forks) and Apply; a round is closed
when it holds a question or `No questions.` and no blank answer; the design and the verification plan get no round
of their own. Earlier and unstamped changes keep the four rounds and the `Looks correct`
confirmation.

**Project files and the early start check of 0.7.0, on `clarify`.** A `clarify` change stamped 0.7.0 or later
(`usesTestCommands` in `openspec/tooling/lib/project.mjs`) gets one more planning step right after the Main round,
before the proposal (`planning.md` §14; the proposal instruction points to it): the agent drafts the missing
project files `openspec/project-tools` and `openspec/test-commands.md` from the project's instructions, shows both
in one message and writes them only from the developer's answer, then runs the start check when the instructions
name a start command and an address. The step is a protocol rule, not a gate: no hook or check forces it, and a
missing file never blocks the work. `lean` and earlier changes plan as before.

**UI mode, on both schemas.** A change whose `sources/ui/` holds a screenshot (PNG, JPG, WebP) is in UI mode
(`openspec/protocols/ui-inventory.md`). Without one, the agent first asks whether the change has mockups: the
first Main round question, marked `(UI mockups)` (on `lean`: in chat before the proposal); on "yes" it creates
`sources/ui/` and waits for `/opsx:continue` (on changes stamped 0.6.0 or later on `clarify` or `lean`: for the
developer's "done"); on "no" nothing changes. Each schema's instructions then add: the
UI inventory `ui-inventory.md` before the Main round questions (on `lean`: before the proposal, with the
decisions recorded by the agent and listed in the proposal); questions about the gaps between the screens and the
requirements; a scenario for every `in scope` or `mock` element; a `## Screens` table in the design; screen
names and screenshot links in UI tasks; opening the screenshots before building a screen.

**E2E stage, on both schemas.** The last step of apply, when the change needs E2E
(`openspec/protocols/e2e.md`): a web application in a monorepo, decided per change by a Main round question
(on `lean`: the agent asks before the first task). The agent writes the stage record `e2e.md` (mode
`real backend`, `stubbed backend` or `skipped`, the test folder, who starts the application), Playwright tests
for the spec scenarios it lists (on changes stamped 0.9.0 or later only for the frontend with the real backend,
one to three per capability), runs them only through `openspec/tooling/bin/e2e-run.mjs`, once, after the run of the
change's own test files and the quality checks, never beside another test suite, and every run runs only the
change's E2E test files, which the script selects itself (the files of the test folder holding a test that
references a scenario of the change), never the whole folder, so the tests of other changes do not run;
files or a title after `--` only narrow a run while failing tests are fixed; it fixes a failing test in at
most three attempts, rerunning only the failing tests until one run of the change's E2E test files at the end,
and, in UI mode, compares
every screenshot with the built screen. A change without `e2e.md` has no E2E. `Mode: skipped` never blocks; its
scenarios are listed for QA. After the archive the agent prunes the change's E2E tests: it keeps the main path (tagged
`@regression`), deletes what tests below the interface cover after the developer agrees, and records it in the
archived `e2e.md`; `/sdd:e2e-prune` does the same for tests that piled up earlier.

The templates are in `openspec/schemas/<schema>/templates/`.

## 2. Protocols

Rules the agent reads while it works, in `openspec/protocols/`:

| File | Defines |
|---|---|
| `openspec/protocols/questions.md` | the question format (options, `Why this is asked`, `Not yet defined`); the rounds Main, Specs, Design, Verification and Apply; answer modes; mandatory analysis of the answers for vagueness and contradictions; the summary confirmed with exactly `Looks correct`; on changes stamped 0.9.0 or later the E2E question names the rule (E2E checks only the frontend with the real backend, the rest is tested below the interface). On changes stamped 0.6.0 or later on `clarify` it points to `planning.md` first; the question format, the answer syntax and the analysis stay shared |
| `openspec/protocols/planning.md` | planning of changes stamped 0.6.0 or later on `clarify` and `lean` (earlier changes keep `questions.md`): the first artifact in the turn that creates the change; the next artifact without `/opsx:continue`, enforced by the `planning-continue` Stop hook; the only stops (a blank answer, a question asked in the chat, screenshots awaited, a changed answer, a check still failing or a write still blocked after two fix attempts, a pause) and `planning.mjs wait` / `pause` / `resume`; a block by an open question is a wait, not an attempt; the rounds Main, Technical and Apply, closed without a summary, `No questions.`; no Design or Verification round (the verification plan's decisions are recorded as assumptions); the answer mode asked once and recorded as `Answer mode:`; a changed answer (`answers-lock.json`): warn and wait, restore or update, during apply `check-answers` before each task group; mockups: "done" instead of `/opsx:continue`, the UI decisions in a message before the proposal; spec review findings fixed by the agent, a requirements decision as a Technical round question, two reviewer runs, one more after an update; the digest (at most 15 lines, the questions language, the agent's own decisions, unfixed findings, the overflow rule pointing to `proposal.md`); the end of planning (`/opsx:apply` after `/clear` or a new chat); recommendations (`Recommended: <letters> — <reason>`, only with a source, spec or code as basis, never an answer, no accept-all); the depth levels `low` / `medium` / `high` (what each investigates and settles, `Why this is asked:` naming what depends on the answer and on `high` the finding, consequences of the answers on `high`, a changed level), and the agent's own decisions as assumptions; after the Main round of a `clarify` change stamped 0.7.0 or later (§14): the drafts of a missing `openspec/project-tools` and `openspec/test-commands.md` in one message with one question, `planning.mjs wait`, nothing written before the answer, `none` after a decline, no test run while drafting; then the early start check whenever the instructions name the start command and an address (skipped without a question otherwise; in a meta-repository the one command from the root); a failed early check writes nothing further and offers two ways (fix and run it again, or go on, after which apply runs the check again). `lean` and earlier changes get no such step. `lean` takes the continuation, its stops, the mockups and the end of planning |
| `openspec/protocols/grounding.md` | source tags `[Q<n>]`, `[D<n>]`, `[U<n>]` (screenshots), `[desc]`, `[assumption]` and the register of source documents |
| `openspec/protocols/testing.md` | verification levels `unit`, `integration`, `manual`; a `manual` check only with a reason (`cannot be automated:` / `dangerous:`); dangerous functions (money, many users or records, irreversible changes) tested automatically and checked by hand in addition; the verification plan format, incl. the *Manual reason* column, `Running application:`; scenario markers; what a good test asserts; the end of apply with `apply-report.md`; the project's commands first from `openspec/test-commands.md`, then from its instructions; the test commands file (§8): the items `One file` (with `<file>`), `Failed only`, `Full suite`, the optional `Quick check` (a quality-check command for single files with `<files>`, replaced by the changed files separated by spaces, as paths from the root of the repository where it runs; an item without `<files>` counts as no quick check; never proposed in a draft or the ready message, only the developer adds it) and an optional ` — <n> min`, other lines ignored, test commands and the quick check only (no other quality checks, no start command or address), `none` after a decline, a section per repository in a meta-repository; the draft from the project's instructions written only after the developer confirms; a duration from the instructions or the developer's words, never measured by a test run and never updated from a real run; a missing file, section or command never blocks (the commands come from the instructions, and on changes stamped 0.7.0 or later the ready message proposes the missing ones unless the file says `none`); a command of the file that the shell or its tool rejects before any test runs (not found, unknown option, missing task or target; the same for a quick check rejected before any file is checked) is a stop, the file is not edited without the developer, while failing tests and import, syntax or collection errors stay failing tests; never delete a test, except an E2E test of an archived change in its pruning (`e2e.md` §13); on every change, stamped or not, a task group and every fix subagent run only the test files of their work, each with the one-file command, never a folder, the failed-only command or the full suite (no exception for older changes); a subagent's own rules are in the section `## Tests` of `.claude/agents/task-implementer.md` (§5 points there; the subagent does not read this protocol); every test and quality-check run of apply sends its full output to a new log file in the system temporary folder (outside the project, a name no other run uses) that the agent reads, never piped into `tail`, `head` or `grep` (E2E runs through `e2e-run.mjs` unchanged); no rerun without an edit only to see more output (a rerun after an environment fix, the developer's answer or a wait for a shared test resource is allowed); the main agent uses the failed-only command only while no subagent runs; a subagent runs no quality check but the quick check, the project's full quality checks run once in the end run; after a collision the own test files of both groups; at the end of apply one run of all the change's own test files plus the quality checks, after a failure only the failing files again, each with the one-file command, then the E2E stage once; the full suite only when the developer asks for it, with its duration (or that none is written) said first, and its absence never blocks apply or the archive; for the main agent a long run (2 minutes or more, or a failed-only or full-suite run without a duration) starts in the background, never with sleep-and-check loops; a subagent's stop at the 10-minute limit is handled like a command that does not work, and the main agent does not start that command in the background itself |
| `openspec/protocols/apply.md` | autonomous apply on changes with the kit version stamp: the order of work (tasks, the test review and one run of the change's own test files and quality checks, the E2E stage once after it; no full suite unless the developer asks); the only stops (requirement gap, a test failing after two attempts, a failed start check, the environment, a command of `openspec/test-commands.md` that does not start the tests, a failing check (the quick check still failing after two fix attempts), a run cut at the time limit (a subagent's command written as longer than 10 minutes or a run that reached the 10-minute limit: the command and the end of its log shown, a duration or a narrower command suggested, no background run by the main agent), consent, a situation outside the plan, the consent list); independent work first, also for a failing check and a run cut at the time limit; options suggested, not carried out; a single check that cannot run is recorded; the start check and the ways after a failed start (not repeated when the change's record from right after the Main round says `passed`); the project boundary and workarounds inside the application only; weakening a test only with consent; the `apply-report.md` format, incl. the optional `## Subagent runs` section (one line per subagent run: group or `fix: <what>`, `own tests` for the main agent's end run, `full suite` only for one the developer asked for, tasks, model, test result; never checked); the consent list; the ready message (the developer archives; on changes stamped 0.7.0 or later it proposes the test commands the file lacks, never a `Quick check` item); the project tool list `openspec/project-tools` |
| `openspec/protocols/ui-inventory.md` | UI mode: screenshots in `sources/ui/` and their `[U<n>]` tags; the `ui-inventory.md` format (screenshots with SHA-256 fingerprints, screens, variants, elements); the five decisions `in scope`, `mock`, `out of scope`, `decoration`, `existing` and their sources; the Main round UI questions; late, replaced and deleted screenshots; scenario links and mock scenarios; the `## Screens` design table; screenshot links in tasks; the `lean` variant. On changes stamped 0.6.0 or later it points to `planning.md` §8 for "done" instead of `/opsx:continue` and for the decisions shown before the proposal |
| `openspec/protocols/e2e.md` | the E2E stage: when a change needs E2E and the Main round question; the `e2e.md` record (mode, test folder, start, scenarios, accepted cases, screens, no new run needed); Playwright for JavaScript in its own folder with `retries: 0`, Chromium only, installed with permission; starting the application; test data on an empty test database or in stubs, credentials out of git; a test follows its scenario; running only through `e2e-run.mjs`, every run passing the change's E2E test files after `--` (the files holding a test that references the change's scenarios; never the whole E2E folder, so other changes' tests do not run), never beside another test suite (only after the run of the change's own test files, the quality checks and every subagent's tests), with `reuseExistingServer: true` and the runner's worker limit; three fix attempts, rerunning only the failing tests until one run of the change's E2E test files; accepted cases kept as skipped tests; the visual check with temporary snapshots; result validity and changes after the stage; skipping, and skipped and accepted cases in `apply-report.md` for QA; on changes stamped 0.9.0 or later only scenarios that join the frontend and the real backend are listed, with one to three per capability (more shown with a reason each); never deleting a test until the archive; the pruning after the archive (§13): the list from `e2e-prune.mjs`, tests left for later by open changes and accepted cases left alone, keep (the main path) and delete (with its coverage below the interface or "not covered"), both shown before any change, deletion only after the developer agrees (a "not covered" test only by name), snapshot steps always deleted, files without tests removed and nothing copied, `e2e-runs.json` unchanged, `@regression` on kept tests, the `## Pruning` record (`postponed` on a decline), and `/sdd:e2e-prune` |
| `openspec/protocols/metarepo.md` | meta-repositories (followed while `openspec/clones` exists, on changes marked `x-sdd-kit-metarepo: true`): the clone list format; the *Repository* column of the plan and the `e2e` level; the repository tag of task groups `## 2. [backend] Order API`; the group's tasks done in its repository with that repository's own test commands, first from its `## Repository: <name>` section of the root's `openspec/test-commands.md`, otherwise from the meta-repository's instructions and mise tasks (a repository without a section is a missing command, proposed in the ready message; no commands inside a clone); missing commands suggested for `AGENTS.md`, never `CLAUDE.md`; at the end of apply each repository of the task groups runs the change's own test files and its quality checks with its own commands, never its full suite unless the developer asks; one `## Repository: <name>` report section per such repository, whose `Command:` lines name the commands run (`Command: none` / `Result: no tests` without tests); the E2E question only for changes that touch the web interface, E2E tests in a root folder outside every clone, one start command from the root; a clone's own OpenSpec is read only from the root |
| `openspec/protocols/subagents.md` | apply through subagents on changes stamped 0.5.0 or later (older changes keep the single agent): every task group before the final group goes to a new subagent, whatever the size, no setting turns it off; the main agent edits no project code; the plan lines `Depends on:` / `Area:` / `Shared:` and an unreadable line read as depending on every earlier group with an unknown area; scheduling (dependencies; parallel only for independent groups with known, disjoint areas that share none of `dependencies`, `migrations`, `settings`, `assembly`; `Area: unknown` runs alone; meta-repository groups of different repositories in order); test runs on `database` / `ports` / `docker` never overlap unless the project creates a database per run, and the kit adds no such isolation; one working folder, no commits, branches or worktrees; the changed-files check (the subagent's `Changed files:` list reconciled with `git status --porcelain`; collisions with an accepted, running or not-started group; two fix attempts); only the main agent checks off tasks; one replacement for an unfinished subagent; stops relayed by the main agent (gap, consent, outside the plan: no new subagent, running ones finish; failing test, environment, a test command of the file that does not start the tests, a failing check and a run cut at the 10-minute limit: independent groups first, for the cut run then the command and the end of its log with the suggestion of a duration or a narrower command, never a background run by the main agent; a failed start check before any subagent); after a collision, on every change, the main agent runs the own test files of both groups with the one-file command; the final group (the main agent runs the test reviewer, one run of the change's own test files and the quality checks, and the E2E runs of the change's E2E test files only, and writes `apply-report.md`; the full suite only when the developer asks for it, with its duration said first, and its absence never blocks apply or the archive; all findings of one test review go to one fix subagent, a failing command of the end run to one fix subagent with its output and two fix attempts (the fix subagent reruns only the failing files, the main agent then reruns only the failing files, each with the one-file command and not the failed-only command, and the failed checks; a long run starts in the background; the project's quality checks run once there, also with a `Quick check` item), the failing tests of one E2E run to one subagent that reruns only them; writing the E2E tests goes to a subagent; the main agent writes only the change's own files); every implementation subagent is `task-implementer`, whose test rules are the section `## Tests` of its definition (the hand-off never sends it to `testing.md`), and which ends with its tasks done, its test result, the quick-check command and its result when it ran one, and its `Changed files:` list (`apply.md` §2 "Failing check" points to that section and §7 for the two fix attempts); the model from `subagent-model.mjs` only for task groups, replacements and collision fixes; one progress line per subagent and one `own tests` line for the main agent's end run (`full suite` only for a full suite the developer asked for), the same as in `## Subagent runs`; verify through `change-verifier`, fixes through `task-implementer`; outside apply only code reading through `Explore`, with the reason in the chat, never decisions or planning artifacts. `apply.md` §1–§2, `testing.md` §5–§6 and `e2e.md` §6 and §8 point to it |
| `openspec/protocols/hub.md` | the optional Hub module, read only while `SDD_HUB_URL` and `SDD_HUB_TOKEN` are set: what the hooks do by themselves; the tools `hub_upload`, `hub_url`, `hub_status`, `hub_pull`, `hub_translate`, `hub_settle` and their `hub.mjs` commands; the rules: answer a request for the Hub link with the address `hub_url` returns, never a built one; pull the changes a new-answers notice names; show every question the pull did not write (conflict, invalid, missing) with both values and settle it only on the developer's decision; never choose which questions go to the client or create, change or close a link; never write a client answer or the ` (client)` mark by hand. After a pull: a pulled answer counts as an answer of its round, the answers are analysed as `questions.md` §5 says, follow-ups go into the same round, and a closed round leads to the next artifact in the same turn, as after the developer's answers; a pulled answer an artifact was written from is a changed answer (`planning.md` §7); on changes that keep the summary confirmation the pull may blank a `Looks correct`, which is asked again. Translating (only with `SDD_HUB_CLIENT_LANGUAGE` set): the agent translates the text, `why` and every option of each question it wrote or changed with `hub_translate` before the turn ends, in every round and answer mode and for follow-ups; answers are never translated and `clarifications.md` is never changed for it; the questions a notice names are translated before other work of that change; an error is fixed and the call repeated; an unknown language is passed on once |
| `openspec/protocols/review-specs.md` | what the spec reviewer checks and how it reports; in UI mode also the inventory and mock scenarios |
| `openspec/protocols/review-tests.md` | what the test reviewer checks and how it reports |

The installer also adds a marked block to `context` in `openspec/config.yaml` (from `kit/config-fragment.yaml`),
so every OpenSpec instruction points the agent at these protocols and states the questions language. One line
of it says to follow `openspec/protocols/metarepo.md` when `openspec/clones` exists, so a single-repository project
reads nothing new. Another points to `openspec/protocols/subagents.md` for apply and verify of changes stamped
0.5.0 or later, and one more to `openspec/protocols/planning.md` for planning of `clarify` and `lean` changes
stamped 0.6.0 or later (depth `low`, `medium` or `high`, default `medium`). A last one points to `openspec/protocols/hub.md`
only when `SDD_HUB_URL` and `SDD_HUB_TOKEN` are set.

## 3. Claude Code hooks

Registered in `.claude/settings.json` (from `kit/claude-settings.fragment.json`), merged with the project's own
hooks:

| Hook | Event | What it does |
|---|---|---|
| `openspec/tooling/hooks/answers-gate.mjs` | before Write, Edit, MultiEdit, Bash | **blocks** writing proposal, specs, design or the verification plan while its question round is unanswered or unconfirmed (on a change stamped 0.6.0 or later on `clarify`: the proposal waits for the Main round and the specs, the design and the verification plan for the Technical round, a missing round section blocks, a round is closed when no answer is blank, and no summary is asked). On such a change it also **blocks** a later artifact while an answer differs from the one an earlier artifact was written from (`answers-lock.json`), and a check-off in `tasks.md` while any locked answer differs; the message names the questions and the artifacts. Rewriting the artifact whose own entry differs passes (the update). On a stamped change, on both schemas, `tasks.md` is blocked while a `manual` row of the plan has no valid *Manual reason* or a dangerous scenario has no automated row. In UI mode, on both schemas: runs `check-ui` at the stage of the artifact before the proposal, specs, design, verification plan and tasks, and blocks adding questions to `clarifications.md` until `ui-inventory.md` exists; shell writes (redirects, `tee`, `sed -i`, …) are caught too. On a meta-repository change `tasks.md` is blocked while `check-tasks` reports a task group without exactly one known repository, judged on the content about to be written (an Edit is applied to the current file first). In a meta-repository (`openspec/clones` exists) it also **blocks** any write into a declared clone's own `openspec/` folder, by a file tool or by the shell (redirects, `tee`, `sed -i`, `cp` / `mv` / `install` / `rsync` / `ln` targets, `mv` sources, `rm`, `truncate`, `touch`, `dd of=`), relative or absolute, with a message naming the clone and telling to work from a session started in it; reading, and paths reached after `cd` in the same command, are not guarded |
| `openspec/tooling/hooks/archive-gate.mjs` | before `openspec archive` | **blocks** the archive unless every task is done, every check passes, every automated scenario has a marked test and the test review is READY or has a human decision; in UI mode also unless `check-ui` passes in archive mode; unless `check-e2e` passes in archive mode (a change without `e2e.md` has no E2E; `Mode: skipped` never blocks). On a change with the kit version stamp also unless `apply-report.md` passes `check-apply-report` and every entry of "Not verified automatically" has the developer's `Consent:`; a scenario without a test counts as covered only as such an agreed entry; every `manual` row is under "Manual checks"; with E2E skipped every listed scenario is an agreed entry; and, when the plan says `Running application: yes`, `start-check.json` exists. Unstamped changes keep the rules they started with. No gate asks for a full-suite run. Open tasks are named in the message. On a meta-repository change also unless `check-tasks` passes, the clone list has no error, every plan row names known repositories with a marked test in each (a named missing clone blocks as missing), every repository of the task groups has its `## Repository:` section in `apply-report.md`, and with E2E skipped every `e2e` plan row is an agreed entry |
| `openspec/tooling/hooks/boundary-guard.mjs` | before Bash | answers **ask** (the developer approves or refuses in Claude Code) for commands that act outside the project: `sudo`, system package managers that install or remove, global installs (`npm i -g`, `pip install --user`, …), `kill` / `pkill` / `killall`, system services, and Docker / Podman commands that stop or remove containers, images, volumes or networks; `docker compose` of the project passes. At every stage, not only during apply |
| `openspec/tooling/hooks/test-run-guard.mjs` | before Bash | works from the project's `openspec/test-commands.md` alone (no change, no stamp, any schema, any stage). It compares each part of the command line (split at `;`, `&&`, `\|\|`, `\|`, `&` and line breaks; text inside quotes, such as `bash -c "…"`, never matches; the lines of a heredoc body (`<<WORD`, `<<-WORD` with leading tabs before the delimiter, the word in single or double quotes) up to the delimiter line are never looked at, for each heredoc of the line in turn, and an unterminated heredoc skips the rest of the command line, while the line with the `<<` operator and the lines after the delimiter are looked at; a here-string `<<<` is not a heredoc) with every `Full suite` command of the file, after dropping leading `VAR=value`, the wrappers (`env`, `nohup`, `time`, `nice`, `timeout` with its duration, …), trailing redirections (`> out.log`, `2>&1`, …) and extra spaces; a longer command such as the one-file command does not match. A match inside a `task-implementer` subagent (the hook input's `agent_type`) is **blocked**, with the rule (a task group or a fix runs only its own test files, each with the one-file command; the full suite runs only when the developer asks for it, by the main agent), the one-file command of the matched section and a pointer to `## Tests` of `.claude/agents/task-implementer.md`. Anywhere else a match is **blocked** when that full suite is long (2 minutes or more, or no duration written) and the Bash call is not started in the background (`run_in_background`), with the message to run it in the background and wait for the notice that it ended. Another kind of subagent and the main agent's background run pass. Fails open: no file, `none`, no `Full suite` item or any error blocks nothing |
| `openspec/tooling/hooks/schema-starter.mjs` | before Bash | **blocks** `openspec new change` (also through the kit wrapper) without `--schema`, and tells the agent to show the starter menu: one question, the depth level `low`, `medium` (recommended) or `high`, then rerun the command with `--schema clarify` and write the level as `Depth: <level>` in `clarifications.md`. `lean` is not offered; any named schema passes, so `--schema lean` creates a `lean` change. The project default schema does not count; commands run in a terminal are not affected |
| `openspec/tooling/hooks/review-run-limit.mjs` | before Agent / Task | on a change stamped 0.6.0 or later on `clarify`, counts runs of the `spec-reviewer` in `reviews/spec-review-runs.json` and **blocks** a third run on the same specs, and a second one when the first run's `reviews/spec-review.md` reports no finding; when the specs' entry of `answers-lock.json` has changed since the last counted run (specs rewritten after a changed answer), one more run is allowed |
| `openspec/tooling/hooks/artifact-feedback.mjs` | after Write, Edit, MultiEdit | runs the check that matches the written artifact and hands its errors back to the agent (never blocks); after `design.md` it runs `check-specs` as well as `check-grounding`, so a spec error still open is reported before planning goes on; in UI mode also `check-ui` after `ui-inventory.md` (base stage) and after `tasks.md` (its UI tasks without a screenshot link, found now instead of at the archive); `check-e2e` in format mode after `e2e.md`, and after the `e2e.md` of an archived change (its pruning record; nothing else is done for an archived file); `check-apply-report` after `apply-report.md`; on a stamped change a warning for tasks that ask a human to check by hand; when the last task is checked, reminds it of the end-of-apply steps (the run of the change's own test files and the quality checks, not the full suite). The first kit artifact of a new change stamps the kit version into its `.openspec.yaml` (`x-sdd-kit: <version>`; OpenSpec ignores `x-` keys): stamped changes follow `openspec/protocols/apply.md`, changes without the stamp keep the rules they started with. In a meta-repository the same first artifact also writes `x-sdd-kit-metarepo: true`, so only changes started there follow `openspec/protocols/metarepo.md`. After `tasks.md` it runs `check-tasks` too (a shell write the gate could not judge is reported here). On a change stamped 0.6.0 or later on `clarify`, writing the proposal, a spec, the design, the verification plan or the tasks records in `answers-lock.json` the answers it was written from; on `clarify` or `lean`, any artifact written records the change as the one this session works on (`openspec/tooling/lib/session-state.mjs`), for `planning-continue` |
| `openspec/tooling/hooks/e2e-prune-reminder.mjs` | after Bash | never blocks and changes no file: after `openspec archive <change>` (also through the kit wrapper or `npx`; change names by `archiveTargets` in `openspec/tooling/lib/project.mjs`, shared with archive-gate), when the archive succeeded (`openspec/changes/<change>` is gone and `openspec/changes/archive/` holds `<date>-<change>`, the newest when several match; a failed or blocked archive leaves the active folder, so no reminder), the archived change has a kit schema and its `e2e.md` is not skipped and names a `Tests:` folder, it tells the agent to prune: the archived change, the command `node openspec/tooling/bin/e2e-prune.mjs --change archive/<date>-<change>` and `openspec/protocols/e2e.md` §13 |
| `openspec/tooling/hooks/planning-continue.mjs` | Stop | changes stamped 0.6.0 or later on `clarify` or `lean`, only the change the session wrote an artifact of: when the agent tries to end its turn, **blocks** the stop (`{"decision": "block"}`, seen by the agent as Stop hook feedback) and names the next step from `openspec status --change <name> --json`: the next artifact, or on `clarify` the round it depends on when that round is not prepared yet (the Technical round after the proposal). Lets the turn end when a question has a blank answer, the mockups were answered "yes" and no screenshot is in place (on `lean`: `sources/ui/` exists and is empty before the proposal), an answer differs from `answers-lock.json`, planning is complete, the session holds a wait or a pause, or it already asked twice in a row for the same step without a new artifact (loop guard; Claude Code does not limit repeated blocks). Fails open |
| `openspec/tooling/hooks/planning-prompt.mjs` | UserPromptSubmit | never blocks: the developer's message ends a wait the agent marked and resets the loop guard; while planning of the change is paused, it reminds the agent to answer, write no artifact and run `planning.mjs resume` when told to go on |
| `openspec/tooling/hooks/session-start.mjs` | session start | where each change stands, open questions, unconfirmed rounds, task progress (a change with every task done: run the change's own tests, then archive); a change stamped 0.6.0 or later on `clarify` is reported with its open questions and changed answers (questions and the artifacts written from the earlier answer), never with a summary waiting for `Looks correct`; warns about a wrong OpenSpec version, drifted skills (the drift check of `lib/skills.mjs`, run when `.claude/skills/` exists) or a skill check that could not run |
| `openspec/tooling/hooks/hub-upload.mjs` | Stop (15 s); after Bash (15 s) | the optional Hub module: off, with no output and no request, unless `SDD_HUB_URL` and `SDD_HUB_TOKEN` are both set. Never blocks and writes no file of a change. At the end of each turn (beside `planning-continue`) it resends the archive marks the Hub has not taken, then uploads every change that qualifies (`lib/hub-sync.mjs`) whose files or client language differ from its last successful upload from this working copy, hand edits and pulls included; nothing changed and no mark queued → no request. It waits at most 3 s per request and 10 s in all; an upload cut by the budget goes on at the next end of a turn without sending finished files again. A Stop hook cannot hand the agent context, so its notices (Hub unreachable, token rejected, kit too old, other error, a file refused as too large) are shown to the developer at once as a `systemMessage` and saved in the local upload record for `hub-answers` to hand to the agent with the next prompt. After Bash: when `openspec archive <change>` succeeded (the same test as `e2e-prune-reminder`) for a change that qualified for the Hub, it tells the Hub the change is archived; a mark the Hub did not take is queued and resent at the next end of a turn; a failed or blocked archive sends nothing. A failure is one line, shown once per session per kind |
| `openspec/tooling/hooks/hub-answers.mjs` | session start (5 s), UserPromptSubmit (5 s) | the optional Hub module, off like `hub-upload`; never blocks and writes no file of a change. One `GET /api/v1/answers/pending` (at most 3 s): names each change with unpulled client answers and its question numbers and tells the agent to pull them (`hub_pull` or `hub.mjs pull`) and follow `openspec/protocols/hub.md`. It leaves out changes with no active folder here (archived, or on another branch) and a question a pull did not write (`unsettled` in the record, same answer id) once a pull of this session reported it or this session was told of it; one left unsettled by an earlier session is named once, as waiting for the developer's decision; a changed client answer is named again. With a client language set (`SDD_HUB_CLIENT_LANGUAGE`), a developer message (not a session start) also gets one line that names the questions without a current translation of every change that qualifies, by number, and tells the agent to translate them (`hub_translate` or `hub.mjs translate`); it comes from the local files, with no further request, also when the Hub cannot be reached. The session data in the record keeps the hash of the original of each named question per change and language, so a question is named again in the same session only after its text, `why` or options changed; a change that cannot be read is left out. An unknown language gets its one-line warning once per session. It also hands over the notices `hub-upload` saved, and its own failure once per session per kind |

## 4. Checks

Content checks that `openspec validate` does not do, in `openspec/tooling/checks/`. Each one runs from the
command line (`--change <name>`, `--json`) and is called by the hooks.

| Check | Verifies |
|---|---|
| `openspec/tooling/checks/check-answers.mjs` | every question is answered, every round whose artifact exists is confirmed, the file format is valid; before the first proposal of a change with no screenshot and no `ui-inventory.md`, the Main round holds the `(UI mockups)` question. On a change stamped 0.6.0 or later on `clarify`: the rounds Main, Technical and Apply, closed without a summary (a round without questions holds `No questions.`, never next to a question); a `Depth:` line of `low`, `medium` or `high`; an `Answer mode:` of `chat`, `file` or `discussion` when present; every `Recommended: <letters> — <reason>` line names options of its question; in the default mode (CI, before apply) also every answer that changed after artifacts were written from it (`answers-lock.json`). Earlier changes keep every earlier rule; a change on a removed schema is not checked |
| `openspec/tooling/checks/check-grounding.mjs` | every substantive block of proposal and design carries a source tag; `[Q<n>]` only from confirmed rounds (on a change stamped 0.6.0 or later: closed rounds); `[U<n>]` only when registered and its file exists; assumptions only in their section |
| `openspec/tooling/checks/check-specs.mjs` | Purpose of a new capability ≥ 50 characters; ADDED requirement ≤ 500 characters; a MODIFIED requirement over 500 characters that is longer than in the main spec (as `openspec validate` 2.4.1 judges it; one that did not grow, or has no main-spec requirement, only warns); `#### Scenario:` format and names unique within a capability (a main-spec requirement the delta modifies or removes does not count: the delta replaces it; nor does one it renames, by its old name, when the new name is under MODIFIED; a rename alone keeps the old scenarios, which still count); a WHEN or GIVEN step and a THEN step in every scenario, read as OpenSpec 2.4.1 reads them (bold in any case, or a bare upper-case word; not in the scenario name or fenced code); no source tags in specs; no `###` headers OpenSpec skips. The step and MODIFIED-growth findings are errors on a change stamped 0.8.0 or later (`SPEC_STEPS_VERSION` in `lib/project.mjs`) and warnings before |
| `openspec/tooling/checks/check-traceability.mjs` | every scenario is in the verification plan (with a level, or excluded with a reason); on a stamped change every `manual` row has a *Manual reason* starting with `cannot be automated:` or `dangerous:`, and a dangerous scenario also has a `unit` / `integration` row or an E2E test; every requirement is traced to its sources; with `--markers`, every `unit` or `integration` scenario has a test carrying its marker; `@case` lines in tests are not read; on a meta-repository change (`x-sdd-kit-metarepo: true`) every plan row names its repositories in a *Repository* column, the level `e2e` is allowed, a `unit` / `integration` row needs a marked test in each named repository (a test in the E2E test folder counts for none), a named missing clone is reported as missing, and errors of `openspec/clones` (or its absence) are reported |
| `openspec/tooling/checks/check-ui.mjs` | UI mode, both schemas, in stages by the artifact being written: only PNG / JPG / WebP and `screens.md` in `sources/ui/` (also when the mode is off; hidden files such as `.DS_Store` are ignored); `ui-inventory.md` exists; every screenshot registered and listed with a matching SHA-256 fingerprint, no deleted one; variants; a known decision for every element, backed by its source (on `clarify`; a `mock`, `out of scope` or `decoration` decision cites an answered question of a confirmed round, on a change stamped 0.6.0 or later of a closed round); `[U<n>] <element>` citations; on `lean` the proposal names every element. From the design (`lean`: the verification plan) on: every `in scope` / `mock` element names existing scenarios. Before the verification plan and tasks: a `## Screens` row in the design for every screen with a built element. Archive: tasks naming a screen link its screenshot |
| `openspec/tooling/checks/check-e2e.mjs` | both schemas, the E2E stage record `e2e.md`. Format mode (after `e2e.md` is written): a known mode; unless skipped, the test folder and the start (`command <cmd>` or `developer at <url>`); a reason for every accepted case and accepted difference; known screen results; a `## Pruning` section with the status `done` or `postponed` and entries `keep`, `delete` or `later`, every `delete` ending with `covered by <file>:<line>`, `not covered — consent: <words>` or `snapshot step`. `--change archive/<name>` checks an archived change, in format mode only. Archive mode: unless skipped, every scenario listed under `## Scenarios` (which must exist in the delta specs) has a test in the test folder that references it, and a valid passed result recorded by `e2e-run.mjs` or an accepted case (a test file recorded by any change's run, active or archived, is a test's own file, not a shared one); runs made with `retries: 0`; no project file changed after the latest run unless its state is under `## No new run needed`; in UI mode every screenshot compared with no open difference. On a meta-repository change the test folder is a root folder outside every clone, and every `e2e` plan row counts like a listed scenario (with E2E skipped the archive gate asks for its agreed entry) |
| `openspec/tooling/checks/check-apply-report.mjs` | the implementation report `apply-report.md`: the sections "Manual checks", "Not verified automatically" and "Weakened tests" (`None.` when empty); a reason on every entry; steps and the expected outcome on manual checks; dangerous checks first and marked "required before release"; a change and the developer's consent on weakened tests; entries of "Not verified automatically" without `Consent:` are warnings (the archive gate blocks on them); on a meta-repository change one `## Repository: <name>` section per repository of the task groups, each with a `Command:` and a `Result:` line naming the run of the change's own test files and the quality checks there (the result is not judged); the optional `## Subagent runs` section is accepted and never reported on |
| `openspec/tooling/checks/check-tasks.mjs` | meta-repository changes: every task group heading names exactly one repository, `## 2. [backend] Order API` (a clone of `openspec/clones` or `root`), except the last of two or more groups; a clone a group names must exist. answers-gate runs it on the `tasks.md` about to be written, artifact-feedback after it is written, the archive gate before the archive |
| `openspec/tooling/checks/lint-kit.mjs` | misspelled fields in `schema.yaml`, `config.yaml` and `.openspec.yaml`, which OpenSpec ignores silently (the kit's own top-level key `x-sdd-kit-subagent-model` and OpenSpec's `skillsScope` of `config.yaml` are accepted, and so are the keys OpenSpec 2.4.1 adds: `lifecycle` and `presets` of `config.yaml`, whose content OpenSpec checks itself, `store` as a store id or a map with a string `id` and an optional string `checkout`, any other shape an error, and a change's `preset`); a `context` over 50 KB, which OpenSpec drops whole |

## 5. Tests linked to scenarios

- **Markers.** A test that proves a scenario carries a comment on its own line, in any language:
  `@scenario <capability-path> :: <Scenario name>`. The kit finds markers by reading git-tracked and untracked
  files outside `openspec/`; paths listed in `openspec/markers-ignore` (the project's file) are skipped.
- **Verification plan.** Every scenario gets a level: `unit`, `integration` or `manual`, or an exclusion with a
  reason. check-traceability and the archive gate hold the plan and the markers together.
- **Case references.** `@case` lines, written by changes on the test-case schemas removed in 0.12.0, are no
  longer read: no check, hook or script counts, reports or warns about them, and they stay in the tests as they are.
- **E2E runs.** `openspec/tooling/bin/e2e-run.mjs --change <name> [-- <playwright args>]` runs
  `npx playwright test --reporter=json` in the test folder named in `e2e.md` (with `E2E_BASE_URL` when the
  developer starts the application) on only the change's E2E test files, which it selects itself: the files of
  the test folder that reference (`@scenario`) an item of the change that needs E2E, the same items as
  the archive check (the scenarios under `## Scenarios`, the `e2e` plan rows of a meta-repository change;
  `lib/e2e-items.mjs`). It passes each,
  sorted, as an exact pattern of its path from the project root (`/(?:^|\/)<path>$/`, the test folder and the path
  in it, regular-expression characters escaped and `/` as `\/`, such as `/(?:^|\/)e2e\/export\.spec\.ts$/`:
  Playwright reads a plain name as an unanchored, case-insensitive regular expression on the absolute path, so
  `export.spec.ts` would also run `bulk-export.spec.ts`, and without the folder `orders/export.spec.ts`), before the arguments
  after `--` and shows them in its first output line, so options such as `-g "<title>"`, `--headed` or `--workers 4` run within them; a file or folder argument
  after `--` (not an option and not the value of an option such as `-g <title>` or `--project <name>`) is run as
  given, with no file added. When no file of the folder references an item of the change, it stops with an error
  naming the folder and the `@scenario` reference to write, before Playwright starts and without a
  recorded run. It runs with two workers, so a run does not lag the machine: `E2E_WORKERS` (a
  positive whole number or a percentage such as `50%`) replaces the number, a `--workers` or `-j` argument after
  `--` wins over both, and an invalid `E2E_WORKERS` ends the script before Playwright starts, without a recorded
  run. It appends the run to the change's `e2e-runs.json`: per test its file,
  title, status, the `@scenario` references above it and its duration (`durationMs`, the sum of its
  results in the report), the retries setting, the duration of the run (`durationMs`, the wall clock of the
  Playwright process; `playwrightMs`, the report's `stats.duration` when it has one), a SHA-256 of the
  application files (outside `openspec/` and the test folder) and one per file of the test folder (Playwright
  output and `node_modules/` skipped). A failed run is recorded too. A result stays valid until the application,
  its own test file or a shared file of the test folder changes. A file a test recorded by a run of any change,
  active or archived, lives or lived in is a test's own file, not a shared one, so deleting or tagging the tests
  of an archived change after its archive invalidates no result of an open change. The archive check judges each
scenario by the latest run that holds its test, so a run of only the change's E2E test files is enough; `--state` prints the current state id for
  `## No new run needed`. The archive trusts only this file. The durations cost no run and no output: they come
  from the report and the clock around the one Playwright process, the console output does not show them, and
  `check-e2e` ignores them, so runs recorded without them stay valid.
- **The pruning reminder.** After a successful `openspec archive` of a change whose `e2e.md` names a test folder and
  is not skipped, the PostToolUse hook `e2e-prune-reminder` tells the AI to prune its E2E tests with
  `e2e-prune.mjs --change archive/<date>-<name>` (`openspec/protocols/e2e.md` §13); it never blocks and changes no
  file, and a failed or blocked archive gets no reminder.
- **The pruning record.** After the archive the AI prunes the archived change's E2E tests and records it in a
  `## Pruning` section of the archived `e2e.md`: `Status: done` or `postponed`, then one entry per test,
  `- keep: <file> :: <title>`, `- delete: <file> :: <title> — covered by <file>:<line>[, …]` (or
  `— not covered — consent: <the developer's words>`, or `— snapshot step`) and
  `- later: <file> :: <title> — open change <name>`. `check-e2e --change archive/<name>` checks it in format mode
  (archive mode on an archived change is a usage error), and artifact-feedback runs that check when an archived
  `e2e.md` is written; an archived `e2e.md` without the section passes. Coverage is checked only before the
  archive: no check, hook or `doctor` reports a missing or deleted E2E test of an archived change.
- **Pruning list.** `openspec/tooling/bin/e2e-prune.mjs --change archive/<name> [--json]` lists the E2E tests of an
  archived change for the pruning: the distinct tests (file and title) its `e2e-runs.json` recorded whose file lies in
  the `Tests:` folder, still exists and still holds the title (a test written outside the kit or already deleted is
  not listed); the kind of each (`snapshot step` without a reference, `accepted` for a scenario under `## Accepted cases`,
  otherwise `test`); for each reference its coverage below the interface, the tests outside the test folder that carry
  the same `@scenario` reference, with file, line and the test below it, or "not covered"; and the tests
  left for later, whose file holds a reference to a scenario (delta specs) of an open
  change, named with that change. A bare archived name works too. It runs `check-e2e` in format mode on the archived
  change and prints the errors of its `## Pruning` record. `--pending` lists the archived changes to prune: recorded
  runs, an `e2e.md` that is not skipped, a test still there, and no `Status: done`, or a `done` record whose tests
  left for later are free now (no open change holds a test in their file; then only those are listed). It writes no
  file and deletes nothing; it exits 1 on an unknown name, an open change, a change already pruned, a change without
  E2E tests, or an error of the record. The keep / delete split, the deletion and the record are the AI's, after the
  developer's consent.
- **Start check.** `openspec/tooling/bin/start-check.mjs --change <name> --start "<command>" --url <address>
  [--stop "<command>"]` starts the application with the project's command (through `sh -c`, in its own process
  group), requests the address every 2 seconds for up to 2 minutes (`--interval`, `--timeout`), passes on a status
  below 500, fails at once when the start command exits with an error, then runs the stop command and ends the
  process group, and writes `start-check.json` in the change (result, status or error, the last output lines).
  `start-check.mjs --change <name> --status` starts nothing and prints the state of that record: `passed`,
  `failed` or `none`. On a `clarify` change stamped 0.7.0 or later the check runs right after the Main round;
  when its record says `passed`, apply does not repeat it before the first task. A failed or skipped early check,
  and every other change, gets the start check at the beginning of apply as before.
- **Test runs.** The project's test commands live in `openspec/test-commands.md` (one-file, failed-only and
  full-suite command and the optional quick check, a quality-check command for single files with `<files>`, each
  with an optional duration in minutes; a section per repository in a meta-repository).
  The kit never runs them. The hook `test-run-guard` holds the two run rules where the file allows it: an
  implementation subagent never runs a full-suite command of the file, and a long full suite (2 minutes or more, or
  no duration) is started only in the background. The same command in another project is judged by that project's
  file; the kit names no test tool. What the hook cannot see (a folder run, a long one-file run, a full suite
  inside a script) stays a protocol rule: on every change every implementation subagent runs only the test files of
  its work, the end of apply runs the change's own test files once, the full suite runs only when the developer asks
  for it, a long run of the main agent goes into the background without sleep-and-check loops, and a command of the
  file that does not start the tests is a stop. Every test and quality-check run of apply writes its full output to a
  new log file in the system temporary folder, and the agent reads that file instead of piping the run into `tail`,
  `head` or `grep` or running it again only to see more output. A `task-implementer` subagent runs every test run
  and the quick check in the foreground with the Bash tool's 10-minute limit (`timeout: 600000`); a command written
  as longer than 10 minutes, or a run that reaches the limit, ends the subagent with a stop report ("run cut at the
  time limit"). After its tests pass it runs the quick check once on the files it created or changed, with two fix
  attempts of its own; a check still failing is the stop "failing check". The project's full quality checks still
  run once, in the end run of the main agent.
- **Planning wait and pause.** `openspec/tooling/bin/planning.mjs wait|pause|resume --change <name> [--reason
  <text>]` marks, for every session of the project that works on the change, that the agent waits for the
  developer's next message (`wait`), that the developer paused planning (`pause`, until `resume`), or that planning
  goes on (`resume`). The state lives in the system temporary folder, never in the change; `planning-continue`
  reads it.
- **Hub from the command line.** `openspec/tooling/bin/hub.mjs upload [--change <name>]`, `url --change <name>`,
  `status --change <name>`, `pull --change <name>`, `translate --change <name> --file <json>`,
  `settle --change <name> --question <n> --keep repository|client` and `pending` (each with `--json`) do what the Hub tools of the MCP server do, with the same results, through
  `lib/hub-sync.mjs`, `lib/hub-pull.mjs` and `lib/hub-translate.mjs`: `upload` uploads the change (without `--change`, every change that
  differs from its last upload from this working copy; with a client language set the result names the untranslated
  questions), `url` prints the change's developer page address in the Hub
  (uploading a change the Hub does not know yet first), `status` its links with the questions sent and answered,
  `pull` writes the change's unpulled client answers into `clarifications.md` and prints the questions written and
  every conflict, invalid or missing question, `translate` checks and saves translations of the questions into the
  client language from a JSON file (`[{question, text, why, options: [{letter, text}]}]`, the list the tool takes; the
  path is relative to the current folder), all or nothing and without a request, and prints the numbers of the
  questions saved and of those still untranslated, `settle` settles one of those on the developer's decision (keep the
  repository answer or take the client's), and `pending` lists the unpulled answers of the changes active in this
  working copy. Off unless `SDD_HUB_URL` and
  `SDD_HUB_TOKEN` are set ("Hub is not configured: set SDD_HUB_URL and SDD_HUB_TOKEN"); a request waits at most 60 s
  and is not retried; an error goes to stderr with exit code 1 (with `--json` as `{ok: false, error, kind}`), never
  with the token or a file's content.
- **Hub MCP server.** `openspec/tooling/bin/hub-mcp.mjs` is the local MCP server `sdd-hub` that Claude Code starts
  from the project's `.mcp.json` (the installer registers it, §8). It speaks newline-delimited JSON-RPC 2.0 on stdin
  and stdout, written by hand (no npm dependency): `initialize` (it answers the client's protocol version),
  notifications such as `notifications/initialized` (no answer), `ping`, `tools/list` and `tools/call`; any other
  request is the error -32601, an unreadable line -32700, an unknown tool -32602. Logs go only to stderr; it ends
  when stdin ends. Its tools take a change name: `hub_upload`, `hub_url`, `hub_status`, `hub_pull`,
  `hub_translate` (also `translations`, whose schema describes the list item by item; it saves translations of
  questions, not answers, and makes no request) and `hub_settle` (also `question` and
  `keep: repository|client`). Each runs the command of the same name of `hub.mjs` (its
  exported `COMMANDS`, so tools, commands and hooks share one code path in `lib/hub-sync.mjs`,
  `lib/hub-pull.mjs` and `lib/hub-translate.mjs`) and answers the same short text, never a file's content or the token; a failure is a tool
  result with `isError`. The tools are listed with or without `SDD_HUB_URL` and `SDD_HUB_TOKEN`; without both
  every call answers "Hub is not configured: set SDD_HUB_URL and SDD_HUB_TOKEN" and makes no request. A request
  waits at most 60 s and is not retried. The project is `--root`, else `CLAUDE_PROJECT_DIR`, else found from the
  current folder. No tool creates, changes or closes a client link.
- **Review input.** `openspec/tooling/bin/review-input.mjs` prints every scenario with its THEN clauses, planned
  levels and marked tests: what the test reviewer reads.
- **Subagent model.** `openspec/tooling/bin/subagent-model.mjs` prints the model the main agent passes to an
  implementation subagent of a task group, its replacement or a collision fix, from the optional project setting
  `x-sdd-kit-subagent-model: <value>` at the top level of `openspec/config.yaml` (outside the kit block, so an
  update never touches it). Allowed: `opus`, `sonnet`, `haiku`, `fable`, `inherit`, or a full model ID starting
  with `claude-`. Without the key, with `inherit` or with an unknown value it prints `inherit`: the main chat's
  model, no override; an unknown value also prints a warning, which the agent repeats in the chat. The
  subagents that fix the end run and the review-fix, E2E-fix and verify subagents always use the main model.

## 6. Subagents and commands

| File | What |
|---|---|
| `.claude/agents/change-verifier.md` | verify of a change stamped 0.5.0 or later, on the main model: checks the implementation against the change's artifacts (the `openspec-verify-change` skill) and reports its findings to the main agent; tools without Edit and Write, it changes no file (`openspec/protocols/subagents.md` §10) |
| `.claude/agents/spec-reviewer.md` | after the specs: can a developer and QA start without asking anything? Writes `reviews/spec-review.md` |
| `.claude/agents/test-reviewer.md` | before apply ends: would each test fail if the feature broke? Every THEN asserted, specific assertions, errors asserted. Writes `reviews/test-review.md` |
| `.claude/agents/task-implementer.md` | every code edit during apply of a change stamped 0.5.0 or later: a task group, its replacement, a collision fix, a review fix, a fix after the end run, writing the E2E tests, an E2E fix (it reruns only its failing tests through `e2e-run.mjs`, at most three attempts per test). Its test rules are its own section `## Tests` (it is not sent to `openspec/protocols/testing.md`; `testing.md` §5 says the shared rules are stated there too): tests first, then the code, then refactor; scenario markers (only a comment opener before, only a comment closer after, none in prose or a string, also on a regression test of specified behaviour); exact assertions, no mock of the unit under test, explicit given data and the question whether the test would fail if the feature were broken; runs only the test files of its work, each with the one-file command of `openspec/test-commands.md` (never a folder, the failed-only command or the full suite, on every change, stamped or not; the full suite runs only at the developer's request, by the main agent); after a fix reruns only the failing test files; sends every run's output to a new log file in the system temporary folder and reads it, never reruns only to see more output; runs every test run and quick check in the foreground with `timeout: 600000` (10 minutes), never in the background, and stops on a command written as longer than 10 minutes or a run that reached the limit; runs the `Quick check` of the file once after its tests pass on the files it created or changed, as paths from the root of the repository where it runs (in a meta-repository the clone, where it runs) (a fail only on a non-zero exit status, two fix attempts of its own, then the stop "failing check"); two fix attempts on a failing test, no weakened test (no deleting, skipping, expected failure, looser assertion, lower threshold or test edited to match wrong behaviour; a test changes only when it is wrong, with the reason); its stops are those of `apply.md` §2, the test command that does not start, the failing check and the run cut at the time limit included; ends with a stop report when a command of the file does not start; starts no other subagent, asks the developer nothing, edits no planning artifact and no `tasks.md`; ends (section `## Report`) with a stop report or its tasks done, test result, the quick-check command and result when it ran one, and `Changed files:` list (`openspec/protocols/subagents.md` §9). `model: inherit`, the main agent passes the model per call |
| `.claude/commands/sdd/clarify.md` | `/sdd:clarify`: run or continue the question round for the current stage of a change |
| `.claude/commands/sdd/e2e-prune.md` | `/sdd:e2e-prune [<archived-change>]`: prune the E2E tests of archived changes by `openspec/protocols/e2e.md` §13; with a name only that change, without one every change `e2e-prune.mjs --pending` lists, one at a time, each with its own list and consent |

The reviewers and the change verifier only report; on changes stamped 0.5.0 or later a `task-implementer`
subagent fixes, on older ones the main agent, and the developer decides what remains.

## 7. Working around OpenSpec

- **Workflow profile without `propose`.** `openspec/tooling/xdg/openspec/config.json` lists the kit workflows
  (new, continue, verify, explore, apply, update, sync, archive). `openspec/tooling/bin/openspec.mjs` runs
  `openspec init` / `update` with it, without reading or rewriting the developer's global OpenSpec config, and
  with telemetry off.
- **Skills in the project.** OpenSpec 2.x keeps one copy of each skill in `.agents/skills/<skill>/` and links it
  from `.claude/skills/<skill>`, the `openspec` router skill included. Its `init` without `--scope` installs the
  skills machine-wide, so the installer runs `openspec init --scope project` and `openspec.mjs` adds
  `--scope project` to an `init` that names no scope. `update` keeps the project scope without a question
  because the installer writes the top-level key `skillsScope: project` into `openspec/config.yaml`; without it
  `openspec update` in a terminal asks once where to keep the skills.
- **An empty home for OpenSpec.** Scope flag and config key are not enough: OpenSpec 2.2.0 `update` always
  refreshes the skills it finds in `~/.agents/skills/` and writes `~/.local/share/openspec/projects.json`. So
  every OpenSpec process the kit starts (the installer's `--version`, `init` and `update`, `openspec.mjs`, and the
  skill drift check)
  runs with `HOME` set to an empty temporary folder, created for the run and removed afterwards; the XDG data,
  state and cache folders lie inside it, and `XDG_CONFIG_HOME` is the kit profile as before. The process also gets
  none of the agent home variables OpenSpec's skills library reads (`CLAUDE_CONFIG_DIR`, `CODEX_HOME`,
  `AUTOHAND_HOME`, `GROK_HOME`, `HERMES_HOME`, `REASONIX_HOME`, `SARVAM_HOME`, `VIBE_HOME`,
  `FLATPAK_XDG_CONFIG_HOME`; facts W18): with `CLAUDE_CONFIG_DIR` set, as Claude Code sets it, a global skill install
  put its links into that folder whatever `HOME` was. The helpers are `openspecEnv`, `AGENT_HOME_VARS` and
  `runOpenspec` in `openspec/tooling/lib/project.mjs`.
- **Own spec parser.** `openspec/tooling/lib/spec-parser.mjs` reads requirements and scenarios with OpenSpec's
  header rules, so the checks do not depend on `openspec show --json`.
- **Same task counting.** Tasks are counted with OpenSpec 1.15.0's checkbox rules (`openspec/tooling/lib/markdown.mjs`):
  only `[x]` is done, `[~]` or `[]` is open.
- **Pinned version.** `openspec/tooling/kit.json` holds the kit version and the one OpenSpec version it supports;
  doctor and session start warn on a mismatch.
- **Skill drift from OpenSpec's own dry run.** Doctor and session start share one check,
  `skillDrift` in `openspec/tooling/lib/skills.mjs`. With the pinned CLI it runs
  `openspec update --dry-run --json` in the project with the kit profile, the empty temporary home and a 10 s
  timeout; every entry of `changes[]` (a missing link, a skill outside the profile such as `openspec-propose`) is
  reported by its path, with the fix `node openspec/tooling/bin/openspec.mjs update`; `notes[]` are not drift, and
  the `openspec` router skill is never reported. A non-zero exit, a timeout or unreadable JSON means the check could
  not run: a warning in both, never an error, and the session still starts. With the CLI missing or another
  version the dry run is not run; the file check takes its place (`openspec-propose` in `.claude/skills/`, or
  `openspec-continue-change` missing).

## 8. Installer and doctor

- **`installer/sdd-kit.mjs`**: `install`, `update`, `status`, `uninstall`.
  - Update from OpenSpec 1.x: before any kit file is written, the installer reads the project's old
    `openspec/tooling/kit.json`. When its `openspecVersion` has major version 1 and `openspec/changes/` has
    folders other than `archive/` (changes on any schema, `spec-driven` included), the output (and `--dry-run`)
    adds a note that lists those active changes and says they go on with `/openspec-continue-change` and
    `/openspec-apply-change`, since OpenSpec 2 has no `/opsx:` commands. The update goes on as usual. Later
    updates, from a kit pinned to OpenSpec 2, and projects without active changes print no such note. With
    `--json` the result has `activeChanges` (`names`, `message`).
  - The update guard (0.12.0): before any write, `update` reads the `schema:` line of the `.openspec.yaml` of every
    folder of `openspec/changes/` except `archive/`. When one names a removed schema (`clarify-ai-qa`,
    `clarify-qa`), it names each such change, says how to go on (archive it first, or switch it to `clarify` in
    its `.openspec.yaml` and delete its `test-cases.md`) and exits 1, with or without `--yes` and without a
    confirmation prompt. Archived changes, changes without `.openspec.yaml` or without a readable `schema:` line,
    and `install` and `uninstall` are not guarded.
  - `installer/lib/manifest.mjs`: a sha256 manifest (`openspec/tooling/kit-manifest.json`) of every kit file,
    so an update never overwrites a file edited locally and uninstall removes only unedited kit files.
  - `installer/lib/config-edit.mjs`: inserts or replaces the kit block in `openspec/config.yaml` as text,
    keeping the user's comments, and adds the top-level line `skillsScope: project` after `schema:`, marked by
    a `# added by sdd-kit` comment. A `skillsScope: project` already there is kept as it is, another value is
    replaced with a warning; update keeps the line, and uninstall removes it only when it carries the mark.
  - The default schema: `install` and `update` set `schema: clarify` in `openspec/config.yaml` when it is missing
    or `spec-driven`. A default that names a removed schema (`clarify-ai-qa`, `clarify-qa`; 0.13.1) is replaced
    with `clarify` too, with the warning `default schema "<old>" was removed from the kit; it is replaced by
    "clarify" in openspec/config.yaml`, since `openspec new change` fails on a schema that does not exist. Any
    other non-kit default (a project's own schema) is kept with a warning. `--keep-default-schema` keeps the
    default as it is in every case.
  - `installer/lib/gitignore.mjs`: versions `openspec/`, the shared parts of `.claude/` and the OpenSpec skills.
    Git cannot re-include a file under an ignored folder, so a line that ignores `.claude/` as a whole
    (`.claude`, `/.claude/`, `.claude/*`, `.claude/**`) is commented out as `# sdd-kit disabled: <line>` and
    replaced by `.claude/*` with negations for `settings.json`, `agents/`, `commands/` and the skill links
    `.claude/skills/openspec` and `.claude/skills/openspec-*` (no trailing slash: OpenSpec 2.x makes them links,
    which a folder rule does not match). A line that ignores `.agents/` as a whole, in the same forms, is
    handled the same way: only `.agents/skills/.openspec-target`, `.agents/skills/openspec` and
    `.agents/skills/openspec-*` are let in, the rest of `.agents/` stays ignored. The kit block is rebuilt on
    every install and update (so a 0.7.0 project loses its folder-only `!.claude/skills/openspec-*/` rule), and
    uninstall removes it and restores every disabled line. The installer's next steps name the skill links and
    `.agents/skills/` among the files to commit.
  - `openspec/tooling/lib/settings-merge.mjs`: merges the kit hooks into `.claude/settings.json` and removes
    them again with the kit permissions (kit scripts and the UI fingerprint commands), leaving other hooks,
    plugins and permissions untouched.
  - `installer/lib/mcp-config.mjs`: registers the Hub MCP server in the project's `.mcp.json` on install and
    update, whether `SDD_HUB_URL` and `SDD_HUB_TOKEN` are set or not: the entry `"sdd-hub": {"command": "node",
    "args": ["${CLAUDE_PROJECT_DIR:-.}/openspec/tooling/bin/hub-mcp.mjs"], "env": {"SDD_HUB_URL":
    "${SDD_HUB_URL:-}", "SDD_HUB_TOKEN": "${SDD_HUB_TOKEN:-}", "SDD_HUB_CLIENT_LANGUAGE":
    "${SDD_HUB_CLIENT_LANGUAGE:-}"}}` is added or replaced (so an ordinary update refreshes an entry written before
    the client language existed), every other server and key stays as it is, and a re-run that changes nothing keeps the file byte for byte. Claude Code expands the
    references, so the token stays in the environment, never in the file. An `.mcp.json` that is not valid JSON
    (or whose `mcpServers` is not an object) stops install and update with a message naming `.mcp.json`, before
    anything is written. The installer creates the file when the project has none and records that in the
    manifest (`mcpCreated`); uninstall removes only the `sdd-hub` entry, and the whole file when the kit created
    it and nothing else is left (a file that is no longer valid JSON is left as it is). `status` reports whether
    the entry is there; the next steps name `.mcp.json` among the files to commit.
  - Meta-repository: `install` in a terminal (without `--yes`) asks "meta-repository or single repository" next
    to the language question and, after "meta-repository", clone paths until an empty answer, asking again
    after an invalid path; `update` asks neither. `--metarepo [<entries>]` chooses a meta-repository without a
    question and merges comma-separated entries (`repos/backend`, `web=repos/frontend`) into `openspec/clones`
    (`mergeEntries` of `openspec/tooling/lib/clones.mjs`): a known entry is skipped, an invalid entry or a known
    path under another name stops the installer before it writes anything. Alone, the flag creates the list
    with its format comment. `openspec/clones` is a project file outside the manifest: update and uninstall
    never change it, and nothing is written inside a clone. Terminal answers are injectable (`io`), so tests
    pass them.
- **`openspec/tooling/bin/doctor.mjs`**: checks Node, the OpenSpec version, Claude Code, git, edited kit files,
  hooks and skills, and prints the fix for each problem. Node must be 22.12.0 or newer (the minimum of the
  OpenSpec 2 npm package, compared by the full version; an older Node is an error whose fix names Node 22.12).
  The `skills` line is the drift check of `openspec/tooling/lib/skills.mjs` (above): `ok`, a warning listing the
  drifted paths, or a warning that the skill check could not run. Every file left in `.claude/commands/opsx/`
  (OpenSpec 1.x wrote them; OpenSpec 2 has no such commands, and its `update` removes only the files it generated
  unedited) is a `commands` warning that names the file and says to delete it. It also reads the project's tool list
  `openspec/project-tools` (`<command> — <checks it is needed for>` per line, or `none`; a project file the kit
  never writes or overwrites) and warns about each listed command that is not on the path; a missing tool is
  never an error. The installer runs doctor at the end and prints its result last. In a meta-repository it
  reports each error of `openspec/clones` (an error), each declared clone whose folder is missing (a warning),
  and each folder up to three levels below the root with its own `.git` that the list does not declare
  (hidden, dependency and build folders and declared clones are skipped; a taken name is offered as
  `<parent>-<folder>=<path>`): in a terminal without `--yes` / `--json` it asks whether to add each and appends
  the line on "yes" (`runDoctor`), otherwise it prints the line. The offer never changes "Ready."; without
  `openspec/clones` doctor says nothing about clones. An unknown `x-sdd-kit-subagent-model` value is a warning
  that lists the allowed values; without the key doctor says nothing about it. The `.mcp.json` line warns when
  `.mcp.json` is missing, not valid JSON, or has no `sdd-hub` entry ("the Hub MCP server sdd-hub is not
  registered"), with the kit update as the fix. The `hub` line is `off` unless `SDD_HUB_URL` and `SDD_HUB_TOKEN`
  are both set; with them doctor sends one `GET /api/v1/answers/pending` (at most 5 s, in a child process so the
  check stays synchronous) and reports the Hub reachable, or a warning with the reason (unreachable, token
  rejected, kit too old, other), never with the token. With the Hub on or off, a value of
  `SDD_HUB_CLIENT_LANGUAGE` other than `az`, `ru` or `en` is a warning (`hub language`) that names the variable, the
  value and the allowed values; without the variable, or with a known value, doctor says nothing about it.

## Internals

Shared libraries in `openspec/tooling/lib/`, used by the checks and hooks:

| File | What |
|---|---|
| `openspec/tooling/lib/clarifications.mjs` | parser for `clarifications.md`; with `newPlanning` it reads the rounds Main, Technical and Apply, `Answer mode:`, `Recommended:` lines (never read as an answer) and `No questions.`, and `roundStatus()` reports a closed round as confirmed; `roundsFor()` gives the round of each artifact under either rules |
| `openspec/tooling/lib/answers-lock.mjs` | `answers-lock.json` of a change stamped 0.6.0 or later on `clarify`: per written artifact a SHA-256 of the answers of its rounds (Main for the proposal; Main and Technical for the specs, the design, the verification plan and the tasks) and of each answer, spaces at the ends ignored, with a revision count; `lockDifferences` lists the changed answers with the artifacts written from them (a question added later is not a change). Written by artifact-feedback, read by answers-gate, check-answers, session-start and planning-continue |
| `openspec/tooling/lib/session-state.mjs` | the session state of the automatic continuation: one JSON file per Claude Code session id in `<tmp>/sdd-kit-planning/` (the project, the change, the continuations in a row and their step, a wait, a pause); a session that starts on a paused change takes the pause over; files untouched for seven days are removed. Never in the change or in git |
| `openspec/tooling/lib/hub-client.mjs` | the Hub client, the only kit code that talks to the Hub (the contract is [`docs/hub-api.md`](hub-api.md), API version 1): `hubConfig` turns the module on only when `SDD_HUB_URL` and `SDD_HUB_TOKEN` are both set (a value empty after trimming or holding a literal `${` counts as not set; otherwise `NOT_CONFIGURED` is the answer); `readClientLanguage` reads the optional client language `SDD_HUB_CLIENT_LANGUAGE` (`az`, `ru` or `en` in any letter case, spaces at the ends ignored; empty or holding a literal `${` counts as not set), which `hubConfig` carries along and which never switches the module; any other value counts as no language, and `clientLanguageWarning` gives its one-line warning (the value cut to 40 characters, without the token); `HUB_ENDPOINTS` and `hubPath` build every path the kit calls; `hubRequest` and one function per endpoint (`uploadChange`, `putBlob`, `getChange`, `pendingAnswers`, `changeAnswers`, `markPulled`, `markArchived`) send each request once, with `Authorization: Bearer <token>` and `X-SDD-Hub-API: 1`, and a timeout per request (`HOOK_REQUEST_MS` 3 s in a hook, `HOOK_TOTAL_MS` 10 s in all through `hubDeadline`; `TOOL_REQUEST_MS` 60 s in a tool or command). `SDD_HUB_TIME_SCALE`, a test setting, multiplies every timeout. A failure is a `HubError` of one kind: `unreachable` (refused, closed, no answer in time), `token` (401, "Hub rejected the token (SDD_HUB_TOKEN)"), `too-old` (426, with the lowest API version the Hub names), `too-large` (413), `not-found` (404) or `other`; no message holds the token |
| `openspec/tooling/lib/hub-sync.mjs` | what the kit mirrors into the Hub, on top of `hub-client.mjs`: the candidates (`hubCandidates`, `checkChange`: the active changes on a schema of the clarify family with `clarifications.md`, any stamp or none; any other name is an error before any request, "not found among the active changes" or "has no questions to upload"), the manifest (`changeManifest`: every regular file of the change folder, `sources/` included, with its SHA-256 and size, symbolic links skipped; its own hash tells whether the change differs from its last upload), the parsed questions (`parsedQuestions`: number, round, text, `Why this is asked:` text, `multiple` for `(select all that apply)`, options, the first `Recommended:` text, the answer, `followUpOf`; texts as written), the upload (`uploadToHub`: the manifest and questions with the git branch for reference, with a client language set also `clientLanguage` and per question its current `translation` or `null` (`lib/hub-translate.mjs`), without one neither field, then the blobs the Hub lacks one by one while the time budget lasts; a blob refused with 413 is named and not sent again; `uploadChangedToHub` uploads only the changes whose files or client language differ from their last complete upload (`differsFromLastUpload`, also used after a pull), and makes no request when none does; the result names the untranslated questions by number with `hub_translate` as the way to fix them, and holds the one-line warning about an unknown language), the untranslated questions with the hash of each original, from local files only (`untranslatedQuestions`), the address (`changeAddress`, which uploads a change the Hub answers 404 for first) and the status (`changeStatus`: each link with its label, open or closed, questions sent and answered, and the totals, each question counted once), and their short texts (`formatUpload`, `formatAddress`, `formatStatus`; never a file's content). The local upload record (`readRecord`, `updateRecord`) is `<tmp>/sdd-kit-hub/<project key>.json`, one per working copy, never in the change: per change the manifest hash and the client language of the last complete upload (a record without a language counts as not set), the address and the refused blobs; it also keeps the hooks' pending archive marks and session notices. An interrupted upload is not recorded, so the next one goes on without sending finished blobs again |
| `openspec/tooling/lib/hub-translate.mjs` | the translations of a change's questions into the client's language, stored with the change in `openspec/changes/<change>/translations/<lang>.json`: `{language, questions: {"<n>": {source, text, why, options: [{letter, text}]}}}`. `source` is the hash of the original it was made from (`originalHash`: text, `why` and options as parsed; not the answer or the recommendation). `readTranslations` reads the file and tells a missing one from an unreadable one (not JSON, a symbolic link, or not a translations file of that language); both count as no translations in an upload. `questionTranslations` gives each question its current translation or `null`: a stale entry (the original changed) and a malformed one (a wrong type, an empty text, letters other than the original's in order, a `why` missing or too many) count as untranslated and are never sent; `withoutMark` leaves `(select all that apply)` out of a translated text. `untranslatedLine` is the result line that names the untranslated questions by number. `saveTranslations` (the tool `hub_translate` and `hub.mjs translate`) checks a list of translations before it writes anything: a known language is set, each question exists and is given once, the option letters are exactly the original's (any order; saved in the original's), no text is empty, and `why` is given when the original has one (else it is saved as `null`). All errors come in one answer (`HubTranslateError`) that names question numbers, letters and fields, never a text, and then nothing is saved. Texts are saved trimmed, on one line and without the mark; the entries of other questions are kept. The file is replaced by a rename from a temporary file in `openspec/`, outside the change; an unreadable file is an error and stays as it is. It makes no request, never changes `clarifications.md`, and does not import `hub-sync.mjs`, which imports it |
| `openspec/tooling/lib/hub-pull.mjs` | client answers from the Hub into `clarifications.md`, on top of `hub-client.mjs` and `hub-sync.mjs`, parsed with `lib/clarifications.mjs` (both round formats). `pullAnswers` reads the change's unpulled answers and judges each question in order: not in the file → missing; several client answers → conflict; its question line or an option line differs from what the client answered (spaces at the ends ignored; `Why this is asked:` and `Recommended:` lines do not count) → conflict with both texts; a letter that is not an option, or several letters on a question without `(select all that apply)` → invalid; otherwise the value in the kit's answer syntax (`formatClientAnswer`: `B`, `A, C`, `X — <text>`, `B — <note>`, line breaks as spaces, then ` (client)`) and the three-way rule, comparing without spaces at the ends and a trailing ` (client)`: a blank repository answer or one equal to the Hub's `synced` value is replaced, one equal to the client's stays, any other is a conflict with both values. A write replaces the `[Answer]:` line and its continuation lines with one line; on a change that keeps the summary confirmation (clarify family, earlier planning rules) a write that changes a non-blank answer in a round confirmed with `Looks correct` blanks that summary answer. The written and unchanged questions are marked pulled in one request with the value now in the file; the others stay unpulled and are kept as `unsettled` in the local upload record (`unsettledQuestions`) for the new-answers hook. A pull that changed the file ends with an upload of the change. `settleAnswer` settles one such question on the developer's decision: keep the repository answer (marked pulled, file unchanged) or take the client's (written as a pull writes it; refused for a missing question, several answers or an invalid one). `pendingChanges` lists the unpulled answers of the changes active in this working copy. Short texts: `formatPull`, `formatSettle`, `formatPending` (answer values and, for a changed question, its texts; never a file's content). The pull writes through the file system, so `answers-gate` does not see it; `answers-lock.json` still blocks the next artifact written from a changed answer |
| `openspec/tooling/lib/plan.mjs` | parser for `verification-plan.md`, incl. the optional *Repository* column of the plan table and the `e2e` level |
| `openspec/tooling/lib/spec-parser.mjs` | parser for delta and main specs |
| `openspec/tooling/lib/markers.mjs` | finds scenario markers in project files (or in one folder, for the E2E tests; `@case` lines are not read), and the references right above a test; in a meta-repository the project files include every existing declared clone, read by the clone's own git rules, without its `openspec/` and `.claude/` |
| `openspec/tooling/lib/clones.mjs` | the clone list `openspec/clones` of a meta-repository (a path or `name=path` per line, list errors, which clones exist), `isMetarepo`, `followsMetarepo` (the change mark `x-sdd-kit-metarepo`, written by `markChange`), `repositoryOf` (the clone, `root`, or none for `openspec/` and the E2E test folder) and `mergeEntries` (new entries into the list, used by the installer and doctor) |
| `openspec/tooling/lib/ui-inventory.mjs` | the `sources/ui/` folder (UI mode, accepted formats) and the parser for `ui-inventory.md` |
| `openspec/tooling/lib/e2e-record.mjs` | parser for the E2E stage record `e2e.md`, its `## Pruning` section included |
| `openspec/tooling/lib/e2e-prune.mjs` | the facts of the pruning for `e2e-prune.mjs`: an archived change's recorded tests that still exist, their kind, their coverage below the interface (through `markers.mjs`), the tests left for later by the cases and scenarios of open changes, and the archived changes still to prune |
| `openspec/tooling/lib/e2e-items.mjs` | the items of a change that need an E2E test (the cases labelled `e2e`, the scenarios under `## Scenarios` that exist in the delta specs, the `e2e` plan rows of a meta-repository change) and the files of the E2E test folder that reference them, shared by `check-e2e.mjs` and `e2e-run.mjs` |
| `openspec/tooling/lib/e2e-runs.mjs` | `e2e-runs.json`: the Playwright JSON report of a run (with the duration of each test), the fingerprints of the application and the test folder, the state id; the test files recorded by the runs of every change, active or archived (`recordedTestFiles`) |
| `openspec/tooling/lib/reviews.mjs` | review input and review status |
| `openspec/tooling/lib/apply-report.mjs` | parser for the implementation report `apply-report.md`, incl. its `## Repository: <name>` sections with `Command:` / `Result:` lines and the optional `## Subagent runs` lines |
| `openspec/tooling/lib/start-check.mjs` | the name of the start-check record `start-check.json`; `startCheckStatus` / `startCheckPassed` read it (`passed`, `failed`, `none`) for `start-check.mjs --status` |
| `openspec/tooling/lib/markdown.mjs` | fences, tables, task counting and the open tasks, task group headings with their repository tag (`## <n>. [<name>] <title>`), tasks that ask a human to check by hand |
| `openspec/tooling/lib/yaml.mjs` | minimal YAML reader (no dependencies) |
| `openspec/tooling/lib/project.mjs` | finds the project root, changes and their schema; which change a written path belongs to (`locateInChange`; `locateInArchive` for an archived change, used only for its `e2e.md`); the change names of `openspec archive` calls in a shell command (`archiveTargets`, used by archive-gate and e2e-prune-reminder); the kit schemas (`clarify` and `lean`) and the clarify family (`clarify` alone); reads and writes the kit version stamp `x-sdd-kit`; the version gate of subagent apply (`usesSubagents`: stamped 0.5.0 or later, a pre-release counting as its base version, so `0.5.0-beta.1` qualifies; no stamp or an older one keeps the single-agent apply and verify); reads and validates `x-sdd-kit-subagent-model` (`subagentModel`, shared by `subagent-model.mjs` and doctor); the version gate of the planning rules (`usesNewPlanning`: stamped 0.6.0 or later, a pre-release counting as its base version, on `clarify` or `lean`); the version gate of the test-command and test-run rules (`usesTestCommands`, `TEST_RUNS_VERSION`: stamped 0.7.0 or later, a pre-release counting as its base version, on any schema; no stamp or an older one keeps the rules the change started with); the version gate of the blocking `check-specs` rules of OpenSpec 2.2.0 (`SPEC_STEPS_VERSION`: stamped 0.8.0 or later, the scenario-step and MODIFIED-growth findings are errors, warnings before); the environment of every OpenSpec process the kit starts (`openspecEnv`, `runOpenspec`: the kit XDG profile, telemetry off, an empty temporary `HOME` removed after the run) |
| `openspec/tooling/lib/skills.mjs` | the skill drift check of doctor and session start (`skillDrift`): `openspec update --dry-run --json` through `runOpenspec` with the kit profile and a 10 s timeout when the CLI is the pinned version (`changes[]` paths are the drift; a non-zero exit, a timeout or unreadable JSON is `failed`), the file check (`fileDrift`) when the CLI is missing or another version; also the CLI version (`openspecCliVersion`) and the fix text |
| `openspec/tooling/lib/test-commands.mjs` | parser for the project's test commands `openspec/test-commands.md` (a project file like `openspec/project-tools`: the kit's install and update never create, change or delete it, it is not in the manifest, and doctor says nothing about it): `parseTestCommands` returns, per section, the items ``- <One file\|Failed only\|Full suite\|Quick check>: `<command>` [— <n> min]`` by label with the duration in whole minutes or `null` (any other duration form counts as none); every other line is ignored; `## Repository: <name>` headings open the sections of a meta-repository, items before the first one belong to the unnamed section; the first item of a label in a section counts; the single line `none` yields no commands. `readTestCommands` reads the file (null when it is missing), `oneFileCommand` gives a section's one-file command with `<file>` replaced, `quickCheck` a section's quick check (`{ command, minutes }`, or null when the item is missing or its command lacks `<files>`), `quickCheckLine` the quick-check command with `<files>` replaced by the paths joined by spaces (the kit never runs it). The only kit code that reads the file; used by the `test-run-guard` hook |
| `openspec/tooling/lib/command-line.mjs` | splits a Bash command line into parts (`;`, `&&`, `\|\|`, `\|`, `&`, newlines, `$(…)`, backticks) and a part into words (quotes removed, leading `VAR=value` and wrappers such as `env`, `nohup`, `time`, `nice`, `timeout`, `xargs` dropped with their options); shared by `boundary-guard` and `test-run-guard` |
| `openspec/tooling/lib/report.mjs` | shared result format and command-line runner of the checks |
| `openspec/tooling/lib/hook-io.mjs` | Claude Code hook input and output (block, ask, context, and `blockStop`, the `{"decision": "block"}` answer of a Stop hook) |
| `openspec/tooling/lib/settings-merge.mjs` | `.claude/settings.json` merge (see §8) |

## What the kit does not do

- It does not run the project's tests; the agent does, with the project's commands.
- It does not verify that a `Consent:` line in `apply-report.md` really comes from the developer; the protocol
  requires quoting them, and the report stays in the archived change for review.
- No backend → frontend contract step yet ([decisions](decisions.md) R7).
- No E2E in CI, in browsers other than Chromium or for mobile applications; no E2E for a frontend whose backend
  lives in another repository ([decisions](decisions.md) R26), except clones of one meta-repository, which
  count as one web application.
- In a meta-repository it does not clone, pull, switch or create branches, protect `main`, check the API
  contract between clones or use git worktrees, and it does not read mise configuration: the clone list is
  its own file. A session started inside a clone is a separate project.
- It does not read mockups from Figma, handle design tokens or compare screens pixel by pixel: screenshots
  exported by hand are the only UI input, and the agent compares them with the built screens by looking.
- No notification when the agent waits for the developer; the guide recommends Claude Code's built-in
  notifications.
- The Hub website is not part of the kit: it is built in its own repository against [`docs/hub-api.md`](hub-api.md).
  The kit never chooses which questions go to the client, never creates, changes or closes a client link, and its
  hooks never write into a change; only the pull, run by the agent or the developer, writes client answers.
- Claude Code only.
