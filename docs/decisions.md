# Decision log (append-only)

The 0.1.0 log is on the `archive/v0.1` branch (`docs/decisions.md`). Decisions below replace it where they differ.

## 2026-10-18 — Restart: 0.2.0, a stack-agnostic kit

Why: 0.1.0 tied the kit to one setup (Django + pytest + Playwright presets, monorepo/split adapters, an install
wizard that asked for the stack). The owner wants one kit that any project can use as is.

| # | Decision |
|---|---|
| R1 | **No stack, no layout.** No presets, no adapters, no `verify.yaml`. The kit never runs the project's tests; the agent runs the project's own commands (README, CLAUDE.md). |
| R2 | **Markers are plain comments**: `@scenario <capability-path> :: <Scenario name>`, any language. The kit finds them by reading git-tracked and untracked (not ignored) files outside `openspec/`. |
| R3 | **Levels:** `unit`, `integration`, `manual`. **No browser E2E for now** (too heavy at this stage). |
| R4 | **No role labels on questions** (`For: Dev | PO/PM` removed). Every question is written so it can be forwarded as is; the developer decides who answers. The question protocol itself is unchanged otherwise (the owner tested it and liked it). |
| R5 | **Removed**: Stop-hook test gate, `verify.mjs` / `verification.md` / run fingerprints, weak-test heuristics for pytest/Playwright (the `test-reviewer` subagent reads tests in any language), generated GitHub workflow and `ci.mjs`, install wizard. |
| R6 | **Archive gate** checks: all tasks done; check-answers, check-grounding, check-specs, check-traceability pass; every automated scenario has a marked test; test review READY or a human decision. |
| R7 | **Backend → frontend handoff removed** (`api.mjs`, OpenAPI diff, `handoff.mjs`, `check-handoff`, stores). It ran only after the backend was finished, so the frontend still waited. To be redesigned **contract-first**: the API contract is agreed during design, and both sides start from it. |
| R8 | Kept from 0.1.0: Node ESM with zero dependencies; OpenSpec pinned to 1.13.0; the `clarify` and `lean` schemas; grounding; spec and test reviewers; answers-gate; artifact-feedback; session-start; installer with a hash manifest; the kit workflow profile (no `propose`). |

## 2026-10-25 — Fewer false scenario markers

