## ADDED Requirements

### Requirement: Scenario names are unique within a capability
`check-specs` SHALL report a scenario of a delta spec whose name is already used by another scenario of the same capability, in the delta or in the main spec. A requirement of the main spec that the delta modifies or removes SHALL not count, since the delta replaces it; nor SHALL one the delta renames and lists under MODIFIED by its new name. A requirement only renamed keeps its scenarios, which still count.

#### Scenario: Name used twice
- **GIVEN** a delta spec whose ADDED requirement has the scenario "Export starts", and the main spec of the same capability has a scenario "Export starts" in a requirement the delta does not touch
- **WHEN** `check-specs` runs
- **THEN** it reports an error that names "Export starts" and the requirement of the main spec

#### Scenario: A renamed requirement keeps its scenario names
- **GIVEN** a delta spec that renames the requirement "Pinned to 1.0" to "Pinned to 2.0" and lists "Pinned to 2.0" under MODIFIED with the same scenario names as before
- **WHEN** `check-specs` runs
- **THEN** it reports no error about scenario names

#### Scenario: A rename alone keeps the scenarios taken
- **GIVEN** a delta spec that renames "Pinned to 1.0" to "Pinned to 2.0" without a MODIFIED block, and ADDs a requirement with the scenario "Install uses the pinned version", which "Pinned to 1.0" already has in the main spec
- **WHEN** `check-specs` runs
- **THEN** it reports an error that names "Install uses the pinned version"
