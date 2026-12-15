## MODIFIED Requirements

### Requirement: Final group depends on every other group
The final group of `tasks.md` (test review, the run of the change's own tests, implementation report) SHALL depend on every other group.

#### Scenario: Final group depends on all
- **GIVEN** a `tasks.md` with groups 1 to 4, where group 4 is the final group
- **WHEN** the agent writes `tasks.md`
- **THEN** group 4 has `Depends on: 1, 2, 3`

#### Scenario: Final group names no full suite
- **GIVEN** the installed kit
- **WHEN** the tasks instruction of each kit schema is read
- **THEN** its final group runs the change's own test files and the quality checks, and names no full-suite run
