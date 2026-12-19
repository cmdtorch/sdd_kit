# e2e/pruning Specification

## Purpose

Defines how the E2E tests of an archived change are pruned: right after its archive, or later with a command over accumulated tests, so that only the main-path tests stay in the project and tests already covered below the interface leave it.

## Requirements

### Requirement: The archive reminds the AI to prune
After `openspec archive` of a kit change succeeds and the change's `e2e.md` names a test folder and is not skipped, the kit SHALL tell the AI to prune the change's E2E tests. The reminder SHALL NOT block the archive, change the archive checks, or require a new E2E run.

#### Scenario: Successful archive of a change with E2E tests
- **GIVEN** a `clarify` change whose `e2e.md` holds `Mode: real backend` and `Tests: e2e/`
- **WHEN** `openspec archive` of that change succeeds
- **THEN** the AI receives a reminder that names the archived change and the command `node openspec/tooling/bin/e2e-prune.mjs --change <archived change>` that lists its E2E tests for pruning

#### Scenario: Archive of a change without E2E
- **GIVEN** a `clarify` change whose `e2e.md` holds `Mode: skipped`
- **WHEN** `openspec archive` of that change succeeds
- **THEN** the AI receives no pruning reminder

#### Scenario: Failed archive
- **GIVEN** a change with E2E tests whose archive the archive gate blocks
- **WHEN** the archive command ends
- **THEN** the AI receives no pruning reminder and no test file is changed

### Requirement: A change's E2E tests are the tests its runs recorded
The E2E tests of an archived change SHALL be the tests recorded in its `e2e-runs.json`, by file and title, that still exist in the test folder. A test in the folder that no run of the change recorded SHALL NOT be offered for deletion as a test of that change.

#### Scenario: Test recorded by the change
- **GIVEN** an archived change whose runs recorded the test "exports the two paid sales of March 2026" in `e2e/export.spec.ts`, and the file still holds it
- **WHEN** the AI lists the change's E2E tests for pruning
- **THEN** the list holds that test with its file

#### Scenario: Test written outside the kit
- **GIVEN** a test "signs in" in `e2e/login.spec.ts` that no run of any archived change recorded
- **WHEN** the AI lists the change's E2E tests for pruning
- **THEN** the list does not hold "signs in"

#### Scenario: Test already deleted
- **GIVEN** an archived change whose runs recorded a test in `e2e/old.spec.ts`, and that file no longer exists
- **WHEN** the AI lists the change's E2E tests for pruning
- **THEN** the list does not hold that test

### Requirement: Tests that open changes need are left out
A test of the archived change SHALL be in neither group, and its file SHALL NOT be changed, while the file holds a test that references a scenario of an open change. The AI SHALL name such tests to the developer and record them as left for later; `/sdd:e2e-prune` offers them again once no open change holds a test in their file.

#### Scenario: File shared with an open change
- **GIVEN** `e2e/export.spec.ts` holding a test of the archived change and a test referencing `@scenario inventory/sale-export :: Export of a refund` of the open change `add-refunds`
- **WHEN** the AI prunes the archived change
- **THEN** neither test is listed, `e2e/export.spec.ts` is unchanged, and the AI names the archived change's test as left for later because of `add-refunds`

### Requirement: Tests are split into keep and delete
The AI SHALL split the change's E2E tests into keep, the tests of the main path of each capability (usually one to three per capability), and delete, every other test. The AI SHALL show both groups to the developer before it deletes anything.

#### Scenario: Access-rights test not on the main path
- **GIVEN** an archived change whose E2E tests are the main-path test "exports the two paid sales of March 2026" and the access test "storekeeper does not see the export button"
- **WHEN** the AI splits the tests
- **THEN** the main-path test is under keep and the access test is under delete with its coverage below the interface

#### Scenario: Keep and delete shown together
- **GIVEN** an archived change with five E2E tests in one capability, one of which follows the main path of the feature
- **WHEN** the AI prunes the change
- **THEN** it shows the developer one test under keep and four under delete before any file changes

### Requirement: Each test to delete names its coverage below the interface
For each test under delete, the AI SHALL name the tests that cover the same scenario below the interface, or say "not covered". A test covers the scenario only when it lies outside the E2E test folder and carries the same `@scenario` reference; the kit lists such tests itself. An `@case` reference covers nothing.

#### Scenario: Covered by a backend test
- **GIVEN** an E2E test referencing `@scenario inventory/sale-export :: Export of an empty month`, and a backend test outside `e2e/` with the same reference
- **WHEN** the AI shows the delete group
- **THEN** the entry names the backend test's file and title as its coverage

