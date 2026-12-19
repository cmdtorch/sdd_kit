<!-- sdd-kit: managed file. Do not edit; local changes are overwritten on kit update. -->
# Testing and verification protocol

Applies to changes on the `clarify` and `lean` schemas.

Every spec scenario is a promise. A test exists to prove one promise — never just to raise the test
count. A test that would still pass with the feature broken is worse than no test: it gives false confidence.

The kit does not know the project's stack and never runs the project's tests itself, except the E2E tests of
the E2E stage, which it runs through its own script (`openspec/protocols/e2e.md`). Use the project's own commands:
first those of `openspec/test-commands.md` (§8), then the project's instructions (README, CLAUDE.md, Makefile,
package scripts, CI config). Say which commands you used. If you cannot find how to run the tests, ask the
developer once and suggest writing the commands into CLAUDE.md.

## 1. Verification levels

| Level | What | When it runs |
|---|---|---|
| `unit` | a unit of logic in isolation (rules, calculations, validation) | during TDD, only the change's own test files (§5); again in the end run of the change's own tests (§6) |
| `integration` | several parts together through a real interface (an API call, a database, a component with its data layer) | during TDD, only the change's own test files (§5); again in the end run of the change's own tests (§6) |
| `manual` | a check that cannot be automated, or the extra check of a dangerous function | listed for QA in `apply-report.md`, never a task (`openspec/protocols/apply.md` §7) |
| full suite | the whole test suite of the project | only when the developer explicitly asks for it (§6), and in the project's CI |

The full user path through the interface is tested in the E2E stage (`openspec/protocols/e2e.md`), for the
scenarios listed in the change's `e2e.md`.

**Manual only with a reason.** A `manual` row of the plan (its "Manual reason" column) gives a reason that starts
with `cannot be automated:` or `dangerous:`, followed by the explanation, e.g. `cannot be automated: a new
developer judges whether the README is clear`. Difficulty or effort is never a reason: automate the check. Never
ask the developer whether a check should be automated or stay manual; decide by these rules. The kit's checks report a missing or malformed reason, and the
next artifact cannot be written until it is fixed.

**Dangerous functions.** A function is **dangerous** when it moves money (payments, payouts, charges, balances),
acts on many users or records at once, or deletes or changes data irreversibly. Sign-in, roles and access rights
alone do not make a function dangerous: a check that a user without the admin role cannot open the admin page
gets no `dangerous:` row. A dangerous scenario is tested automatically like any other (a `unit` or
`integration` row, or an E2E test) and gets an additional `manual` row whose reason names why it is dangerous —
e.g. a payout to the card of every user whose balance is above 1000, every hour: `dangerous: money, many users`.

Pick the **cheapest level that really proves the scenario**. Use `integration` when the risk is in how
the parts work together (permissions, persistence, serialisation, wiring), not for every validation rule.

## 2. `verification-plan.md`

```markdown
# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| inventory/sale-export | Accountant exports sales | Successful export | integration | yes | 3 sales across 2 months | — |
| inventory/sale-export | Accountant exports sales | Totals are rounded | unit | no | amounts 0.005, 0.015 | — |
| inventory/sale-export | Accountant exports sales | Export file opens in a spreadsheet | manual | no | the March file | cannot be automated: a person judges how the file looks in a spreadsheet |

## Exclusions

| Capability | Scenario | Reason |
|---|---|---|
| — | — | None. |

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| inventory/sale-export | Accountant exports sales | [Q3][Q14][D1] |

## Environment

- <what the tests need: services, seed data, feature flags>
- Running application: no
```

- **Every** scenario of every delta spec of the change appears in *Scenario coverage* or *Exclusions*.
  Use the exact capability path, requirement name and scenario name.
- `Level` is one of `unit`, `integration`, `manual`. A scenario may need two rows (for example `unit`
  for the rule and `integration` for the permission check).
- An exclusion needs a real reason, e.g. "behaviour unchanged, covered by existing test X". Being hard
  to test is a reason neither for an exclusion nor for `manual`: automate it.
