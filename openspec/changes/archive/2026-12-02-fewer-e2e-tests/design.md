# Design

## Context

- The E2E stage is described in `kit/openspec/protocols/e2e.md`; its record `e2e.md` is parsed by `lib/e2e-record.mjs`, its runs `e2e-runs.json` by `lib/e2e-runs.mjs`, and `checks/check-e2e.mjs` checks both (format mode after every write, archive mode from `hooks/archive-gate.mjs`) [desc].
- `check-e2e` and the archive gate only ever look at active changes: `locateInChange` ignores `archive/`, and `doctor` runs no E2E check. So the rule "coverage only before the archive" already holds; this change pins it with tests and keeps it so [desc].
- The archive gate is a PreToolUse hook on `openspec archive`; `archiveTargets(command)` in `archive-gate.mjs` already finds the change names in a shell command. `/openspec-archive-change` is an OpenSpec skill the kit does not edit [Q1].
- `lib/markers.mjs` collects `@scenario` and `@case` references with their files, honouring `openspec/markers-ignore` and an `under` folder [Q2].
- Result validity in `check-e2e` treats a test-folder file as a test's own file only when a run of the checked change recorded a test in it; any other changed file of the folder is shared and invalidates every result [desc].
- Kit versions gate behaviour through the stamp `x-sdd-kit` (`lib/project.mjs`), compared like the existing stamp-gated rules [Q5].

## Goals / Non-Goals

**Goals:**
- The planning rules for `e2e` labels and listed scenarios, the 1–3 guide and the reviewer's `major` finding, all for changes stamped 0.9.0 or later [desc][Q3][Q5].
- A pruning step after `openspec archive` and a command `/sdd:e2e-prune`, both driven by one read-only kit script and one protocol section [Q1][Q4].
- Pruning never invalidates the E2E results of an open change [desc].

**Non-Goals:**
- No change to `e2e-run.mjs`, `retries: 0`, the data rules or accepted cases [desc].
- No change to the QA stage, the test-case schemas' existence, `design.md` being required, or tests below the interface [Q6].
- No automatic deletion: the kit lists, the AI edits test files after the developer's consent [Q4].

## Decisions

### D1. A PostToolUse hook reminds after a successful archive

New hook `kit/openspec/tooling/hooks/e2e-prune-reminder.mjs`, registered in `kit/claude-settings.fragment.json` under `PostToolUse` with matcher `Bash`, and added to the hook list `doctor` checks [Q1].

- It takes the targets of `archiveTargets` (moved from `archive-gate.mjs` to `lib/project.mjs`, so both hooks share it) [Q1].
- A target counts as archived when `openspec/changes/<name>` no longer exists and `openspec/changes/archive/` holds a folder `<date>-<name>` (the newest one when several match). A failed or blocked archive leaves the active folder, so no reminder [Q1].
- When that folder's `e2e.md` has a mode other than `skipped` and a `Tests:` folder, the hook adds context: the archived change, the command `node openspec/tooling/bin/e2e-prune.mjs --change archive/<date>-<name>`, and `openspec/protocols/e2e.md` §13. It never blocks and never changes a file [Q1][Q8].
- Alternative rejected: a Stop hook that holds the turn until a record exists [Q8].

### D2. `bin/e2e-prune.mjs` lists, never deletes

`node openspec/tooling/bin/e2e-prune.mjs --change archive/<name> [--json]` prints the change's tests for pruning; `--pending` lists the archived changes to prune. It writes no file [Q2][Q4][Q9].

- **The change's tests** are the distinct (file, title) pairs of its `e2e-runs.json` whose file still exists and still holds the title text; each keeps its recorded references [Q9].
- **Kind**: `snapshot step` when it has no reference (the visual check, `e2e.md` §9); `accepted` when a reference is under `## Accepted cases`; otherwise `test` [desc].
- **Coverage below the interface**: for each reference, the tests outside the `Tests:` folder carrying the same `@case` / `@scenario` reference (`collectMarkers` / `collectCaseRefs` of `lib/markers.mjs`, minus the folder), with file and line; none means "not covered" [Q2].
- **Left for later**: a test whose file holds a reference to a case or scenario of an active change (the cases of its `test-cases.md`, the scenarios of its delta specs), with the change's name [desc].
- **`--pending`**: archived changes that have recorded runs, a non-skipped `e2e.md`, and no `## Pruning` with `Status: done`, or a `done` one whose `later` entries are now free [Q9].
- Errors with exit code 1 and a message: an unknown name, an active change name, a change already `done` with nothing left, a skipped change or one without runs [desc].
- It runs `check-e2e --mode format` on the archived change and prints its errors, so a malformed record is reported whenever the script runs [desc].
- The keep / delete split is the AI's judgement (the main path), not the script's: the script gives the facts, the protocol says how to split [desc].

### D3. The record `## Pruning` in the archived `e2e.md`

```markdown
## Pruning
Status: done
- keep: e2e/export.spec.ts :: exports the two paid sales of March 2026
- delete: e2e/export-errors.spec.ts :: rejects an empty month — covered by api/tests/export.test.ts:41
- delete: e2e/export-errors.spec.ts :: rejects a second export — not covered — consent: delete it, QA checks it by hand
- delete: e2e/screens.spec.ts :: snapshot of the orders list — snapshot step
- later: e2e/export.spec.ts :: exports a refunded sale — open change add-refunds
```

