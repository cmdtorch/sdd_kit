## MODIFIED Requirements

### Requirement: The current change
A main-session tool call that names exactly one change SHALL make it current; a call that names none or several keeps it. Another change's archived folder names nothing; the profiled change's own does. A span ends where another change becomes current; the last span of a session ends at the result of its last call that names the change, or at that call's start without a result.

#### Scenario: Reading an archived change is not work on it
- **GIVEN** a session whose tool calls name `add-export` at 10:00, read `openspec/changes/archive/2026-12-01-other/design.md` at 10:10 and name `add-export` at 10:40
- **WHEN** the profiler runs for `add-export`
- **THEN** the session counts 40 min of elapsed time
- **AND** the report names no other change for that session

#### Scenario: A call naming two changes keeps the current one
- **GIVEN** a session whose tool calls name `add-export` at 10:00, run `ls openspec/changes/other openspec/changes/third` at 10:20 and name `add-export` at 10:40
- **WHEN** the profiler runs for `add-export`
- **THEN** the session counts 40 min of elapsed time

#### Scenario: Time after the last call is not counted
- **GIVEN** a session whose tool calls name `add-export` at 10:00 and 10:30, each with its result in the same second, and that goes on without naming a change until 12:00
- **WHEN** the profiler runs for `add-export`
- **THEN** the session counts 30 min of elapsed time

#### Scenario: Subagent calls do not switch the change
- **GIVEN** a session whose main tool calls name `add-export` at 10:00 and 10:30, and whose subagent reads `openspec/changes/other/tasks.md` at 10:15
- **WHEN** the profiler runs for `add-export`
- **THEN** the session counts 30 min of elapsed time


#### Scenario: A subagent started by the last call counts
- **GIVEN** a session whose last tool call that names `add-export` starts the subagent `change-verifier` at 10:00:10 and gets its result at 10:30:00, and the subagent runs from 10:00:11 to 10:29:50 with 520 000 tokens
- **WHEN** the profiler runs for `add-export`
- **THEN** the session counts about 30 min of elapsed time
- **AND** the report lists the `change-verifier` subagent with its tokens, and the total tokens include them

## ADDED Requirements

### Requirement: One session in two files
The profiler SHALL read session files that carry the same session id (the file name without `.jsonl`), found in two or more project folders or named twice, as one session. A record that is in more than one of these files SHALL count once: records are the same when their `uuid` is the same, or, without a `uuid`, when their JSON text is the same. The subagents of the copies SHALL be joined by subagent id, each counted once.

#### Scenario: The same session in two project folders
- **GIVEN** a logs folder whose project folders `app/` and `app-2/` both hold the session file `s1.jsonl` of the change `add-export`, the second one a copy of the first with two more records
- **WHEN** the profiler runs for `add-export`
- **THEN** the report covers one session, `s1`
- **AND** its elapsed time and tokens are those of the longer file alone, not their sum

#### Scenario: Subagents of both copies count once
- **GIVEN** the two copies of `s1` from "The same session in two project folders", each with the same subagent `v1` of 100 000 tokens
- **WHEN** the profiler runs for `add-export`
- **THEN** the report lists the subagent `v1` once, and the total tokens count its 100 000 tokens once
