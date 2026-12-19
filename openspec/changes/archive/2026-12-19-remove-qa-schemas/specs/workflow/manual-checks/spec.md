# Spec Delta

## ADDED Requirements

### Requirement: Manual verification rows only with a reason
A verification plan row at level `manual` (in its "Manual reason" column) SHALL carry a reason that starts with `cannot be automated:` or `dangerous:` followed by an explanation. Difficulty or effort SHALL NOT count as a reason.

#### Scenario: Manual row with a reason
- **WHEN** a verification plan row at level `manual` gives the reason `cannot be automated: a new developer judges whether the README is clear`
- **THEN** the kit's checks accept the row

#### Scenario: Manual row without a reason
- **WHEN** a verification plan row at level `manual` has no reason
- **THEN** the kit's check reports an error that names the scenario
- **AND** the tasks cannot be written until the row has a reason

#### Scenario: Lean change with a manual row
- **WHEN** the verification plan of a `lean` change has a `manual` row without a reason
- **THEN** the kit's check reports the same error as on `clarify`

#### Scenario: Effort given as the reason
- **GIVEN** the installed kit
- **WHEN** `openspec/protocols/testing.md` and the verification-plan instructions of `clarify` and `lean` are read
- **THEN** they say that difficulty or effort is never a reason for a `manual` row and that such a check is automated

### Requirement: Unverified automated checks need consent to archive
A scenario whose verification plan row is at level `unit` or `integration` and that is listed under "Not verified automatically" SHALL count as covered at archive only when its entry carries a `Consent:` line.

#### Scenario: Unverified scenario with consent
- **WHEN** a scenario with a verification plan row at level `unit` has no marked test and is listed under "Not verified automatically" with a `Consent:` line
- **THEN** the archive check does not report it as missing a test

#### Scenario: Unverified scenario without consent
- **WHEN** a scenario with a verification plan row at level `unit` has no marked test and is listed under "Not verified automatically" without a `Consent:` line
- **THEN** the archive check reports it as missing a test and blocks the archive

## MODIFIED Requirements

### Requirement: List for QA
"Manual checks" SHALL hold every manual check and "Not verified automatically" every check that should have been automated but was not verified; each entry names its capability and scenario, its steps, the expected outcome and its reason.

#### Scenario: Manual check entry
- **WHEN** a verification plan row is at level `manual` because a person must judge whether the README is clear
- **THEN** it appears under "Manual checks" with its steps, expected outcome and that reason

#### Scenario: Check that could not run
- **WHEN** the live-reload check could not be run and the developer chose to skip it
- **THEN** it appears under "Not verified automatically" with the reason "tests were not run" and the cause

## REMOVED Requirements

### Requirement: Manual only with a reason
**Reason**: Replaced by "Manual verification rows only with a reason": the same rule without the removed test-case schemas `clarify-ai-qa` and `clarify-qa`.
**Migration**: None for `clarify` and `lean` changes; the rule holds for them as before.

### Requirement: Unverified checks need consent to archive
**Reason**: Replaced by "Unverified automated checks need consent to archive": the same consent rule for scenarios, without the `automated` test cases of the removed test-case schemas.
**Migration**: None for `clarify` and `lean` changes; the rule holds for their scenarios as before.