Why: in a repository whose docs and samples show markers (the kit's own repository: 28 false hits), every hit
became a "marker names unknown scenario" warning.

| # | Decision |
|---|---|
| R9 | A marker counts only at the start of its line (indentation and a comment opener of at most five characters before it). Paths in `openspec/markers-ignore` are not scanned. The file belongs to the project: the installer never ships, updates or removes it. |

## 2026-10-25 — OpenSpec 1.15.0

Why: 1.15.0 changed the `spec-driven` instructions and templates the kit schemas fork, and how `openspec`
counts tasks; staying on 1.13.0 would keep teams on guidance upstream has since corrected.

| # | Decision |
|---|---|
| R10 | **OpenSpec pinned to 1.15.0.** The kit schemas take the 1.15.0 upstream text verbatim as a prefix (pristine copy in `fixtures/upstream/spec-driven-1.15.0/`); kit rules are unchanged. The kit follows upstream where they overlap: tasks are counted with OpenSpec's checkbox rules (only `x` is done), a MODIFIED requirement over 500 characters only warns (upstream: keep an existing requirement whole), `x-` keys of `.openspec.yaml` are allowed, the kit-only `verification-plan.md` template gets a `# Verification Plan` title like the upstream ones. Facts re-verified in `docs/openspec-facts.md`. |

## 2026-10-25 — Test-cases stage (`clarify-ai-qa`, `clarify-qa`)

Why: question rounds find gaps in requirements, but nothing made the AI think through the cases a manual QA
engineer would check; they surfaced later as QA bugs, and tests were written from the developer's point of
view. The owner wants Gherkin test cases before the code, reviewed by QA in a loop, as the common source of TDD
tests and the later E2E stage. The stage stays optional while it is tried out.

| # | Decision |
|---|---|
| R11 | **Two new schemas, `clarify-ai-qa` and `clarify-qa`**: full copies of `clarify` with a `test-cases` artifact between the specs and the design (the design requires it). `clarify-ai-qa`: the AI QA reviewer only; `clarify-qa`: the AI QA reviewer, then a human QA. They differ only in the hand-over; a test holds every shared artifact equal to `clarify`. `clarify` and `lean` are unchanged; `lean` gets no stage. Only the schema decides the flow. |
| R12 | **Clarify family.** `clarify`, `clarify-ai-qa` and `clarify-qa` are recognised by helpers in `openspec/tooling/lib/project.mjs` (`isClarifyFamily`, `hasTestCases`, `KIT_SCHEMAS`) instead of the literal `clarify` in each hook and check. |
| R13 | **`test-cases.md` format** (`openspec/protocols/test-cases.md`): `## <capability>` / `### Scenario:` / `#### Case:`, a `Labels:` line (`automated`, `e2e`, `manual`; never `unit`/`integration`), Given / When / Then with concrete data, in English; case names unique per capability. QA remarks are blockquotes with status `open` / `closed` / `reopened`; only QA closes. "Spec changes during test-case review" records every spec change; "Stage result" holds accepted findings (matched by Finding text, no IDs), `Handed over to QA` and the `Looks correct` confirmation. |
| R14 | **Gates.** `check-test-cases` checks structure and coverage; with `--stage` the completion of the stage. The answers gate blocks `design.md` until `--stage` passes; the archive gate runs the check and needs an `@case` test for every `automated` case. |
| R15 | **AI review loop limit.** At most three runs of the `test-cases-reviewer` subagent per loop, enforced by the `test-cases-run-limit` hook (counter in `reviews/test-cases-runs.json`); then the developer fixes or accepts. A scenario added after the stage is confirmed starts a new loop; QA is not asked again. |
| R16 | **Schema starter.** A `schema-starter` hook blocks `openspec new change` without `--schema` and makes the agent ask a three-choice menu (`clarify`, `clarify-ai-qa`, `clarify-qa`); the project default does not count, `lean` is not offered, the terminal is not affected. Code, not instruction text. *The menu now asks the depth level, R64.* |
| R17 | **`@case <capability-path> :: <case name>`** references in tests, with the marker placement rules. The verification plan gets a *Test case coverage* table with a level for each `automated` case. A reference to an archived change's case is silent; an unknown one is a warning. |
| R18 | **Test cases are not merged on archive**: `test-cases.md` stays in the archived change. Switching between the two test-case schemas is a manual edit of `schema:` in `.openspec.yaml`; no command. |
| R19 | **E2E stage deferred.** `e2e` cases are only listed at the end of apply, waiting for it; executable Gherkin and test-case management tools are out of scope. *Replaced by R26 (the E2E stage); executable Gherkin and test-case management tools stay out of scope.* |

## 2026-10-26 — UI screenshots as requirement sources

Why: the kit should drive frontend work too, but mockups never reached the question rounds; a button that is on
the mockup and not in the written requirements was found only during implementation or by QA. Figma's own tools
are paid, so screenshots exported by hand are the input. Change `add-ui-sources`.

| # | Decision |
|---|---|
| R20 | **UI mode by presence.** A change is in UI mode while `sources/ui/` holds a PNG, JPG/JPEG or WebP (any case); no new schema or menu choice (*the agent now asks about mockups first, R33*). Only those files and the notes file `screens.md` may sit there; anything else blocks. With every screenshot deleted the mode is off and the inventory ignored. All four kit schemas. |
| R21 | **Screenshots are sources `[U<n>]`**, registered under `## Sources` (on `lean`: in the inventory), kept in git and archived with the change, never merged into the main specs. An element is cited as `[U<n>] <element-name>`. A screenshot alone never backs an `in scope` decision. |
| R22 | **`ui-inventory.md` in Markdown** (`openspec/protocols/ui-inventory.md`): a screenshots table with SHA-256 fingerprints written by the AI (`sha256sum` / `shasum -a 256`; no kit command), one section per screen with its variants, and an element table (Element, Type, Variants, Decision, Source, Scenarios). Only interactive elements and screen states are listed. Written before the Main round questions; a hook blocks the questions without it. |
| R23 | **Five decisions**: `in scope`, `mock`, `out of scope`, `decoration`, `existing`. On the clarify family `in scope` cites `[desc]`, `[D<n>]` or an answered `[Q<n>]`; `mock`, `out of scope` and `decoration` cite an answered question of a confirmed round; `existing` cites nothing. On `lean` the AI decides without questions or citations and lists every element in the proposal. |
| R24 | **Gates in `check-ui`**, run by the answers gate before every planning artifact and by the archive gate: decisions before the proposal; a scenario for every `in scope` / `mock` element before the design (`lean`: the verification plan); a `## Screens` design row per built screen before the verification plan and tasks; screenshot links in tasks that name a screen at the archive. Late, replaced (fingerprint) and deleted screenshots block until the inventory is updated; questions about them go to the current round. |
| R25 | **`e2e` label** on every test case under a scenario of a built element (test-case schemas). Comparing the built screen with the screenshot, Figma and design tokens are out of scope. |

## 2026-10-26 — E2E stage

Why: a feature could pass every unit and integration test and still break on the user's path through the web
interface; QA found those bugs by hand. The test-case stage already labelled such cases `e2e` and left them
waiting (R19). Change `add-e2e-stage`. Replaces R19, R3's "no browser E2E" and the "comparing the built screen
with the screenshot is out of scope" part of R25.

| # | Decision |
|---|---|
| R26 | **An E2E stage, last step of apply**, on all four schemas (`openspec/protocols/e2e.md`), for a web application in a monorepo only; mobile apps, backend-only changes and frontends whose backend lives in another repository get no E2E. Decided per change by a Main round question (`real backend` / `stubbed backend` / no); on `lean` the agent asks before the first task. No separate command or generated task group. Out of scope: CI, browsers other than Chromium, mobile E2E, load tests. |
| R27 | **The kit runs Playwright, through a script.** `openspec/tooling/bin/e2e-run.mjs` is the first kit tool that runs project tests: it runs `npx playwright test --reporter=json` in the test folder and appends the run (per-test status and `@case` / `@scenario` references, retries, SHA-256 fingerprints of the application files and of each test file) to `e2e-runs.json` in the change. The archive trusts only that file, never results typed by the agent; a signature is out of scope (the file is reviewed in the pull request). R1 otherwise stands: the kit runs no other project tests. |
| R28 | **Playwright for JavaScript in its own folder** with its own `package.json`, whatever the project's language (one report format); `retries: 0` (a flaky test is a failing test), Chromium only, `baseURL` from `E2E_BASE_URL` or the `webServer` start command. Installed only with the developer's permission; a refusal skips E2E. |
| R29 | **Stage record `e2e.md`** (Markdown, written by the agent): `Mode:`, `Tests:`, `Start:` (`command <cmd>` / `developer at <url>`), `Note:`, `## Scenarios` (`clarify` / `lean`), `## Accepted cases` (reason required), `## Screens` (UI mode), `## No new run needed` (state id from `e2e-run.mjs --state`). Required on `clarify-ai-qa` / `clarify-qa` (**Breaking** for their archive); on `clarify` / `lean` its absence means no E2E. `Mode: skipped` never blocks; the `e2e` cases then go to QA as manual checks. |
| R30 | **Gate in `check-e2e`**, run by the archive gate (and in format mode by artifact feedback): every `e2e` case or listed scenario has a test in the test folder (tests elsewhere do not count) with a valid passed result or an accepted case. A result is invalidated by any application change (every test), a change to its own test file (that test) or to a shared file of the test folder (every test); a developer's "no new run needed" for the current state keeps them. The stage completes without a confirmation. |
| R31 | **Rules the checks cannot see stay protocol rules**, checked in the pilot: three fix attempts per test or screenshot, then the developer decides; a test changes only how a step is performed, never what it checks; test data created per test with the project's means on an empty test database (or in stubs), credentials never in git; rerun by itself after a business-logic change, otherwise ask. |
| R32 | **Visual check by looking.** In UI mode the agent opens every screenshot's screen at its window size and state, saves a snapshot to the system temporary folder (never in git), compares both by looking (missing / extra elements, constant texts, layout, colours, clearly different sizes; data only by format; a few pixels never count) and records a `## Screens` row; an open difference blocks the archive until fixed or accepted with a reason. No pixel diff, no stored snapshots. |

## 2026-10-26 — The mockups question (pilot feedback)

Why: in the pilot the developer did not learn that mockups could be given, so UI mode never switched on (R20
relied on the developer knowing the folder). Change `add-ui-sources`, Apply round.

| # | Decision |
|---|---|
| R33 | **The agent asks about mockups.** Without a screenshot in `sources/ui/`, the first Main round question is "Are there UI mockups for this change?", marked `(UI mockups)` and asked alone (on `lean`: in chat before the proposal). "Yes" → the agent creates `sources/ui/`, names the formats and stops until `/opsx:continue`; an empty folder then gets one more question, wait or continue without. `check-answers` blocks the first proposal while the mark is missing and the change has no screenshot and no `ui-inventory.md`; changes past the proposal and `lean` are not checked. The stop after "yes" is a protocol rule, checked in the pilot. Rejected: a question in the schema menu, whose answer is recorded nowhere. |

## 2026-10-27 — Autonomous apply after the planning rounds

Why: in the `setup-monorepo` pilot the kit handed the developer 62 manual cases and "verify by hand" tasks
that blocked the archive, and the agent worked around a remote Docker on its own. The owner wants a kit that,
after the question rounds, runs to "ready to archive" without manual tasks and never leaves the project. Change
`autonomous-after-clarify`. Replaces the "listed for a human" part of R3 and extends R6.

| # | Decision |
|---|---|
| R34 | **Protocol `openspec/protocols/apply.md`** holds the agent's conduct after planning: the only stops (requirement gap, a test failing after two attempts, a failed start check, the environment, consent, a situation outside the plan, the consent list), independent work before a stop, options suggested but not carried out, workarounds inside the application only, nothing outside the project without consent, weakening a test only with consent, the ready message. The agent never archives; the developer does. |
| R35 | **Manual checks are not tasks.** A `manual` plan row or test case needs a reason starting with `cannot be automated:` or `dangerous:` (effort is not a reason); a dangerous function (money, many users or records, irreversible changes) is tested automatically and checked by hand in addition. `check-traceability` / `check-test-cases` report a missing reason and answers-gate blocks `tasks.md` (and `design.md` on the test-case schemas). The Verification round no longer asks automate-or-manual. |
| R36 | **One report, `apply-report.md`**: "Manual checks" (for QA after the archive, dangerous first), "Not verified automatically" (with the developer's `Consent:`), "Weakened tests". Checked by `check-apply-report`; the archive gate accepts a missing test only as an agreed entry and blocks on an entry without consent. Rejected: separate files for QA and for the report. |
| R37 | **Start check** before the first task when the plan says `Running application: yes`: `start-check.mjs` starts the application with the project's command, requests one address (status below 500 within 2 minutes), stops it and records `start-check.json`, which the archive gate asks for. On failure the developer chooses (E2E: switch off / fix / skip; integration: fix / skip). The second kit tool that runs project commands, next to `e2e-run.mjs` (R27). |
| R38 | **Command guard `boundary-guard`** (PreToolUse Bash) answers "ask" for `sudo`, system and global installs, `kill` / `pkill` / `killall`, system services and Docker commands that stop or remove containers, images, volumes or networks, at every stage; `docker compose` of the project passes. The protocol rule covers what the patterns miss. |
| R39 | **Kit version stamp** `x-sdd-kit: <version>` in `.openspec.yaml`, written by artifact feedback with the first artifact of a new change (OpenSpec 1.15.0 ignores `x-` keys silently). Only stamped changes follow R35–R37; changes started earlier keep their rules. Rejected: the creation date, which breaks when a kit update and a change happen on the same day. |
| R40 | **Project tool list `openspec/project-tools`** (`<command> — <checks>` or `none`), a project file like `markers-ignore`: proposed by the agent at the first start check, written only after confirmation; doctor warns about a listed command that is missing; the installer prints doctor's result at the end. |

## 2026-11-10 — Meta-repositories

Why: the Landau ERP boilerplate is a meta-repository: a root with the shared instructions and mise tasks, and the
application clones in `repos/*`, each with its own git, ignored by the root. The kit read one project, so the
clones' tests were invisible and every scenario looked untested. Change `metarepo-support`. Extends R2 (where
markers are found), R6 (the archive gate) and R26 (clones of one meta-repository count as one web application
for E2E).

| # | Decision |
|---|---|
| R41 | **One protocol, `openspec/protocols/metarepo.md`,** holds every meta-repository rule; the kit block gets one line, "When `openspec/clones` exists, follow `openspec/protocols/metarepo.md`". Templates and schema instructions stay unchanged, so a single-repository project reads nothing new. Rejected: rules spread over `testing.md`, `apply.md`, `e2e.md` and the schemas, or new template columns for every project (change `metarepo-support`). |
| R42 | **Clone list `openspec/clones`**, the kit's own project file (not mise configuration): a path or `name=path` per line, names from letters, digits, `-`, `_`, `.`, `root` reserved, the folder name as default. The file's existence makes a meta-repository, even with no clone line. A list error is an error of every check that reads it and blocks the archive (change `metarepo-support`). |
| R43 | **Project files include the clones**: `listProjectFiles` adds `git -C <clone> ls-files --cached --others --exclude-standard` per existing clone, prefixed with its path, without the clone's own `openspec/` and `.claude/`; the root's `markers-ignore` applies. Every reader (markers, case references, review input, archive gate, E2E fingerprints) sees the clones at once; an edit in any clone invalidates an E2E run (change `metarepo-support`). |
| R44 | **Repository binding in the plan**: a *Repository* column in *Scenario coverage* and *Test case coverage*; a `unit` / `integration` row needs a marked test in each named repository, and a test in the E2E folder closes none. New level `e2e` (meta-repository only), proven by an E2E test of the stage. A named clone missing on disk is reported as missing instead of its scenarios as untested, and blocks only the changes that name it (change `metarepo-support`). |
| R45 | **Task groups name one repository**, `## 2. [backend] Order API`; only the last of two or more groups (the final checks) is exempt. `check-tasks` reports the rest; answers-gate blocks `tasks.md` on the content about to be written. Rejected: groups for two repositories (change `metarepo-support`). |
| R46 | **Report sections per repository**: `apply-report.md` gets `## Repository: <name>` with `Command:` and `Result:` lines for every repository of the task groups (`Command: none` / `Result: no tests` without tests). Missing, repeated or incomplete sections block the archive; the result is not judged (change `metarepo-support`). |
| R47 | **E2E in a meta-repository**: the clones form one web application; the E2E question is asked only for changes that touch the web interface; E2E tests live in a root folder outside every clone (Playwright tests in a clone count only for that clone); one start command from the root (change `metarepo-support`). |
| R48 | **Change mark `x-sdd-kit-metarepo: true`**, written with the version stamp (R39) when the first kit artifact is written in a meta-repository. Every plan, task and report rule keys on it, so changes started before the switch archive under the old rules; a marked change reports an error while `openspec/clones` is missing. Only the installer, doctor and the guard below key on the list itself (change `metarepo-support`). |
| R49 | **A clone's own OpenSpec is read only from the root**: answers-gate blocks file-tool and detected shell writes (relative or absolute, `rm` included) into a declared clone's `openspec/` and names the clone. No new hook. Paths reached after `cd` in the same command are a known gap (change `metarepo-support`). |
| R50 | **Installer and doctor**: `install` in a terminal asks "meta-repository or single repository" and the clone paths; `update` asks nothing new; `--metarepo [<entries>]` merges entries, validated before anything is written (a known path under another name is an error). The list is outside the manifest, and nothing is written inside a clone. Doctor reports list errors, warns about missing clones and offers undeclared nested repositories (up to three levels, dependency folders skipped), asking only in a terminal without `--yes` (change `metarepo-support`). |

## 2026-11-21 — Subagent apply

Why: one agent working through every task group of a change in one chat fills its context and runs the groups
one after another. Change `add-subagent-execution`.

| # | Decision |
|---|---|
| R51 | **Model setting `x-sdd-kit-subagent-model`** at the top level of `openspec/config.yaml`, outside the kit block, so the installer's merge never touches it: `opus`, `sonnet`, `haiku`, `fable`, `inherit` or a full model ID starting with `claude-`. One library function (`subagentModel` in `lib/project.mjs`) reads and validates it for `openspec/tooling/bin/subagent-model.mjs`, which prints the model to pass, and for doctor, which warns about an unknown value; lint-kit accepts the key. An unknown value falls back to the main chat's model with a warning. Only the subagents of task groups, their replacements and collision fixes get the setting; the full-suite, E2E-fix and verify subagents use the main model. Rejected: the main agent parsing `config.yaml` itself (validation in one tested place) (change `add-subagent-execution`). |
| R52 | **Version gate 0.5.0**: only changes stamped 0.5.0 or later (R39) are implemented and verified through subagents (`usesSubagents` in `lib/project.mjs`, compared by major, minor and patch; a pre-release counts as its base version, so `0.5.0-beta.1` pilots the new rules). A missing or older stamp keeps the single-agent apply and verify (change `add-subagent-execution`). |
| R53 | **One protocol `openspec/protocols/subagents.md`** holds every orchestration rule: the version gate, the plan lines, scheduling, test runs on shared test resources, the changed-files check, replacements, stops, the final group, the progress line, verify and code reading outside apply. `apply.md`, `testing.md`, `e2e.md`, the schemas' instructions and the kit block of `config.yaml` only point to it. Rejected: extending `apply.md` (orchestration is a separate concern that verify and the planning stages also read) (change `add-subagent-execution`). |
| R54 | **Plan lines in `tasks.md`, not checked**: under every group heading `Depends on:` / `Area:` / `Shared:` (shared resources `dependencies`, `migrations`, `settings`, `assembly`, `database`, `ports`, `docker`), at most 5 tasks and about 10 files per group, the final group depending on every other group; all four `tasks` instructions say so. No check reads the lines or the size: a missing or unreadable line makes the group depend on every earlier group with an unknown area, so it runs alone. The `apply` instructions point to the protocol on changes stamped 0.5.0 or later (change `add-subagent-execution`). |
| R55 | **Changed-files check by self-report and `git status`**: each subagent ends with a `Changed files:` list (files changed by commands included); the main agent reconciles it with `git status --porcelain` snapshots, and a file no subagent listed has no owner, so the tests of the groups whose areas hold it run (a file in no declared area is accepted). Collisions with another group's area are tested, fixed by a new subagent, at most two attempts. Groups sharing `database`, `ports` or `docker` run one after another (unless the only shared resource is `database` and each run gets its own database), because subagents cannot coordinate when they run tests; this is stricter than the spec's MAY and meets its SHALL. Rejected: a hook logging edits per subagent (misses edits by commands, adds a hook); one check after all parallel groups (a collision would surface late and with no owner) (change `add-subagent-execution`). |
| R56 | **Two agent definitions**: `task-implementer` for every code edit of apply (groups, replacements, collision, review and E2E fixes, writing the E2E tests, the full suite) and `change-verifier` for verify (no Edit or Write, changes no file), both `model: inherit` with the model passed per call (R51). Code reading at other stages uses Claude Code's built-in `Explore`. Rejected: one definition per role (same rules and tools, more files to keep in sync) (change `add-subagent-execution`). |
| R57 | **Optional `## Subagent runs` section** in `apply-report.md`, one line per run (`<group, fix: <what> or full suite> — <tasks> — <model> — <test result>`), the same as the progress line in the chat. `check-apply-report` accepts it and never reports on it, present or not (change `add-subagent-execution`). |

## 2026-11-25 — Planning without stops

Why: developers complained that a feature takes too long. In a measured feature about 5 h 50 m of 15 active hours
were waits for answers; planning stopped after every artifact for `/opsx:continue`, and every round ended with a
`Looks correct` that developers gave without reading the summary. Change `streamline-planning`. Replaces R16's
three-choice menu and, for the changes it covers, the four rounds and the summary confirmation of the question
protocol.

| # | Decision |
|---|---|
| R58 | **Version gate 0.6.0 for the planning rules**: `usesNewPlanning` in `lib/project.mjs`, stamped 0.6.0 or later (R39; a pre-release counts as its base version, like R52) and on `clarify` or `lean`. Every hook and check asks this one function; earlier and unstamped changes and the test-case schemas keep their rules. Rejected: a project setting, since the automatic continuation is always on (change `streamline-planning`). |
| R59 | **A `Stop` hook continues planning**: `planning-continue.mjs` answers `{"decision": "block", "reason": …}` with the next step from `openspec status --change <name> --json` (the next artifact, or on `clarify` the round it depends on), only for the change the session wrote an artifact of. It lets the turn end on a blank answer, awaited screenshots, a changed answer, complete planning, a wait or a pause, and after two blocks in a row for the same step (Claude Code does not limit repeated blocks, verified in `docs/openspec-facts.md` K12–K17). Rejected: editing the generated `continue` skill (doctor reports edited skills, an update overwrites them) and a kit command the developer types (change `streamline-planning`). |
| R60 | **Session state outside git**: one JSON file per Claude Code session id in `<tmp>/sdd-kit-planning/` (`lib/session-state.mjs`), recorded by artifact-feedback when an artifact of a covered change is written. The agent marks a wait or a pause with `bin/planning.mjs wait|pause|resume`, which writes every session file of the project working on the change; a `wait` ends with the developer's next message (`UserPromptSubmit` hook `planning-prompt.mjs`), a `pause` only with `resume`. Nothing is stored in the change. `npm test` points the temporary folder at its own folder (`tests/helpers/isolate-tmp.mjs`) (change `streamline-planning`). |
| R61 | **Answers lock `answers-lock.json`** in the change folder (`lib/answers-lock.mjs`), `clarify` only: per written artifact a SHA-256 of the answers of the rounds it was written from (Main for the proposal; Main and Technical for the specs, the design, the verification plan and the tasks) and of each answer, spaces at the ends ignored. answers-gate blocks later artifacts and task check-offs while an entry differs and names the questions and artifacts; restoring the answer clears it, rewriting the artifact renews its entry; `check-answers` reports it, and apply runs it before the first task and each task group. Rejected: hashes in `.openspec.yaml` (the kit's YAML reader handles flat keys only) (change `streamline-planning`). |
| R62 | **One protocol `openspec/protocols/planning.md`** holds the new rules: the automatic continuation and its stops, wait and pause, the two fix attempts on an artifact check, the rounds, the answer mode, a changed answer, mockups, spec review findings, the digest, the end of planning, recommendations and depth levels. `questions.md`, `ui-inventory.md`, the `clarify` and `lean` instructions and the kit block of `config.yaml` point to it for changes stamped 0.6.0 or later and keep their text for earlier ones; the pointer names the schemas it applies to, so the instructions `clarify` shares with the test-case schemas stay equal (R11) (change `streamline-planning`). |
| R63 | **Two rounds without a confirmation**: Main (before the proposal), Technical (before the specs: their completeness and the design forks) and Apply. A round is closed when it holds a question or `No questions.` and no blank answer; `roundStatus()` reports it as confirmed, so `check-grounding` and `check-ui` need no rule of their own. The clarifications file gets `Depth: low|medium|high`, `Answer mode: chat|file|discussion` and `Recommended: <letters> — <reason>` under a question, whose letters must be options of that question (`check-answers`). No Design or Verification round; the design is still always written (change `streamline-planning`). |
| R64 | **The starter menu asks the depth level**: `schema-starter.mjs` keeps blocking an unnamed `openspec new change` and tells the agent to ask `low`, `medium` (recommended) or `high`, rerun with `--schema clarify` and write `Depth: <level>`. The test-case schemas leave the menu but still work when named. Replaces R16's three choices (change `streamline-planning`). |
| R65 | **Two spec reviewer runs**: `test-cases-run-limit.mjs` also counts `spec-reviewer` runs of covered `clarify` changes in `reviews/spec-review-runs.json`, blocks a third run on the same specs and a second one after a first review without findings, and allows one more run when the specs' entry of the answers lock changed (specs rewritten after a changed answer) (change `streamline-planning`). |
| R66 | **Agent behaviour stays protocol text**: the digest, the UI decisions shown before the proposal, fixing spec review findings, the investigation per depth level, `Why this is asked:` naming what depends on the answer, recommendations only with a basis and the end-of-planning message are rules in `planning.md` without scripts; tests assert that the protocol and the instructions state them. No waiting notification ships with the kit; the guide recommends Claude Code's built-in notifications (change `streamline-planning`). |

## 2026-11-26 — A faster end of apply

Why: on a measured feature the end of apply (full suite, test review fixes, E2E stage) took about three hours,
half of it E2E: 18 tests, a second application start and a new subagent for every fix. E2E runs made developers'
machines lag, full E2E reruns were made while one test was fixed, and a subagent started for a
command run or for each single fix cost a cold start every time. Change `faster-test-stage`. Narrows R56: the
full suite is no longer a `task-implementer` run.

| # | Decision |
|---|---|
| R67 | **Two Playwright workers** passed by `e2e-run.mjs` (`E2E_WORKERS` or a `--workers` / `-j` argument of the developer wins; an invalid value records no run), `reuseExistingServer: true` in the protocol's config, E2E never beside another suite, and only the failing tests rerun while they are fixed, with one full run at the end. **The main agent runs the full suite itself**; a subagent is started only for a failing command, with its output, two fix attempts. **One fix subagent per test review and per E2E run**, the E2E one rerunning its own tests, three attempts per test. No version gate: the rules only remove work and apply to every change stamped 0.5.0 or later. Rejected: a worker setting in the project's `playwright.config` (existing configs would need an edit). A narrower E2E selection (only scenarios where a business rule crosses the interface and the backend) was considered and rejected by the owner: it removes interface-to-backend checks; every scenario that goes through the interface keeps its E2E test (change `faster-test-stage`). |

## 2026-11-26 — OpenSpec 2.2.0

Why: the kit was pinned to OpenSpec 1.15.0 while 2.2.0 was out. OpenSpec 2.x writes no `/opsx:*` command files,
keeps one copy of each skill in `.agents/skills/` linked from `.claude/skills/`, installs skills machine-wide
unless told otherwise, and validates scenario steps and grown MODIFIED requirements; on 2.2.0 the kit's install
failed and the kit named commands that no longer exist. Change `upgrade-openspec-2`. Replaces R10's pin and its
"a MODIFIED requirement over 500 characters only warns".

| # | Decision |
|---|---|
| R68 | **OpenSpec pinned to 2.2.0, kit 0.8.0, Node 22.12.** The kit schemas take the 2.2.0 `spec-driven` text verbatim as a prefix (pristine copy in `fixtures/upstream/spec-driven-2.2.0/`), `xdg/openspec/config.json` drops the retired `delivery` field, and facts are re-verified in `docs/openspec-facts.md`. The kit needs Node 22.12 or newer, the minimum of the OpenSpec npm package: doctor compares the full version and reports an older Node as an error, `engines` is `>=22.12`, the CI matrix is `[22, 24]` (change `upgrade-openspec-2`). |
| R69 | **Skills in the project, set twice, and an empty temporary HOME.** The installer runs `openspec init --scope project` and writes the top-level key `skillsScope: project` into `openspec/config.yaml` (outside the kit block; kept on update, removed by uninstall only when the installer added it); `bin/openspec.mjs` adds `--scope project` to an `init` that names none. The flag covers the first `init`, the key stops the one-time terminal question of `update`. Because 2.2.0 `update` always refreshes skills it finds in `~/.agents/skills/` and writes `~/.local/share/openspec/projects.json` (facts W14, W16), every OpenSpec process the kit starts (installer, `openspec.mjs`, drift check) runs with `HOME` on an empty temporary folder and `XDG_DATA_HOME`/`XDG_STATE_HOME` inside it, removed afterwards (`openspecEnv`/`runOpenspec` in `lib/project.mjs`). Rejected: the flag alone (a developer in a terminal could still pick "global"); narrowing "nothing is written outside the project" to a home without OpenSpec skills (change `upgrade-openspec-2`). |
| R70 | **Versioned skill files and links.** D6 holds for 2.x: `.agents/skills/` (with `.openspec-target` and the `openspec` router) and the `.claude/skills/openspec*` links are committed. The kit's `.claude/` rules end with `!.claude/skills/openspec` and `!.claude/skills/openspec-*` without a trailing slash, so links and folders both match; a line ignoring `.agents/` as a whole is disabled like the `.claude/` one and replaced by `.agents/*` plus negations for the OpenSpec skills. The router skill stays as OpenSpec ships it. Rejected: committing only `.agents/skills/` and recreating the links (a colleague would not get the skills from a pull); native Windows link handling (a non-goal) (change `upgrade-openspec-2`). |
| R71 | **No `/opsx:*` wrappers.** Every kit protocol, schema instruction, hook message, spec and document names the OpenSpec skills (`/openspec-new-change`, `/openspec-continue-change`, `/openspec-apply-change`, `/openspec-archive-change`, …) by one mapping; a test searches an installed kit for `/opsx:`. Archived changes and earlier entries of this log keep their text. doctor warns about every file left in `.claude/commands/opsx/` (OpenSpec 2.x keeps edited ones), and `sdd-kit update` from a kit pinned to OpenSpec 1.x lists the active changes and names the skills that continue them, then updates. Rejected: thin `/opsx:*` command files calling the skills (two names for one step, and files OpenSpec no longer manages) (change `upgrade-openspec-2`). |
| R72 | **Skill drift through OpenSpec's dry run.** One module `lib/skills.mjs` (`skillDrift`) for doctor and session-start: with the pinned CLI it runs `openspec update --dry-run --json` with the kit profile, an empty temporary HOME and a 10 s timeout, and every `changes[]` entry is drift (`notes[]` are not); a non-zero exit, a timeout or unreadable JSON is a warning, never an error. A missing CLI or another version falls back to the file check (`openspec-propose` present, `openspec-continue-change` missing). Session start costs about 0.8 s more. Rejected: two copies of the check; the dry run in doctor only (change `upgrade-openspec-2`). |
| R73 | **Stamp-gated `check-specs` rules mirroring `openspec validate` 2.2.0.** A scenario without a WHEN/GIVEN or without a THEN step (the patterns of `scenarioStepCoverage`), and a MODIFIED requirement over 500 characters and longer than the same requirement in the main spec, are errors on changes stamped 0.8.0 or later (`SPEC_STEPS_VERSION` in `lib/project.mjs`, compared like R52 and R58) and warnings on earlier or unstamped ones, so a change in flight does not start failing after an update. A MODIFIED requirement over 500 characters that did not grow, or has no main-spec counterpart, warns. artifact-feedback also runs `check-specs` when `design.md` is written. Rejected: an error only when a requirement crosses 500 (such a spec would pass the kit and fail `validate --strict`) (change `upgrade-openspec-2`). |

## 2026-12-02 — Fewer E2E tests

Why: every `e2e` case and every listed scenario got a Playwright test that stayed in the project for good. In a
project with backend and frontend tests this duplicated them: the E2E folder grew with every change, a full run took
long, and tests broke on interface edits. E2E should check only what the tests below the interface cannot: that the
frontend and the real backend work together on the user's main path. Change `fewer-e2e-tests`. Replaces the part of
R67 that rejected a narrower E2E selection.

| # | Decision |
|---|---|
| R74 | **E2E only for the frontend with the real backend, gated on 0.9.0.** On changes stamped 0.9.0 or later (`versionAtLeast` of `lib/project.mjs`, a pre-release counting as its base version) a case carries `e2e`, and a `clarify` / `lean` scenario is listed for E2E, only for the main path, access rights on a screen or data updated across screens; validation, boundary values, calculation variants, sorting and filters are `automated` only. One to three per capability is a guide: with more the agent shows the list with a reason each. The rule is protocol text (`e2e.md` §6, `test-cases.md` §2, `questions.md` §3); the only enforcement is the AI QA reviewer's `major` finding for an unneeded `e2e` label. Earlier and unstamped changes keep every interface scenario. Replaces R67's "every scenario that goes through the interface keeps its E2E test" (change `fewer-e2e-tests`). |
| R75 | **UI mode: one `e2e` case per scenario of a built element on 0.9.0.** `check-test-cases` requires at least one `e2e` case under a scenario an `in scope` or `mock` element names (the error names the scenario and the element) instead of `e2e` on every such case; below 0.9.0 the per-case error stays. The reviewer never reports the only `e2e` case of such a scenario, so the check and the review cannot disagree. Rejected: the UI rule winning, every UI case keeping `e2e` (change `fewer-e2e-tests`). |
| R76 | **Pruning after the archive, by the agent with the developer's consent.** A PostToolUse hook `e2e-prune-reminder` reminds after a successful `openspec archive` of a change with E2E; `bin/e2e-prune.mjs` lists the change's tests from its `e2e-runs.json` with their coverage below the interface (same `@case` / `@scenario` reference outside the test folder) and the tests left for later by open changes, and changes no file; the agent splits keep (main path, tagged `@regression`) and delete, deletes only after consent (a "not covered" test only by name), never copies a deleted test, keeps `e2e-runs.json`, and records `## Pruning` (`done` / `postponed`) in the archived `e2e.md`, checked by `check-e2e` in format mode. `/sdd:e2e-prune [<archived-change>]` runs it on accumulated tests. A test file recorded by any change's run is a test's own file, so pruning invalidates no result of an open change. "Never delete a test" holds until the archive. Rejected: automatic deletion; a Stop hook that holds the turn until a record exists; the record in `apply-report.md` (change `fewer-e2e-tests`). |

## 2026-12-11 — The Hub of client answers

Why: many clarifying questions can only be answered by the client. The developer copied them into a messenger and
copied the answers back by hand: slow, answers lost in the chat, long questions with options hard to read there.
A website, the Hub, lets the client answer by one link; this change builds the kit side and the contract the Hub
implements. Change `hub-client-answers`.

| # | Decision |
|---|---|
| R77 | **An optional Hub module, off without `SDD_HUB_URL` and `SDD_HUB_TOKEN`.** With either variable missing (empty, or an unexpanded `${…}`) every hook returns at once and every tool and command answers "Hub is not configured". The contract is `docs/hub-api.md`, versioned by the header `X-SDD-Hub-API: 1`; a Hub that needs a newer kit answers 426. The token is sent only as a bearer header, never written to a file or a message. The Hub website lives in its own repository; the kit depends only on the contract (change `hub-client-answers`). |
| R78 | **Upload at the end of a turn, notices before a message, hooks that never write.** A Stop hook uploads every active clarify-family change with a `clarifications.md` whose files changed since its last upload from this working copy (all files, `sources/` included, and the parsed questions), 3 s per request and 10 s in all; SessionStart and UserPromptSubmit ask once (3 s) for unpulled answers and name the changes active here. A failure is one line per kind per session; a Stop hook's notice reaches the agent with the next prompt. No hook writes into a change. Rejected: an upload after each edit; an opt-in per change (change `hub-client-answers`). |
| R79 | **Only the pull writes client answers, with a three-way rule.** The pull (`hub_pull` or `hub.mjs pull`) writes `<answer> (client)` into the `[Answer]:` tag when the repository answer is blank or equal to the last synced value, keeps one equal to the client's, and reports any other as a conflict; a question whose text changed after the client answered, an invalid letter or a missing question is not written. The developer settles each (`hub_settle`, keep the repository answer or take the client's); the agent shows both values and never decides. A pulled answer counts like any other answer: the agent analyses it and goes on planning, and `answers-lock.json` catches one an artifact was written from. The rules are protocol text (`openspec/protocols/hub.md`, pointed to from the config block). Rejected: pulling in a hook (a write the agent did not ask for); the agent settling conflicts (change `hub-client-answers`). |
| R80 | **A local MCP server without dependencies, registered in `.mcp.json`.** `hub-mcp.mjs` speaks JSON-RPC over stdio by hand (R8) and offers `hub_upload`, `hub_url`, `hub_status`, `hub_pull`, `hub_settle`, the same code path as `hub.mjs` and the hooks; results never hold a file's content or the token. The installer merges the `sdd-hub` entry into the project's `.mcp.json` whether the variables are set or not (the entry reads them through `${SDD_HUB_URL:-}` references), stops on invalid JSON before any write, and uninstall removes only its entry. No tool creates, changes or closes a client link: choosing what the client sees is the developer's, in the Hub (change `hub-client-answers`). |

## 2026-12-15 — Only the change's own tests

Why: at the end of apply the kit required a full-suite run over every test of the project. In a real
meta-repository change it took about 7.5 of about 11 hours (a frontend integration suite of 1908 tests about 5
hours, the backend 20 to 50 minutes), while the change's own tests took 11 minutes. The E2E stage also ran every
test of the E2E folder, the tests of other changes included. Apply must run only what the change touched; the
project's CI still runs the full suite on the pull request. Change `own-tests-only`. Replaces the full-suite part of
R67 and the 0.7.0 gate of the one-file rule.

| # | Decision |
|---|---|
| R81 | **Own test files only, on every change, with no stamp gate.** During and at the end of apply, for unit, integration and E2E tests, only the change's own test files run: the test files it created or changed and the existing test files of the code it changed, each with the one-file command of `openspec/test-commands.md` (or the project's instructions without one), never a folder of tests or the full suite. Every implementation subagent (task group, replacement, collision, review and end-run fixes) follows it. The "Earlier changes" exception (stamps below 0.7.0 or none) is removed: the rule only removes work, so changes in flight switch to it at the kit update. Rejected: a gate on a new stamp, which would keep in-flight changes on hours of full-suite runs (change `own-tests-only`). |
| R82 | **One end run, then E2E once with only the change's E2E files.** After the last task group the main agent runs all the change's own test files once with the quality checks; failures go to one fix subagent, and afterwards only the failing files run again, never a second run of all of them. The E2E stage then runs once, every run through `e2e-run.mjs` with the change's E2E test files after `--` (the files of the `Tests:` folder that hold a test referencing its cases or scenarios), never the whole E2E folder; while tests are fixed only the failing ones rerun, then one run of the change's E2E files proves the stage. The `Subagent runs` line of the end run is `own tests`. Rejected: an E2E run after each task; a final run of the whole E2E folder (change `own-tests-only`). |
| R83 | **The full suite only on the developer's request, its duration said first; the guard kept.** The agent runs the full suite only when the developer explicitly asks for it, and first says how long it takes (the duration of the `Full suite:` line of `openspec/test-commands.md`, or that none is written). Its absence never blocks apply or the archive; no gate checks a full-suite result. `Full suite` stays an optional line of the file. The hook `test-run-guard` still blocks the `Full suite` command inside a `task-implementer` subagent and a long one started in the foreground; only its message changes. Rejected: dropping the guard; requiring the full suite before the archive (change `own-tests-only`). |