- `Manual reason` is filled only on `manual` rows (§1); other rows have `—`.
- *Requirement trace* maps each requirement to its sources (`[Q<n>]`, `[D<n>]`, `[desc]`). This is the
  only place where spec items are tied to clarification answers.
- *Environment* ends with the line `Running application: yes` or `Running application: no`: `yes` when
  checks need the application running (integration checks through the running stack, or the E2E stage). With
  `yes` the agent runs the start check before the first task (`openspec/protocols/apply.md` §4).

## 3. Scenario markers

Every test that verifies a scenario carries a marker: a comment with the **capability path** and the
**exact scenario name**, on its own line, usually right above the test. It works in any language:

```python
# @scenario inventory/sale-export :: Successful export
def test_successful_export(...):
```

```ts
// @scenario inventory/sale-export :: Successful export
it('exports the paid sales of the period', async () => { /* ... */ });
```

- The format is `@scenario <capability-path> :: <Scenario name>`. Only indentation and a comment opener
  (`#`, `//`, `/*`, `<!--`, `--`, …) may come before it, and nothing after the name except a comment
  closer (`*/`, `-->`). A marker mentioned in prose or inside a string is not counted.
- One test may carry several markers (one per line). A scenario may have several tests.
- Helper tests without a marker are fine. Each test that comes from a spec scenario carries its marker,
  and so does each regression test for a bug in specified behaviour.
- The kit finds markers by reading the project files (git-tracked and untracked, not ignored, outside
  `openspec/`). Paths listed in `openspec/markers-ignore` (one pattern per line: `docs/`, `CHANGELOG.md`,
  `**/examples`) are skipped: use it for documentation or sample code that shows markers. Check them with
  `node openspec/tooling/checks/check-traceability.mjs --change <change> --markers`.

## 4. What a good test looks like

1. **Every `THEN` and `AND` of the scenario is asserted** on an observable outcome: the response body,
   a status *together with* the payload, state that can be read back through the public interface,
   text on screen, an emitted message.
2. **Assertions are specific.** Check exact values, not merely that something exists.
   - Weak: "status is 200" alone, "the result is truthy", "the list is not empty".
   - Strong: "the items are exactly `[{id: 7, total: "150.00"}]`".
3. **Error scenarios assert the error itself** — the status, error code or field, and message — not just "it failed".
4. **Test behaviour, not wiring.**
   - "The mock was called" is never the *only* assertion.
   - Do not mock the unit under test.
5. **Given data is explicit.** The test builds exactly the state the scenario's WHEN needs, with
   factories or seed data, so a reader can see why the outcome follows.
6. **Ask yourself: would this test fail if the feature were broken in the way the scenario describes?**
   If not, strengthen it.

## 5. During apply

On a change stamped 0.5.0 or later each task group is done by a `task-implementer` subagent
(`openspec/protocols/subagents.md`). The test rules of a `task-implementer` subagent are in the section `## Tests` of
`.claude/agents/task-implementer.md`; this section holds your rules as the main agent, and the rules both of you
follow, which the agent's `## Tests` also states.

- **TDD per task group:** write the tests for the group's scenarios first and watch them fail for the
  right reason, then implement and watch them pass, then refactor.
- **Own test files only, on every change.** On every change, stamped or not, and for unit, integration and E2E
  tests, a task group runs only its own test files: the test files it creates or changes and the existing test files
  of the code it changes, each with the one-file command of `openspec/test-commands.md` (§8), or with the project's
  instructions when the file has none. It never runs a whole folder of tests or the full suite. Example: a group
  that changes `api/orders.py` and writes `api/tests/test_orders.py`, in a folder `api/tests/` of 40 test files,
  runs `api/tests/test_orders.py` and the existing test file of `api/orders.py`, each with the one-file command, and
  neither the folder `api/tests/` nor the full suite. After a fix for a failing own test, rerun only the failing test
  files, each with the one-file command, and no wider run.
