# bench/grading Specification

## Purpose

Judging whether a bench feature built the right thing, so that a faster kit version that builds the wrong thing does
not look better than a slower correct one.

## Requirements

### Requirement: Acceptance tests
Each feature SHALL have hidden acceptance tests in `bench/features/<id>/acceptance/`, which are not in the project copy while the agent works. After the feature ends, the bench SHALL copy them into the project copy and run them with the project's commands: `node --test` for `*.test.mjs` files and Playwright for `*.spec.mjs` files. A test file that fails to load counts as one failed test named after the file.

#### Scenario: Hidden while the agent works
- **GIVEN** a feature with the acceptance test `acceptance/due.test.mjs`
- **WHEN** the stub agent lists the project copy during its turns
- **THEN** no acceptance test file is there

#### Scenario: Tests run after the feature
- **GIVEN** a feature whose project copy passes 3 of its 4 acceptance tests after the archive
- **WHEN** the bench grades it
- **THEN** `grade.json` holds `acceptance: { passed: 3, total: 4, failed: [<the name of the failed test>] }`

#### Scenario: Acceptance file that does not load
- **GIVEN** an acceptance file `due.test.mjs` that throws on import
- **WHEN** the bench grades the feature
- **THEN** `acceptance.failed` holds `due.test.mjs` and the file counts as one test in `total`

### Requirement: The state of the change
`grade.json` SHALL hold `feature`, `change`, `archived` (true or false), `tasks: { done, total }` (both 0 when the change has no `tasks.md`), `stopped` (`none`, `setup`, `agent-error`, `cost`, `time` or `turns`), `acceptance` and `verdict`. With the stop reason `setup` the acceptance tests do not run and `acceptance` is `{ passed: 0, total: 0, failed: [] }`.

#### Scenario: Stopped feature
- **GIVEN** a feature stopped by the turn limit during apply, with 4 of 9 tasks done
- **WHEN** the bench grades it
- **THEN** `grade.json` holds `archived: false`, `tasks: { done: 4, total: 9 }` and `stopped: "turns"`
- **AND** the acceptance tests still run

### Requirement: Verdict
The grade SHALL hold `verdict: "pass"` when the change is archived, every task is done, at least one acceptance test ran and every acceptance test passed, otherwise `verdict: "fail"`.

#### Scenario: Pass with every task and test
- **GIVEN** an archived change with 9 of 9 tasks done and 4 of 4 acceptance tests passed
- **WHEN** the bench grades the feature
- **THEN** `grade.json` holds `verdict: "pass"`

#### Scenario: Fail on one test
- **GIVEN** an archived change and 3 of 4 acceptance tests passed
- **WHEN** the bench grades the feature
- **THEN** `grade.json` holds `verdict: "fail"`

#### Scenario: Fail on an open task
- **GIVEN** an archived change with 8 of 9 tasks done and 4 of 4 acceptance tests passed
- **WHEN** the bench grades the feature
- **THEN** `grade.json` holds `verdict: "fail"`
