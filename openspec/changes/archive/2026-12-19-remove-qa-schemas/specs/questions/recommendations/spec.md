# Spec Delta

## ADDED Requirements

### Requirement: A clarify question carries a recommended option when there is a basis
On a change stamped with kit version 0.6.0 or later on the `clarify` schema, a clarifying question SHALL name the option it recommends, with the reason, whenever the recommendation rests on a registered source, an existing spec or the project's code; the reason names that basis. A question without such a basis SHALL carry no recommendation. A question that allows several answers may recommend several options.

#### Scenario: Recommendation from the code
- **GIVEN** a question about who may export a report, in a project whose code already limits exports to accountants
- **WHEN** the agent writes the question
- **THEN** the question names the accountants-only option as recommended and its reason names the existing export rule in the code

#### Scenario: No basis, no recommendation
- **GIVEN** a question about a business rule that no source, spec or code decides
- **WHEN** the agent writes the question
- **THEN** the question has no recommended option

#### Scenario: Several recommended options
- **GIVEN** a question "Which roles get the report? (select all that apply)" where a requirement document names accountants and administrators
- **WHEN** the agent writes the question
- **THEN** the question recommends both options and its reason names that document

#### Scenario: Older change has no recommendations
- **GIVEN** a change stamped `x-sdd-kit: 0.5.0` on `clarify`
- **WHEN** the agent writes a question
- **THEN** the question names no recommended option

## REMOVED Requirements

### Requirement: A question carries a recommended option when there is a basis
**Reason**: Replaced by "A clarify question carries a recommended option when there is a basis": the same rule without the removed test-case schemas `clarify-ai-qa` and `clarify-qa`.
**Migration**: None for `clarify` and `lean` changes; the rule holds for them as before.