## 2026-12-19 — Session profiler

Why: the speed-up work needs numbers, not impressions: where the hours and the tokens of a change went (stages,
model, tools, test runs, subagents, hooks, waiting for a human) and whether a kit release made a similar feature
faster or slower. Claude Code's session logs hold these facts. Change `session-profiler`.

| # | Decision |
|---|---|
| R84 | **A maintainers' profiler in `profiler/`, outside the kit.** `node profiler/profile.mjs report` reads the Claude Code session logs of one change (sessions whose tool calls name its folder or a `--change` argument, counted from the first to the last such call, with the subagents that start inside) or named session files, and prints a Markdown report; `--out` also writes `report.md` and `profile.json` (format version 1). `compare` puts two results side by side and marks growth over 10 %. Each moment of a counted part gets one kind of time by a fixed priority, so the kinds add up to the elapsed time; a pause over the break threshold (30 minutes, `--break-after`) is a break, not waiting. The waste thresholds are fixed (a change of one is a new format version) so two reports compare. Outputs hold only numbers, times, names, paths and commands masked and cut to 120 characters, never a prompt, an answer or file content. Plain Node.js 22, no dependencies; the installer copies only `kit/`, so no project gets it, and `docs/how-it-works.md` is unchanged. Rejected: real logs as test fixtures (they hold client data); charts or HTML; reading the session's project for its test commands (it may be gone) (change `session-profiler`). |

