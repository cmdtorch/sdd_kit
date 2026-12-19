# Spec Delta

## MODIFIED Requirements

### Requirement: Tests that open changes need are left out
A test of the archived change SHALL be in neither group, and its file SHALL NOT be changed, while the file holds a test that references a scenario of an open change. The AI SHALL name such tests to the developer and record them as left for later; `/sdd:e2e-prune` offers them again once no open change holds a test in their file.

#### Scenario: File shared with an open change
- **GIVEN** `e2e/export.spec.ts` holding a test of the archived change and a test referencing `@scenario inventory/sale-export :: Export of a refund` of the open change `add-refunds`
- **WHEN** the AI prunes the archived change
- **THEN** neither test is listed, `e2e/export.spec.ts` is unchanged, and the AI names the archived change's test as left for later because of `add-refunds`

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