- **Fix subagents too.** Every other implementation subagent of apply (a replacement, a collision fix, a review fix,
  a fix after the end run) runs only the test files of its work, each with the one-file command, and no folder,
  failed-only or full-suite run: a subagent that strengthens the assertions of `api/tests/test_orders.py` after the
  test review runs `api/tests/test_orders.py` with the one-file command and no wider run. The subagents of the E2E
  stage keep running the E2E tests through `e2e-run.mjs`, with only the change's E2E test files
  (`openspec/protocols/e2e.md`).
- **Collisions.** When the changed-files check finds a collision (`openspec/protocols/subagents.md` §5), the tests of
  both groups are the own test files of each group, each run with the one-file command, with no folder or
  full-suite run. Example: group 3 changed a file in the area of the accepted group 2: run the own test files of
  group 2 and group 3 with the one-file command.
- **No wider run.** Tests outside the change's own test files (the rest of a folder, the full suite) do not run
  during apply: the end of apply makes one run of the change's own test files, and the full suite runs only when the
  developer asks for it (§6). The kit's hook `test-run-guard` blocks the file's `Full suite` command inside a
  `task-implementer` subagent. A subagent runs no quality check but the quick check of §8; the project's full
  quality checks (lint, types, build) run once, in your end run of the change's own tests (§6).
- **Test output in a log file.** Every test run and quality-check run of apply, yours or a subagent's, sends its full
  output (standard output and standard error) to a new log file in the system temporary folder, never under the
  project folder, with a name no other run uses, for example
  `make test FILE=api/tests/test_orders.py > ${TMPDIR:-/tmp}/sdd-<change>-<group or task>-<YYYYMMDDTHHMMSS>.log 2>&1`.
  Read the end of the log, or search it; never pipe a run into `tail`, `head` or `grep`. E2E runs through
  `e2e-run.mjs` do not change.
- **No rerun only for the output.** Never run a test command or a quality check again without an edit in between
  only to see more of its output: read more of the same log. Example: the end of the log of a failed run of
  `api/tests/test_orders.py` names one failing test but not its error message: search the same log for that test's
  error message, and do not run `api/tests/test_orders.py` again before you edit a file. A rerun without an edit is
  allowed after the environment was fixed: the run of `api/tests/test_orders.py` failed because the test database
  was not running, and after the environment stop the developer started it: run `api/tests/test_orders.py` again. It
  is also allowed after a wait for a shared test resource: groups 2 and 3 both name `Shared: database` and use one
  fixed test database, and group 3's run of `api/tests/test_cart.py` ended with "database is locked" while group 2's
  run held it: once group 2's run has ended, group 3 runs `api/tests/test_cart.py` again. And it is allowed after the
  developer's answer to a stop: a group stopped because its test needed a seed file, and the developer answered that
  the file is now in place: the new subagent that gets the rest of the group runs the group's failing test file
  again.
- **The failed-only command only while no subagent runs.** A subagent never uses the failed-only command: parallel
  groups share the working folder and the test tool's last-run state; after a fix it reruns the failing test files,
  each with the one-file command. You use the failed-only command only for your own reruns while no subagent runs,
  for example to rerun the failures of a full suite the developer asked for: ``Failed only: `make test-failed` ``
  without a duration runs in the background. While a subagent runs, rerun a failing file with the one-file command:
  the failing test file `api/tests/test_orders.py` of the collision check of groups 2 and 3, while the subagent of
  group 4 still runs, runs with the one-file command, not `make test-failed`. After the end-run fix you run the
  failing test files with the one-file command (§6).