## 2026-12-19 — The test-case schemas removed

Why: the kit carried two test-case schemas, their protocols, the AI QA reviewer, a check, hook rules and the code
that read test cases in the E2E stage, but only 16 of 289 changes of the main client project used them, and the
starter menu has offered only `clarify` since 0.6.0. Every agent reads these texts and every maintainer keeps them in
step. The owner decided to remove everything QA and keep only what is used. Change `remove-qa-schemas`. Replaces R11,
R64's "still work when named", R75, and the test-case parts of R65, R74 and R76.

| # | Decision |
|---|---|
| R85 | **Two kit schemas, `clarify` and `lean`.** The schemas `clarify-ai-qa` and `clarify-qa`, the protocols `test-cases.md` and `review-test-cases.md`, the `test-cases-reviewer` subagent, `check-test-cases.mjs`, `lib/test-cases.mjs` and every test-case branch of the hooks, checks and libraries are deleted (owner decision). The run limit of the spec reviewer stays, in a hook renamed `review-run-limit.mjs`; the settings merge replaces the old hook entry and the manifest deletes the old file. The E2E stage, the E2E pruning and `e2e-run.mjs` work only from the scenarios listed in `e2e.md` (and the `e2e` plan rows of a meta-repository change). Rejected: keeping the schemas one more release (change `remove-qa-schemas`). |
| R86 | **`update` stops on an open change of a removed schema.** Before any write, `sdd-kit update` reads the `schema:` line of the `.openspec.yaml` of every folder of `openspec/changes/` except `archive/`; when one is `clarify-ai-qa` or `clarify-qa` it names each such change, says how to go on (archive it first, or switch it to `clarify` and delete its `test-cases.md`) and exits 1, with or without `--yes`, without a prompt. A change without a readable `schema:` line is skipped; `install` and `uninstall` are not guarded. Rejected: going on with a warning, because the change would then fail at its next step with an unknown schema (change `remove-qa-schemas`). |
| R87 | **Archived test cases and `@case` lines left as they are.** Archived changes with a `test-cases.md` and tests with `@case` references are not rewritten; the kit no longer reads, checks or warns about them. Rejected: the update rewriting `@case` into `@scenario` references (change `remove-qa-schemas`). |

