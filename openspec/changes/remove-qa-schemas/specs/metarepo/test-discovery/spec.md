# Spec Delta

## MODIFIED Requirements

### Requirement: Marked tests are found inside the clones
In a meta-repository the kit SHALL read scenario markers in every declared clone that exists, by the clone's own git rules: tracked and untracked files count, files it ignores are not read. Its `openspec/` and `.claude/` folders are skipped; `openspec/markers-ignore` patterns are relative to the root and also match clone paths. This holds for the traceability check, the review input and the archive gate.

#### Scenario: Committed test in a clone closes a scenario
- **GIVEN** a meta-repository whose root ignores `repos/*`, and a committed test in `repos/backend` with the marker of "Order is created"
- **WHEN** `check-traceability --markers` runs in the root
- **THEN** "Order is created" has a test

#### Scenario: Uncommitted test in a clone closes a scenario
- **GIVEN** the same test, not committed in `repos/backend`
- **WHEN** `check-traceability --markers` runs in the root
- **THEN** "Order is created" has a test

#### Scenario: File ignored by the clone is not read
- **GIVEN** the marker of "Order is created" only in a file that `repos/backend` ignores
- **WHEN** `check-traceability --markers` runs in the root
- **THEN** "Order is created" has no test

#### Scenario: Clone's own OpenSpec folder is not read
- **GIVEN** the marker of "Order is created" only in `repos/backend/openspec/changes/add-export/tasks.md`
- **WHEN** `check-traceability --markers` runs in the root
- **THEN** "Order is created" has no test

#### Scenario: Root ignore pattern excludes a clone path
- **GIVEN** `openspec/markers-ignore` holds `repos/backend/docs/` and the marker of "Order is created" only in `repos/backend/docs/testing.md`
- **WHEN** `check-traceability --markers` runs in the root
- **THEN** "Order is created" has no test

## REMOVED Requirements

### Requirement: Automated test cases name their repository
**Reason**: The test-case schemas `clarify-ai-qa` and `clarify-qa` are removed, so no plan has a *Test case coverage* table and no case reference is counted.
**Migration**: Use the `clarify` schema; the scenario rows of the plan name their repository as before.
