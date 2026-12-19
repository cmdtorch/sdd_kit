# Spec Delta

## ADDED Requirements

### Requirement: Earlier changes keep their rounds
A change without a kit version stamp and a change stamped below 0.6.0 SHALL keep the Main, Specs, Design and Verification rounds and the `Looks correct` summary confirmation of each round.

#### Scenario: Older change still needs the confirmation
- **GIVEN** a change stamped `x-sdd-kit: 0.5.0` on `clarify` whose Main round is answered and has no summary confirmation
- **WHEN** the agent tries to write the proposal
- **THEN** the write is blocked until the summary answer is `Looks correct`

## REMOVED Requirements

### Requirement: Earlier changes and test-case schemas keep their rounds
**Reason**: Replaced by "Earlier changes keep their rounds": the same rule without the removed test-case schemas `clarify-ai-qa` and `clarify-qa`.
**Migration**: None for `clarify` and `lean` changes; the rule holds for them as before.