## 2026-12-20 — A lighter test loop

Why: in the main client project tests, quality checks and the polling of background runs took about a third of the
active time of a change and more than half of the agent's work. Task-group subagents ran full quality checks the kit
did not ask for (296 runs, 157 minutes), repeated test runs only because `| tail` or `| grep` had cut the output (89
runs, 127 minutes), polled background runs they were never told had ended (up to 98 minutes per change) and read the
whole testing protocol each time (59 reads, about 188 000 tokens). Change `lighter-test-loop`.

| # | Decision |
|---|---|
| R88 | **A lighter test loop, on every change, with no stamp gate (as R81).** `openspec/test-commands.md` accepts an optional `Quick check` item with `<files>` (an item without it counts as none), which the agent never proposes; a `task-implementer` subagent runs it once after its tests pass on the files it created or changed, with two fix attempts of its own and the stop "failing check", and runs no other quality check; the project's full quality checks run once, in the end run. Every test and quality-check run of apply writes its full output to a new log file in the system temporary folder, read instead of piped into `tail`, `head` or `grep`, and no command runs again only to see more output. A subagent never uses the failed-only command and runs every test run and quick check in the foreground with the 10-minute Bash limit; a command written as longer than 10 minutes, or a run that reaches the limit, ends it with the stop "run cut at the time limit", which the main agent handles like a command that does not work and never moves to the background itself. The subagent's test rules live in the section `## Tests` of `task-implementer.md`, so it no longer reads `testing.md`. Text rules only, no new hook; the `test-run-guard` message drops "or only the failed tests". Rejected: a gate on a new stamp, which would keep changes in flight on the slow loop; a separate protocol file for subagents; `mktemp` for log names (its options differ between Linux and macOS) (change `lighter-test-loop`). |