#### Scenario: Same behaviour without the reference
- **GIVEN** an E2E test referencing `@scenario inventory/sale-export :: Export of an empty month`, and a backend test outside `e2e/` that checks an empty month but carries no reference to that scenario
- **WHEN** the AI shows the delete group
- **THEN** the entry says "not covered"

#### Scenario: Reference only in another E2E test
- **GIVEN** an E2E test whose scenario is referenced by a second test inside `e2e/` and by no test outside it
- **WHEN** the AI shows the delete group
- **THEN** the entry says "not covered"

#### Scenario: Case reference below the interface does not cover
- **GIVEN** an E2E test of an archived change that carries `@case inventory/sale-export :: Export of an empty month`, and a backend test outside `e2e/` with the same `@case` reference
- **WHEN** the AI shows the delete group
- **THEN** the entry says "not covered"

### Requirement: Deletion only with the developer's consent
The AI SHALL delete no test before the developer agrees to the list. A test marked "not covered" SHALL be deleted only when the developer explicitly agrees to delete that test; a test the developer does not let go SHALL be kept.

#### Scenario: Developer agrees to the covered tests only
- **GIVEN** a delete group with three covered tests and one "not covered" test
- **WHEN** the developer agrees to delete the covered tests and says nothing about the "not covered" one
- **THEN** the AI deletes the three covered tests and keeps the "not covered" test

#### Scenario: Developer agrees to an uncovered test by name
- **GIVEN** a delete group with the "not covered" test "rejects a second export of the same month"
- **WHEN** the developer explicitly agrees to delete that test
- **THEN** the AI deletes it

#### Scenario: Developer declines
- **GIVEN** a shown keep and delete list
- **WHEN** the developer declines the deletion
- **THEN** no test file is changed, no test is tagged, and the archived `e2e.md` records the pruning as postponed

### Requirement: Snapshot steps of the visual check are always deleted
The snapshot steps the visual check wrote for the change (tests recorded in its runs that reference no case or scenario and save a screenshot) SHALL be in the delete group without a coverage entry and without a separate consent.

#### Scenario: Snapshot step of an archived change
- **GIVEN** an archived change whose runs recorded the step "snapshot of the orders list" in `e2e/screens.spec.ts`, which references no case
- **WHEN** the AI shows the delete group
- **THEN** the step is listed as a snapshot step to delete, with no coverage entry, and is deleted together with the agreed tests

### Requirement: Deleted tests leave the project
A deleted test SHALL be removed from the test folder and SHALL NOT be copied into the archived change or any other folder; git history keeps it. A file left with no test SHALL be removed. The change's `e2e-runs.json` SHALL stay unchanged in the archive.

#### Scenario: Last test of a file deleted
- **GIVEN** `e2e/export-errors.spec.ts` holding two tests, both under delete
- **WHEN** the developer agrees and the AI deletes them
- **THEN** `e2e/export-errors.spec.ts` no longer exists and no copy of it exists under `openspec/`

#### Scenario: Run record kept
- **GIVEN** an archived change whose `e2e-runs.json` holds three runs
- **WHEN** the AI prunes the change
- **THEN** `e2e-runs.json` of the archived change is unchanged

### Requirement: Kept tests carry the regression tag
Every kept test SHALL carry the Playwright tag `@regression` (in its title or in its `tag` option), so a kept test is told apart from the tests of open changes; a test that already carries it is left as it is. The AI SHALL NOT change what a kept test checks or the references above it.

#### Scenario: Main-path test kept
- **GIVEN** the kept test "exports the two paid sales of March 2026"
- **WHEN** the AI finishes the pruning
- **THEN** the test carries the tag `@regression` and keeps its reference `@scenario inventory/sale-export :: Export of a month with two sales`

#### Scenario: Uncovered test the developer keeps
- **GIVEN** a "not covered" test the developer did not let go
- **WHEN** the AI finishes the pruning
- **THEN** that test carries the tag `@regression`

### Requirement: Accepted cases are left as they are
The skipped test of a case accepted in the stage record SHALL be neither deleted nor tagged by the pruning.

#### Scenario: Accepted case during pruning
- **GIVEN** an archived change that accepted the case "Export of a month with two sales" and whose test of that case is skipped
- **WHEN** the AI prunes the change
- **THEN** that test is in neither group and stays unchanged

