# Spec Delta

## MODIFIED Requirements

### Requirement: Which changes are uploaded
The kit SHALL upload every active change on the `clarify` schema whose folder holds a `clarifications.md`, with any kit stamp or none. Any other change and an archived change SHALL NOT be uploaded. No change needs to be switched on for it.

#### Scenario: Clarify change with questions
- **GIVEN** the active change `add-export` on `clarify` with a `clarifications.md`
- **WHEN** the agent ends a turn in which it wrote that file
- **THEN** `add-export` is uploaded to the Hub

#### Scenario: Old change without a stamp
- **GIVEN** an active change on `clarify` without an `x-sdd-kit` stamp, with a `clarifications.md` in the four-round format
- **WHEN** it is uploaded
- **THEN** its questions are uploaded with their rounds Main, Specs, Design and Verification

#### Scenario: Lean change
- **GIVEN** an active change on `lean` without a `clarifications.md`
- **WHEN** the agent ends a turn in which it wrote its proposal
- **THEN** nothing of that change is uploaded