- **Long runs in the background, for the main agent, on every change.** A test run is long when its command's
  duration in `openspec/test-commands.md` is 2 minutes or more, or when it is wider than single test files (the
  failed-only command, the full suite) and no duration is written. Start a long run with the Bash tool's background
  mode, end your step and read the result when the notice that it ended arrives. Never start it as a foreground
  command, and never wait for it with repeated sleep-and-check commands. Examples: a full suite the developer asked
  for, written as `— 12 min`, starts in the background, and its result is read when the run has ended; a failed-only
  command without a duration starts in the background; a one-file command written as `— 3 min` starts in the
  background in your end run of the change's own tests; a one-file command written as `— 1 min` is not long and runs
  in the foreground. A `task-implementer` subagent instead starts every run in the foreground with the 10-minute
  limit (the section `## Tests` of its definition). The hook `test-run-guard` blocks a long `Full suite` command of
  the file started in the foreground.
- **A subagent's time-limit stop.** When a subagent stops because a command is written as longer than 10 minutes or
  its run reached the 10-minute limit, handle it like the stop for a command that does not work
  (`openspec/protocols/subagents.md` §7); do not start that command in the background yourself.
- Gaps in requirements found while coding → `## Apply round` in `clarifications.md` (see `questions.md`).
  Do not guess.

## 6. End of apply

On a change stamped 0.5.0 or later the main agent runs the change's own test files itself and the fixes run in
subagents (`openspec/protocols/subagents.md` §8).

1. Run the `test-reviewer` subagent (`openspec/protocols/review-tests.md`) and fix its blocker and
   major findings.
2. **The end run of the change's own tests.** After the last task group make one run of all the change's own test
   files, the own test files of every group (§5), each with the one-file command, plus the project's quality checks
   (lint, types, build). Run no folder of tests and not the full suite. Example: group 1 wrote
   `api/tests/test_orders.py`, and group 2 wrote `web/src/orders.test.ts` and changed `web/src/cart.ts`, whose
   existing test file is `web/src/cart.test.ts`: run these three files, each with the one-file command, and the
   quality checks. The project's quality checks run here, once, also when `openspec/test-commands.md` has a
   `Quick check` item: with a README that names `make lint` and `make build`, run `make lint` and `make build` once.
   Start a run of the end run in the background when it is long (§5): a one-file command written as `— 3 min` starts
   in the background. Report the commands and their result to the developer. When a test fails, the failing files go
   to one fix subagent with the failing output (§7); it reruns only those files, each with the one-file command.
   Afterwards run again yourself only the failing files, each with the one-file command, and the failed quality
   checks, not the other own files: no second run of all of them. Example: the end run reports a failing test in
   `web/src/cart.test.ts` only: the fix subagent reruns `web/src/cart.test.ts`, and then you run
   `web/src/cart.test.ts` again, not the other own files; with ``One file: `make test FILE=<file>` `` and
   ``Failed only: `make test-failed` `` in the file, you run `make test FILE=web/src/cart.test.ts` after the fix
   subagent, and not `make test-failed`.
3. **The full suite only on request.** Run the project's full suite only when the developer explicitly asks for it.
   Before you start it, say how long it takes: the duration of the `Full suite:` line of
   `openspec/test-commands.md`, or that no duration is written. Example: with ``Full suite: `make test` — 12 min``
   say that it takes about 12 minutes, then start `make test`; with ``Full suite: `make test` `` and no duration say
   that no duration is written, then start `make test`. Start it in the background when it is long (§5). Its
   absence never blocks apply or the archive: when the developer did not ask for it, apply ends without a full-suite
   run and you tell the developer that the change is ready to archive.
4. Write `apply-report.md` (`openspec/protocols/apply.md` §7): every `manual` row under "Manual checks", with its
   steps, expected outcome and reason, dangerous checks first. QA performs them after the archive; they are not
   tasks.
5. **E2E stage**, when the change needs it (`openspec/protocols/e2e.md`), once, after the end run of the change's
   own tests and the quality checks, never after each task: E2E tests for the scenarios listed in `e2e.md`, run only
   with `node openspec/tooling/bin/e2e-run.mjs` and only the change's E2E test files, and in UI mode the comparison
   with the screenshots. When E2E is skipped, every scenario listed for E2E goes under "Not verified automatically"
   in `apply-report.md`; accepted cases go there too, with their reasons. Then ask the consent list
   (`openspec/protocols/apply.md` §8).
