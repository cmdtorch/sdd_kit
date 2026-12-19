# profiler/comparison Specification

## Purpose

Comparing two JSON results of the session profiler, for example the same kind of feature on two kit versions, so a
maintainer sees which times and tokens grew or shrank.

## Requirements

### Requirement: Comparison table
The comparison SHALL run as `node profiler/profile.mjs compare <base> <new>` on two JSON results and print a Markdown table with the columns metric, base value, new value, difference, difference in percent and mark. Metrics: elapsed time, each kind of time, each stage, tokens by kind, subagent count, count and cost of each kind of waste, hook blocks and kept turns. Times are in minutes with one decimal, percent as a whole number.

#### Scenario: Two results compared
- **GIVEN** a base result with 120 minutes of test runs and a new result with 90 minutes
- **WHEN** the comparison runs
- **THEN** the test runs row shows 120 min, 90 min, −30 min and −25 %

#### Scenario: Different break thresholds
- **GIVEN** a base result made with a break threshold of 30 minutes and a new result made with 60 minutes
- **WHEN** the comparison runs
- **THEN** it prints, above the table, a note that the waiting and break rows use different thresholds

#### Scenario: Missing argument
- **WHEN** the comparison runs with one result file
- **THEN** it exits with code 1 and its error says that two result files are needed

#### Scenario: Metric only in one result
- **GIVEN** a base result with an E2E stage and a new result without one
- **WHEN** the comparison runs
- **THEN** the E2E stage row shows the base value and `—` in the new value, difference and percent cells

### Requirement: Growth marked
A row whose new value is more than 10 % above a non-zero base value SHALL show `grown` in its mark cell; every other row's mark cell is empty.

#### Scenario: Growth over 10 %
- **GIVEN** a base result with 1 000 000 output tokens and a new result with 1 150 000
- **WHEN** the comparison runs
- **THEN** the output tokens row shows `grown` in its mark cell

#### Scenario: Growth of exactly 10 %
- **GIVEN** a base value of 100 minutes and a new value of 110 minutes
- **WHEN** the comparison runs
- **THEN** the row's mark cell is empty

#### Scenario: Zero base
- **GIVEN** a base value of 0 failed tool calls and a new value of 3
- **WHEN** the comparison runs
- **THEN** the percent cell shows `—` and the mark cell is empty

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

### Requirement: Labels
The comparison SHALL head the value columns `base: <label>` and `new: <label>`, where the label is the change name, with the kit version in brackets when the result has one, or the file name when the result has no change name.

#### Scenario: Kit versions as headers
- **GIVEN** a base result of change `add-export` on kit `0.10.0` and a new result of change `add-import` on kit `0.11.0`
- **WHEN** the comparison runs
- **THEN** the columns are headed `base: add-export (0.10.0)` and `new: add-import (0.11.0)`

#### Scenario: Result without a change name
- **GIVEN** a base result file `run-a.json` made from named session files without a change name
- **WHEN** the comparison runs
- **THEN** the base column is headed `base: run-a.json`

#### Scenario: Result without a kit version
- **GIVEN** a base result of change `add-export` whose kit version is `null`
- **WHEN** the comparison runs
- **THEN** the base column is headed `base: add-export`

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
