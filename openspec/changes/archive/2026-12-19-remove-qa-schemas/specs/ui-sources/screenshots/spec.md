# Spec Delta

## MODIFIED Requirements

### Requirement: Screenshots switch the UI mode on
A change SHALL be in UI mode when its `sources/ui/` folder holds at least one screenshot, on the `clarify` and `lean` schemas. A change without screenshots SHALL behave exactly as before: no inventory and no UI check is required, also when an inventory was written and all screenshots were deleted later.

#### Scenario: Change without screenshots needs no inventory
- **GIVEN** a `clarify` change with no `sources/ui/` folder and no `ui-inventory.md`
- **WHEN** the AI writes `proposal.md` after a confirmed Main round with the mockups question answered
- **THEN** the write is not blocked by any UI rule

#### Scenario: Notes file alone does not switch the mode on
- **GIVEN** a `clarify` change whose `sources/ui/` holds only `screens.md`
- **WHEN** the AI writes `proposal.md` after a confirmed Main round with the mockups question answered
- **THEN** the write is not blocked by any UI rule

#### Scenario: Deleting every screenshot switches the mode off
- **GIVEN** a `clarify` change with `ui-inventory.md` listing two screenshots, and both files deleted from `sources/ui/`
- **WHEN** the AI writes the next artifact
- **THEN** the write is not blocked by any UI rule

#### Scenario: One screenshot switches the mode on
- **GIVEN** a `clarify` change with the screenshot `sources/ui/01-orders-list.png` and no `ui-inventory.md`
- **WHEN** the AI writes `proposal.md` after a confirmed Main round
- **THEN** the write is blocked with a message that says the UI inventory is missing