6. Run the archive checks yourself:
   `node openspec/tooling/checks/check-traceability.mjs --change <change> --markers`, and when the change has
   `e2e.md`, `node openspec/tooling/checks/check-e2e.mjs --change <change> --mode archive`.
7. Tell the developer the change is ready to archive (`openspec/protocols/apply.md` §9); the developer
   archives it with `/openspec-archive-change`. The archive gate checks that every task is done, every
   automated scenario has a marked test, the artifacts pass the kit checks, the test review is done and the
   E2E stage is complete (`Mode: skipped` never blocks). On a change with the kit version stamp it also checks
   `apply-report.md`: a missing test is accepted only for an entry of "Not verified automatically" with the
   developer's `Consent:`, and every such entry needs one. No gate asks for a full-suite run.

## 7. When something fails

- **Never weaken quality to get green.** Do not delete tests, skip them, mark them as expected failures,
  loosen assertions, lower thresholds or edit a test so it matches wrong behaviour. Change a test only
  when the test itself is wrong, and say why. Weakening a test needs the developer's explicit consent and goes
  under "Weakened tests" in `apply-report.md` (`openspec/protocols/apply.md` §6). An E2E test of an archived
  change is deleted only in the pruning of that change, with the developer's consent
  (`openspec/protocols/e2e.md` §13).
- **At most two fix attempts** per failure (an E2E test of the E2E stage gets three,
  `openspec/protocols/e2e.md` §8). Then stop and ask the human. Give the options and their
  consequences (cost, risk, what stays unverified). Giving up on a target is the human's decision,
  never yours.

## 8. The test commands file

`openspec/test-commands.md` holds the project's test commands. It is a project file, like
`openspec/project-tools`: the kit's install and update never create, change or delete it, and the kit's health
check says nothing about it.

```markdown
# Test commands

- One file: `make test FILE=<file>` — 1 min
- Failed only: `make test-failed`
- Full suite: `make test` — 12 min
```

- A command is a list item ``- <label>: `<command>` `` with the label `One file`, `Failed only`, `Full suite` or
  `Quick check`, optionally followed by ` — <n> min`, a whole number of minutes. The one-file command holds the
  placeholder `<file>`: with the file above, the test file `tests/orders.test` runs with
  `make test FILE=tests/orders.test`.
- The optional `Quick check` item holds a quality-check command for single files, with the placeholder `<files>`:
  ``- Quick check: `npx eslint <files>` ``. A `task-implementer` subagent runs it on the files it created or changed
  (the section `## Tests` of its definition): replace `<files>` with those files, separated by single spaces, each as
  a path relative to the root of the repository where the command runs: in a meta-repository the root of the group's
  clone. Example: in a meta-repository, a `[frontend]` group whose clone `frontend` lies in the folder `frontend/`
  changed `frontend/src/cart.ts` and `frontend/src/cart.test.ts`: it runs `npx eslint src/cart.ts src/cart.test.ts`
  in the clone. A `Quick check` item without `<files>` (``- Quick check: `make lint` ``) counts as no quick check. In
  a meta-repository each `## Repository: <name>` section has its own `Quick check` item.
- Every other line is free text and is ignored: a heading, notes, and an item without backticks
  (`- Full suite: make test` is no full-suite command). A duration in another form (`— 90 s`) counts as no
  duration. When a label appears twice in one section, the first item counts.
- A command without a duration is a run of unknown duration: above, the full suite is a run of 12 minutes and the
  failed-only run a run of unknown duration.
- The file holds test commands and, optionally, the quick check: no other quality-check command (lint, types,
  build), no start or stop command and no address of the application; those stay in the project's instructions. A
  draft for a project whose README names `make test` and `make lint` holds `make test` and no line for `make lint`.
