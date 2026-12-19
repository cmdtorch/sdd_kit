## MODIFIED Requirements

### Requirement: Waiting for a human and breaks
The pause from the end of the agent's turn to the next human message, and the time from a question tool call (`AskUserQuestion`) to its answer, SHALL count as waiting for a human when it is at most the break threshold, and as a break as a whole when it is longer. The threshold is 30 minutes, or `--break-after`; the report names it. Text inserted by the tool or a hook, not typed by a human, is not a human message.

#### Scenario: Short pause
- **GIVEN** a human message 12 minutes after the agent's last answer
- **WHEN** the profiler runs with the default threshold
- **THEN** 12 minutes count as waiting for a human

#### Scenario: Pause of exactly the threshold
- **GIVEN** a human message 30 minutes after the agent's last answer
- **WHEN** the profiler runs with the default threshold
- **THEN** 30 minutes count as waiting for a human

#### Scenario: Long pause
- **GIVEN** a human message 9 hours after the agent's last answer
- **WHEN** the profiler runs with the default threshold
- **THEN** 9 hours count as a break and nothing as waiting for a human

#### Scenario: Changed threshold
- **GIVEN** a human message 45 minutes after the agent's last answer
- **WHEN** the profiler runs with `--break-after 60`
- **THEN** 45 minutes count as waiting for a human
- **AND** the report says the threshold is 60 minutes

#### Scenario: Invalid threshold
- **WHEN** the profiler runs with `--break-after 0` or `--break-after soon`
- **THEN** it exits with code 1 and its error names `--break-after`

#### Scenario: Inserted text is not a human
- **GIVEN** a user record marked as inserted, or starting with `Stop hook feedback:`, 20 minutes after the agent's last answer
- **WHEN** the profiler runs
- **THEN** it does not end a pause as a human message

#### Scenario: A question through the question tool
- **GIVEN** an `AskUserQuestion` call answered 10 minutes later, and another one answered 3 days later
- **WHEN** the profiler runs with the default threshold
- **THEN** 10 minutes count as waiting for a human and 3 days as a break
- **AND** neither counts as tools
