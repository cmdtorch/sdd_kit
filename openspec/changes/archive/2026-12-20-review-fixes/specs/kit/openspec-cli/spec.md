## ADDED Requirements

### Requirement: A removed default schema is reset
`sdd-kit install` and `sdd-kit update` SHALL replace a default schema in `openspec/config.yaml` that the kit removed (`clarify-qa` or `clarify-ai-qa`) with `clarify`, and SHALL print a warning that names the old value. They SHALL NOT print the warning that the default schema "is not spec-driven" and is kept for these values. Any other default schema that is not a kit schema SHALL be kept, with that warning, as before.

#### Scenario: clarify-qa default is reset on update
- **GIVEN** a project with kit 0.11.0, no active change, and `schema: clarify-qa` in `openspec/config.yaml`
- **WHEN** the developer runs `sdd-kit update --yes`
- **THEN** `openspec/config.yaml` holds `schema: clarify`
- **AND** the output has a warning that names `clarify-qa` and `clarify`, and no warning that says "it is not spec-driven"

#### Scenario: clarify-ai-qa default is reset on install
- **GIVEN** a project without the kit whose `openspec/config.yaml` holds `schema: clarify-ai-qa`
- **WHEN** the developer runs `sdd-kit install --yes`
- **THEN** `openspec/config.yaml` holds `schema: clarify`

#### Scenario: A project's own default schema is kept
- **GIVEN** a project with kit 0.11.0 and `schema: team-flow` in `openspec/config.yaml`
- **WHEN** the developer runs `sdd-kit update --yes`
- **THEN** `openspec/config.yaml` still holds `schema: team-flow`
- **AND** the output has the warning that the default schema "team-flow" is kept
