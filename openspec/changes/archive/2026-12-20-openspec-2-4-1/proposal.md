## Why

The kit is pinned to OpenSpec 2.2.0, and 2.4.1 is the latest release (2026-12-12). The owner asked to move to the
latest version on 2026-12-20. Between them: lifecycle actions (2.3.0), presets and dedicated store checkouts (2.4.0), and fixes
(2.4.1), among them `init --scope project` saving the scope in the project config and `update` no longer changing
global skills from inside a project. The built-in `spec-driven` schema and its templates are unchanged, and the
validator's rules are unchanged (only the schema lookup was refactored). With the pin raised, the suite fails only
where a test or a page names 2.2.0.

## What Changes

- **BREAKING:** the pinned OpenSpec CLI is 2.4.1 (was 2.2.0): `openspecVersion` in `kit/openspec/tooling/kit.json`
  and `PINNED_VERSION` in the test helper. Until a developer runs `npm i -g @fission-ai/openspec@2.4.1`, doctor
  reports an error and session start warns, as with every earlier pin raise.
- Re-verify `docs/openspec-facts.md` against 2.4.1: the rows the tooling relies on (config fields, validate rules,
  `init`/`update` scope and skills, `instructions --json` fields, `status --json`, archive), marking what changed.
- Tests and docs that name the pinned version move to 2.4.1: README, `docs/guide/install.md`, the site's Install page,
  `CONTRIBUTING.md`, `CLAUDE.md`, the installer and session-start tests; comments in `check-specs.mjs` and
  `lib/project.mjs` that name the validator version.
- Two kit fixes found while re-checking the facts: the OpenSpec process the kit starts no longer inherits
  `CLAUDE_CONFIG_DIR` and the other agent home variables (OpenSpec's skills library wrote skill links into the
  developer's Claude config folder, on 2.2.0 too); `lint-kit` accepts the settings 2.4.1 adds (`lifecycle`,
  `presets`, `store` as a map, a change's `preset`), so projects can use them.
- `docs/decisions.md`: a new R entry; `CHANGELOG.md`: `## 0.14.0`, marked **Breaking**; version 0.14.0.

## Clarifications

- **UI mockups:** none; the change has no UI. (Maintainer decision; the owner delegated decisions.)
- **New OpenSpec features (lifecycle actions, presets, dedicated store checkouts):** not adopted by the kit in this
  change. Projects may use them; the kit neither blocks nor relies on them. Adopting one is a later change.
- **`fixtures/upstream/spec-driven-2.2.0/`:** renamed to `spec-driven-2.4.1`; its content is byte-for-byte the same.
- **Historical mentions** (for example "kit 0.8.0 pinned to OpenSpec 2.2.0", the 2.2.0 entries of the changelog and
  the decisions) stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `kit/openspec-cli`: the pinned version is 2.4.1 (the pin requirement is renamed), and the installer scenarios run
  with 2.4.1.
- `checks/delta-specs`: the check mirrors `openspec validate` 2.4.1, whose rule is the same as in 2.2.0.
- Depends on the change `check-specs-renamed` (archived first): its fix lets the renamed pin requirement keep its
  scenario names.

## Impact

- `kit/openspec/tooling/kit.json`, `tests/helpers/openspec.mjs`, tests that name the version, `docs/openspec-facts.md`,
  user docs and the site, `fixtures/upstream/`, CHANGELOG, decisions, versions.
- Every developer of a project on the kit installs OpenSpec 2.4.1 after `sdd-kit update`. A project still on an
  older kit keeps its own pin; its doctor reports the mismatch until it updates the kit.
