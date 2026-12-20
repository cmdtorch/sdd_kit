## Why

`check-specs` reports a scenario name as taken when the main spec already has it, except in a requirement that the
delta modifies or removes. A requirement renamed under `## RENAMED Requirements` is not excluded, so a delta that
renames a requirement and keeps its scenarios (the usual case, for example "The kit is pinned to OpenSpec 2.2.0" →
"2.4.1") gets one false error per scenario, and the archive gate blocks the change. Found while planning the change
`openspec-2-4-1`.

## What Changes

- `check-specs`: the old name of a requirement renamed under RENAMED no longer counts its scenario names as taken.
- A new requirement in `checks/delta-specs` states the uniqueness rule, which no spec stated so far.
- Not breaking; it is released with the next kit version.

## Clarifications

- **UI mockups:** none; the change has no UI. (Maintainer decision; the owner delegated decisions.)

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `checks/delta-specs`: a requirement on unique scenario names within a capability, a renamed requirement included.

## Impact

- `kit/openspec/tooling/checks/check-specs.mjs`, `tests/delta-specs.test.mjs` (or the test file of `check-specs`),
  `docs/how-it-works.md` (the `check-specs` row), `CHANGELOG.md` (`## Unreleased`).