### Requirement: The pruning is recorded in the archived change
The AI SHALL record in a `## Pruning` section of the archived `e2e.md` its status (`done` or `postponed`), the kept, deleted (with coverage and, when not covered, the consent) and left-for-later tests. `check-e2e` SHALL check the section when the AI writes it or the pruning script runs; an archived `e2e.md` without the section passes.

#### Scenario: Finished pruning recorded
- **GIVEN** a pruning in which one test was kept and two were deleted, one of them "not covered" with the developer's consent
- **WHEN** the AI finishes the pruning
- **THEN** the archived `e2e.md` names the kept test, both deleted tests with their coverage, and the consent for the "not covered" one

#### Scenario: Postponed pruning recorded
- **GIVEN** the pruning list shown after an archive
- **WHEN** the developer says "not now"
- **THEN** the archived `e2e.md` records the pruning as postponed and no test file is changed

#### Scenario: Uncovered deletion without consent is reported
- **GIVEN** an archived `e2e.md` whose pruning record lists a deleted "not covered" test with no consent
- **WHEN** `check-e2e` runs on the archived change
- **THEN** it reports an error that names the test

#### Scenario: Archive from before the pruning
- **GIVEN** an archived `e2e.md` with no `## Pruning` section
- **WHEN** `check-e2e` runs on the archived change
- **THEN** it reports no error about the pruning

#### Scenario: Unknown status is reported
- **GIVEN** an archived `e2e.md` whose `## Pruning` section holds the status `later`
- **WHEN** `check-e2e` runs on the archived change
- **THEN** it reports an error that names the status and lists `done` and `postponed`

### Requirement: Accumulated tests are pruned with a command
The command `/sdd:e2e-prune` SHALL run the same pruning on one archived change given by name, or, without a name, on every archived change that has recorded E2E runs and no `done` record, or a `done` record with tests left for later whose file no open change holds a test in, one change at a time. It SHALL show the list of tests to delete and delete only after the developer agrees.

#### Scenario: Command without a name
- **GIVEN** three archived changes with recorded E2E runs: one pruned, one postponed, one archived before the pruning existed
- **WHEN** the developer runs `/sdd:e2e-prune`
- **THEN** the AI prunes the postponed change and the older change, each with its own list and consent, and does not touch the pruned one

#### Scenario: Command with a name
- **GIVEN** the archived change `2026-11-20-sale-export` with recorded E2E runs
- **WHEN** the developer runs `/sdd:e2e-prune 2026-11-20-sale-export`
- **THEN** the AI prunes only that change

#### Scenario: Unknown change name
- **GIVEN** no archived change named `2026-11-20-sale-exprt`
- **WHEN** the developer runs `/sdd:e2e-prune 2026-11-20-sale-exprt`
- **THEN** the AI says no archived change has that name and changes no file

#### Scenario: Open change named
- **GIVEN** the open change `add-refunds`
- **WHEN** the developer runs `/sdd:e2e-prune add-refunds`
- **THEN** the AI says only archived changes are pruned and changes no file

#### Scenario: Change already pruned
- **GIVEN** the archived change `2026-11-20-sale-export` whose `## Pruning` status is `done`
- **WHEN** the developer runs `/sdd:e2e-prune 2026-11-20-sale-export`
- **THEN** the AI says the change is already pruned and changes no file

#### Scenario: Named change without E2E runs
- **GIVEN** the archived change `2026-11-21-rename-field` whose `e2e.md` holds `Mode: skipped`
- **WHEN** the developer runs `/sdd:e2e-prune 2026-11-21-rename-field`
- **THEN** the AI says the change has no E2E tests to prune and changes no file

#### Scenario: Tests left for later become free
- **GIVEN** an archived change whose `done` record leaves one test for later because of `add-refunds`, and `add-refunds` is now archived
- **WHEN** the developer runs `/sdd:e2e-prune`
- **THEN** the AI offers that test in a keep and delete list

#### Scenario: Nothing to prune
- **GIVEN** a project whose archived changes are all pruned or have no recorded E2E runs
- **WHEN** the developer runs `/sdd:e2e-prune`
- **THEN** the AI says there is nothing to prune and changes no file

### Requirement: Pruning keeps the results of open changes valid
Deleting or tagging the tests of an archived change SHALL NOT make the recorded E2E results of an open change invalid, as long as no test of the open change and no shared file of the test folder is changed.

#### Scenario: Open change after another change's pruning
- **GIVEN** an open change whose E2E results are valid, and the pruning of an archived change that deletes `e2e/export-errors.spec.ts` and tags a test in `e2e/export.spec.ts`
- **WHEN** `check-e2e` runs on the open change in archive mode
- **THEN** it reports no invalid result caused by those two files
