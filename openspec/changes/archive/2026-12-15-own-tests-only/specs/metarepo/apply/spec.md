## ADDED Requirements

### Requirement: The change's own tests run per touched repository
At the end of apply the agent SHALL run the change's own test files and the quality checks in every repository a task group names with its own commands, never its full suite unless asked. `apply-report.md` SHALL have a section `## Repository: <name>` for each, holding at least one `Command:` line and one `Result:` line. A missing, repeated or incomplete section SHALL be a check error and block the archive; a section for another repository is allowed. The result is not judged.

#### Scenario: Report with a section per repository
- **GIVEN** a change whose task groups name `backend` and `frontend`, and `apply-report.md` with the sections `## Repository: backend` and `## Repository: frontend`, each with a `Command:` and a `Result:` line
- **WHEN** `check-apply-report` runs on the change
- **THEN** it reports no error about repositories

#### Scenario: Missing section blocks the archive
- **GIVEN** a change whose task groups name `backend` and `frontend`, and `apply-report.md` with only `## Repository: backend`
- **WHEN** the change is archived
- **THEN** the archive is blocked with a message that names `frontend`

#### Scenario: Empty section is reported
- **GIVEN** a section `## Repository: frontend` with no `Command:` line
- **WHEN** `check-apply-report` runs on the change
- **THEN** it reports an error that the section for `frontend` names no command

#### Scenario: Root without tests reports no tests
- **GIVEN** a change whose task group `## 1. [root] Shared rules` names `root`, and the root has no test command
- **WHEN** `apply-report.md` has `## Repository: root` with `Command: none` and `Result: no tests`
- **THEN** `check-apply-report` reports no error about that section

#### Scenario: Section without a result is reported
- **GIVEN** a section `## Repository: frontend` with `Command: mise run test:frontend` and no `Result:` line
- **WHEN** `check-apply-report` runs on the change
- **THEN** it reports an error that the section for `frontend` has no result

#### Scenario: Repeated section is reported
- **GIVEN** `apply-report.md` with two sections `## Repository: backend`
- **WHEN** `check-apply-report` runs on the change
- **THEN** it reports an error that `backend` has two sections

#### Scenario: Failed result does not block by itself
- **GIVEN** a section `## Repository: frontend` with `Command: mise run test:frontend` and `Result: 2 tests failed`
- **WHEN** `check-apply-report` runs on the change
- **THEN** it reports no error about that section

#### Scenario: Repository named only in the plan needs no section
- **GIVEN** a change whose plan names `root` but whose task groups name only `backend`
- **WHEN** `check-apply-report` runs on the change
- **THEN** it does not ask for a section for `root`

## REMOVED Requirements

### Requirement: The full suite runs per touched repository
**Reason**: The end of apply runs only the change's own test files; the full suite runs only at the developer's request.
**Migration**: Replaced by "The change's own tests run per touched repository", with the same report sections and scenarios.