- Never propose a `Quick check` item, neither in a draft nor in the ready message, also when the project's
  instructions name a quality-check command that accepts files: only the developer adds it. A draft for a project
  whose README names `make test` and `npx eslint <path>` holds no `Quick check` item. A file without the item lacks no
  command: a file with `One file:`, `Failed only:` and `Full suite:` items and no `Quick check` item gets no proposal
  in the ready message, also when the README names `npx eslint <path>`.
- The single line `none` means the developer declined the file: it holds no command.
- In a meta-repository the file is the root's, with one section `## Repository: <name>` per repository (a declared
  clone name or `root`), each with its own command items; items outside a section are ignored
  (`openspec/protocols/metarepo.md`). A draft has a section for every declared clone, and a `## Repository: root`
  section only when the root's instructions name test commands of the root itself. Never write a commands file
  inside a clone.

**Draft and confirmation.** When the file is missing, draft it from the project's instructions (README, CLAUDE.md,
Makefile, package scripts, CI configuration), show the draft to the developer and write it only after the developer
confirms: until the developer answers, the file does not exist. Write exactly the confirmed commands, with the
developer's corrections: when the developer answers that the full suite needs the flag `--reuse-db`, the
`Full suite:` command carries `--reuse-db`. When the developer declines, write the single line `none` and do not
propose the file in a later change. On a `clarify` change stamped 0.7.0 or later the draft is shown right after the
Main round (`openspec/protocols/planning.md` §14). A change stamped below 0.7.0 or without the stamp gets no
proposal of the file: find the commands in the project's instructions.

**Where a duration comes from.** A duration comes from the project's instructions or from the developer's words at
the confirmation: when the developer says that the full suite takes about 12 minutes, the `Full suite:` line ends
with `— 12 min`. When neither names a duration, the line has none. Run none of the project's test commands while
you draft the file, not even to measure a duration. A duration is written once: never update it from a real run.
A full suite written as `— 12 min` that takes 20 minutes stays `— 12 min`.

**A missing file or command never blocks.** When the file is missing, holds `none`, or lacks the command you need,
find the command in the project's instructions, as before, and go on: never stop for the file. In a meta-repository
a repository without a section is a missing command: a `[frontend]` group in a root file with a section for
`backend` only takes its commands from the meta-repository's instructions and goes on, and the ready message
proposes a `## Repository: frontend` section with the commands it used. On a change stamped 0.7.0 or later, unless
the file holds `none`, the ready message proposes the commands you used that the file lacks: a missing file, section
or line (`openspec/protocols/apply.md` §9); write them only after the developer confirms. Example: a file with a
`Full suite:` line and no `One file:` line, and a README that runs one file with `make test FILE=<path>`: run the
file with the README's command, and the ready message proposes adding ``One file: `make test FILE=<file>` `` to the
file. A file with the single line `none` gets no proposal.

**A command that does not work.** A command of the file does not work when the shell or the tool it calls rejects
the command itself before the project's tests are loaded: the command is not found, an option is unknown, a task or
target is missing. Then stop (`openspec/protocols/apply.md` §2): show the developer the command and its output, and
wait. Do not replace the command and do not edit the file on your own. Example: the one-file command ends with the
error "unknown option --reuse-db" before any test runs: stop and show the developer the command and that error;
`openspec/test-commands.md` stays unchanged. When the developer answers with the corrected command, write it into
the file and go on with the stopped work. The same holds for the quick-check command when the shell rejects it before
any file is checked: ``Quick check: `npx eslnt <files>` `` answers "command not found". A `task-implementer`
subagent that meets such a command ends with a stop report; the main agent asks the developer
(`openspec/protocols/subagents.md` §7).

- When the command runs the tests and some of them fail, those are failing tests, handled with the fix attempts of
  §7, not this stop.
- An error in the project's code or tests (an import, syntax or collection error), for example an import error in
  the file the group has just changed, is a failing test too: fix the code, not the command.
- A command found in the project's instructions, not in the file, that does not work is handled as before: look
  for the right command in the instructions, and ask the developer once when you find none.