- `Status:` is `done` or `postponed`; entries are `keep`, `delete` or `later`, each `<file> :: <title>` [desc][Q8].
- A `delete` entry ends with `covered by <file>:<line>[, …]`, `not covered — consent: <the developer's words>`, or `snapshot step` [desc].
- `lib/e2e-record.mjs` parses the section; `check-e2e` format mode reports: a missing or unknown status, an unknown entry kind, a `delete` without one of the three endings, `not covered` without a consent. No section is fine [desc].
- Alternative rejected: the record in `apply-report.md`, which stays the report for QA [desc].

### D4. `check-e2e` and artifact feedback work on an archived change

- `check-e2e --change archive/<name>` resolves the archived folder (`changeDir` already joins the path) and runs only the format mode there; archive mode on an archived change is a usage error [desc].
- `artifact-feedback` runs `check-e2e` format mode when `openspec/changes/archive/<name>/e2e.md` is written; it does nothing else for archived files (no stamp, no other check) [desc].
- No other check, hook or `doctor` gains a look at archived changes; tests pin that `doctor` and the archive gate of another change ignore a pruned archived change [desc].

### D5. Result validity counts every change's recorded test files

In `checkRuns`, the set of test files becomes every file a test lives or lived in, recorded by any run of any change, active or archived (the runs of this change plus `readRuns` of every other change folder). A deleted or tagged file of another change is then a test's own file, not a shared one, and invalidates only that test's results, which the open change does not need [desc].

- Alternative rejected: ignoring deleted files only; a tagged kept test would still invalidate every result of an open change that never ran it [desc].

### D6. Protocols, agent and command

- `e2e.md`: §6 *What gets a test* gets the selection rule and the 1–3 guide for changes stamped 0.9.0 or later; §8 "Never skip, delete or weaken a test" holds until the archive, with the exception of §13; new §13 *Pruning after the archive* with the steps (run the script, split, show keep / delete with coverage, consent, delete, tag `@regression` in the title or the `tag` option, record, postponed on a decline), left-for-later and accepted-case rules [desc][Q1][Q2][Q8].
- `test-cases.md` §2 *Labels*: the `e2e` rule and the 1–3 guide with the list at the end of the stage, gated on 0.9.0; `review-test-cases.md` and `kit/claude/agents/test-cases-reviewer.md`: the `major` finding for an unneeded `e2e` label on changes stamped 0.9.0 or later [desc][Q3].
- `questions.md` §3: the E2E question names the rule (E2E checks the frontend with the real backend; the rest is tested below the interface) [desc].
- `testing.md` §7: the never-delete rule points to `e2e.md` §13 for the archived exception [desc].
- `kit/claude/commands/sdd/e2e-prune.md`: `/sdd:e2e-prune [<change>]` — with a name, prune that archived change; without, `--pending` and one change at a time; both follow `e2e.md` §13 [Q4].
- `docs/how-it-works.md`, the site's Commands and E2E pages, `CHANGELOG.md` (Unreleased), `docs/decisions.md` (a new R entry) [desc].

### D7. UI mode: one `e2e` case per UI scenario on 0.9.0

- `check-test-cases`: on a change stamped 0.9.0 or later (`versionAtLeast` of `lib/project.mjs`), a scenario that a built element names needs at least one case labelled `e2e`; the error names the scenario and the element. A change stamped below 0.9.0 keeps the per-case error [Q10].
- `ui-inventory.md` §6 and the case instructions of the `clarify-ai-qa` and `clarify-qa` schemas say the same, by stamp [Q10].
- The reviewer's `major` finding (D6) skips the only `e2e` case of a scenario that a built element names, so the check and the review never disagree [Q10].
- Alternative rejected: the UI rule wins and every UI case keeps `e2e` [Q10].

## Risks / Trade-offs

- [Risk] The title check (file still holds the title text) misses a test renamed since its run, so it drops out silently → the protocol tells the AI to compare the script's list with the folder and name tests it cannot place (see the assumptions) [desc].
- [Risk] Scanning every change's runs in `checkRuns` costs a read per change folder → small JSON files, read once per check [desc].
- [Trade-off] The split into keep / delete is AI judgement; a wrong keep only leaves an extra test, a wrong delete is caught by the developer's consent and by git history [desc][Q4].
- [Trade-off] The new planning rules are protocol text, not a check: the only enforcement is the reviewer's `major` finding on the test-case schemas and the developer seeing the list [Q3].

## Assumptions & Open Questions

- [assumption] The kit version that turns on the planning rules is 0.9.0; this change sets it in `package.json`, `kit.json` and the site's Install page (as `project-test-commands` did for 0.7.0), and the tag and release follow the archive as a step of `CONTRIBUTING.md`.
- [assumption] A renamed test missing from the script's list is named to the developer by the AI after it compares the list with the folder; the script does not try to guess renames.
- [assumption] `archiveTargets` moves to `lib/project.mjs` with its tests unchanged.
