# Spec Delta

## ADDED Requirements

### Requirement: Update stops on open changes of a removed schema
`sdd-kit update` SHALL stop before it writes any file when an active change (a folder of `openspec/changes/` except `archive/`) has `schema: clarify-ai-qa` or `schema: clarify-qa` in its `.openspec.yaml`. It SHALL name each such change, say how to go on (archive the change first, or switch it to `clarify` and delete its `test-cases.md`) and exit with a non-zero code, also with `--yes`. Archived changes SHALL NOT stop it.

#### Scenario: Open change on a removed schema stops the update
- **GIVEN** a project with kit 0.11.0 and the active change `add-export` whose `.openspec.yaml` holds `schema: clarify-qa`
- **WHEN** the developer runs `sdd-kit update --yes`
- **THEN** the output names `add-export`, says to archive it first or to switch it to `clarify` and delete its `test-cases.md`, and the command exits with a non-zero code
- **AND** no project file is written or changed, and `openspec/tooling/kit.json` still holds kit version 0.11.0

#### Scenario: Archived change on a removed schema does not stop the update
- **GIVEN** a project with kit 0.11.0 whose only change on `clarify-ai-qa` is `openspec/changes/archive/2026-11-20-sale-export/`, with its `test-cases.md`
- **WHEN** the developer runs `sdd-kit update --yes`
- **THEN** the update completes, `openspec/tooling/kit.json` holds the new kit version, and the archived change is unchanged

#### Scenario: Every open change on a removed schema is named
- **GIVEN** a project with the active changes `add-export` on `clarify-ai-qa`, `add-refunds` on `clarify-qa` and `fix-totals` on `clarify`
- **WHEN** the developer runs `sdd-kit update --yes`
- **THEN** the output names `add-export` and `add-refunds` and does not name `fix-totals`, and the command exits with a non-zero code before it writes anything

#### Scenario: Switched change no longer stops the update
- **GIVEN** the change `add-export` of "Open change on a removed schema stops the update", switched to `schema: clarify` and without its `test-cases.md`
- **WHEN** the developer runs `sdd-kit update --yes` again
- **THEN** the update completes and `openspec/tooling/kit.json` holds the new kit version

#### Scenario: Update without --yes stops the same way
- **GIVEN** a project with kit 0.11.0 and the active change `add-export` whose `.openspec.yaml` holds `schema: clarify-qa`
- **WHEN** the developer runs `sdd-kit update` without `--yes`
- **THEN** the output names `add-export` and says how to go on, no confirmation prompt is shown, and the command exits with a non-zero code
- **AND** no project file is written or changed

#### Scenario: Change without a readable schema does not stop the update
- **GIVEN** a project with kit 0.11.0 and the active changes `draft-a`, which has no `.openspec.yaml`, and `draft-b`, whose `.openspec.yaml` has no `schema:` line
- **WHEN** the developer runs `sdd-kit update --yes`
- **THEN** the update completes and `openspec/tooling/kit.json` holds the new kit version
