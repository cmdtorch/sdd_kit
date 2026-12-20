# Spec Delta

## MODIFIED Requirements

### Requirement: Exit code
The comparison SHALL exit with code 0 whenever both results are read, whatever the metrics show, and with code 1 when a result is missing, is not valid JSON or has a format version it does not know (it knows `1` and `2`), naming the file.

#### Scenario: Grown metrics still exit 0
- **GIVEN** two valid results where every metric grew by 50 %
- **WHEN** the comparison runs
- **THEN** it exits with code 0

#### Scenario: Missing result file
- **GIVEN** a base result path that does not exist
- **WHEN** the comparison runs
- **THEN** it exits with code 1 and its error names that path

#### Scenario: Invalid input
- **GIVEN** a new result file that is not valid JSON
- **WHEN** the comparison runs
- **THEN** it exits with code 1 and its error names that file

#### Scenario: Unknown format version
- **GIVEN** a result with format version `3`
- **WHEN** the comparison runs
- **THEN** it exits with code 1 and its error names the file and the version

## ADDED Requirements

### Requirement: Test and E2E rows
After the kinds of time, the comparison SHALL show the rows `time: tests inside subagents`, `time: E2E inside subagents` and `time: test and E2E in all`, and after the subagent count the rows `test runs`, `E2E runs`, `reruns after a failure` and `red runs`. A result of format `1` has no value for these rows.

#### Scenario: Tests inside subagents compared
- **GIVEN** a base result with 3 minutes of tests inside subagents and a new result with 6 minutes
- **WHEN** the comparison runs
- **THEN** the `time: tests inside subagents` row shows 3.0 min, 6.0 min, +3.0 min, +100 % and `grown`

#### Scenario: A format 1 result has no test rows
- **GIVEN** a base result of format `1` and a new result of format `2` with 4 red runs
- **WHEN** the comparison runs
- **THEN** the `red runs` row shows `—` in the base value, difference and percent cells and 4 in the new value

### Requirement: Mixed format versions
When the two results have different format versions, the comparison SHALL still compare them and print, above the table, a note that names both versions and says that the elapsed time, the kinds of time, the test and E2E rows and the hook blocks are counted differently. Two results of the same version get no such note.

#### Scenario: Format 1 against format 2
- **GIVEN** a base result of format `1` and a new result of format `2`
- **WHEN** the comparison runs
- **THEN** it exits with code 0 and prints the table
- **AND** above the table a note names the format versions 1 and 2 and says that the elapsed time, the kinds of time, the test and E2E rows and the hook blocks are counted differently

#### Scenario: Same format
- **GIVEN** two results of format `2`
- **WHEN** the comparison runs
- **THEN** the output holds no note about format versions
