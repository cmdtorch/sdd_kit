## MODIFIED Requirements

### Requirement: Only the failing tests run while they are fixed
After the first E2E run of a change, the AI SHALL rerun only the failing tests while they are fixed, and SHALL make one run of the change's E2E test files after they pass.

#### Scenario: Protocol limits reruns to the failing tests
- **GIVEN** the installed kit
- **WHEN** the section "Failing tests" of `openspec/protocols/e2e.md` is read
- **THEN** it says that while tests are fixed only the failing tests are run again, by file or by title, and that one run of the change's E2E test files follows when they pass

## ADDED Requirements

### Requirement: The E2E stage runs only the change's E2E tests
Every E2E run of the stage SHALL run only the change's E2E test files: the files in the E2E test folder that hold a test referencing a case or scenario of the change, passed to `e2e-run.mjs` after `--`. It SHALL NOT run the whole E2E test folder, so the tests of other changes do not run.

#### Scenario: Another change's E2E test is not run
- **GIVEN** an E2E test folder `e2e/` with `export.spec.ts`, whose tests reference the change's scenarios, and `login.spec.ts`, whose tests reference only an archived change
- **WHEN** the AI makes the run that proves the stage
- **THEN** it runs `node openspec/tooling/bin/e2e-run.mjs --change <change> -- export.spec.ts`
- **AND** `login.spec.ts` is not run

#### Scenario: Protocol forbids a run of the whole folder
- **GIVEN** the installed kit
- **WHEN** the section "Running the tests" of `openspec/protocols/e2e.md` is read
- **THEN** it says that every run passes the change's E2E test files after `--` and never runs the whole E2E test folder