## 2026-12-20 — A test bench for kit versions

Why: a kit version was tested only on live client projects, which is slow and not repeatable. The profiler shows
where time and tokens go, but it needs real sessions. A release needs the same work run on the old and the new kit,
with a check that the result is still right. Change `test-bench`.

| # | Decision |
|---|---|
| R89 | **A maintainers' bench in `bench/`, outside the kit.** `node bench/bench.mjs run [--kit <git-ref>]` runs three fixed features (a small API fix on `lean`, a backend feature and a feature with UI and E2E on `clarify`, depth `medium`) on a fixed web project in `bench/project/` (a Node API, the page it serves, `node:test` and Playwright tests), one after another, each on a fresh copy with one git commit, `npm install` and the kit of the ref installed before the agent starts. No human answers: each feature has an `answers.md` whose entries match words of the question title or of the agent's last chat message; with no matching entry the bench takes the option marked recommended, else the first option, and logs every answer with its source. The state of the change on disk drives the run (blank answers, `openspec status` of the planning artifacts, open tasks, `apply-report.md`, the archive folder), never the wording of the agent's messages; planning is one session, apply, verify and archive a second. The agent runs with all permissions skipped, in a copy outside the repository; the bench refuses a work folder inside it. Each feature has limits checked between turns (40 USD, 120 minutes, 40 turns per stage by default); a feature that hits one stops and the run goes on. Grading uses hidden acceptance tests per feature, copied into the project only after the feature ends, plus the change state: `pass` needs the change archived, every task done and every acceptance test passing. Results (run log, session logs, grade, the profiler's report, a summary) go to `bench/results/`, which git ignores; `compare` refuses two runs of different models. Plain Node.js 22, no dependencies; the installer copies only `kit/`, so no project gets it, and `docs/how-it-works.md` is unchanged. The repository's tests use a stub agent and never call a model. Rejected: a second agent playing the developer (its answers differ between runs, so runs would not compare); reading the agent's last message to find the stage (the wording changes between kit versions); a kit command installed into projects (metrics stay out of the installed kit) (change `test-bench`). |

## 2026-12-20 — OpenSpec 2.4.1

Why: the kit was pinned to OpenSpec 2.2.0 while 2.4.1 was out (2026-12-12). Between them came lifecycle actions
(2.3.0), presets and dedicated store checkouts (2.4.0), and fixes (2.4.1). The built-in `spec-driven` schema and its
templates are unchanged, and so are the validator's rules. The owner asked to move to the latest version. Change
`openspec-2-4-1`.

| # | Decision |
|---|---|
| R90 | **OpenSpec pinned to 2.4.1, kit 0.14.0.** `openspecVersion` in `kit/openspec/tooling/kit.json` is 2.4.1; the pristine schema copy moves to `fixtures/upstream/spec-driven-2.4.1/` with the same content, and facts are re-verified in `docs/openspec-facts.md`. The kit schemas and `check-specs` are unchanged: the 2.4.1 `spec-driven` text and the `openspec validate` rules are the same as in 2.2.0. Lifecycle actions, presets and dedicated store checkouts are not adopted yet: projects may use them, and the kit neither blocks nor relies on them; `lint-kit` accepts their settings (`lifecycle`, `presets`, `store` as a map with `id` and `checkout`, a change's `preset`; facts C1, C8, C11). Two fixes found while re-checking the facts: `openspecEnv` also drops `CLAUDE_CONFIG_DIR` and the other agent home variables of OpenSpec's skills library (facts W18), since an empty temporary `HOME` does not move the Claude links of a global skill install (R69 did not hold with that variable set, on 2.2.0 too). 2.4.1 `init --scope project` writes `skillsScope: project` itself, without the kit's mark, so after a fresh install `uninstall` keeps that line (facts C10); accepted, the line is OpenSpec's own. Rejected: adopting lifecycle actions, presets or dedicated store checkouts in the same change (change `openspec-2-4-1`). |

## 2026-12-24 — Questions in the client's language

Why: the client reads the questions of a change in the Hub in the language of `clarifications.md`, which is the
team's language. A client who reads Azerbaijani cannot answer Russian questions. Change `hub-client-language`.

| # | Decision |
|---|---|
| R91 | **The session's agent translates the questions; the original stays the reference.** With the optional variable `SDD_HUB_CLIENT_LANGUAGE` (`az`, `ru` or `en`) the agent that writes a question translates its text, `why` and options in the same turn and saves them with `hub_translate` (or `hub.mjs translate`), so no translation API key is needed. The variable never switches the Hub module; an unknown value is one warning, never a stopped upload. The translations live in the change, `translations/<lang>.json`, each with a hash of its original (text, `why`, options); a changed original makes its translation stale, and it is not sent. A save checks the whole list and writes all or nothing. The upload gains the optional fields `clientLanguage` and, per question, `translation`; the question's own fields and `asked` in the answers always hold the original, so the pull's conflict check (R79) works as before. The fields are only added, so the API version stays 1: a Hub that does not know them shows the original. A missing translation never blocks: the question goes out in the original, and the upload result and a notice with the next developer message (once per session per original) name it. Answers are never translated and `clarifications.md` never changes for a translation. Rejected: translation by an outside API or in the Hub (a key and a second place that needs the context of the change); translated text in `clarifications.md` (the kit parses it, and the team reads it); translations only in the local upload record (lost for the other developers); `asked` in the client's language (every translated question would look changed); a hook that blocks the turn until all is translated (change `hub-client-language`). |
