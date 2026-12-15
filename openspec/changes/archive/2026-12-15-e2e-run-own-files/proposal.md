# Proposal

## Why

Since 0.11.0 every E2E run of a change must run only the change's E2E test files, but the agent has to find those
files itself and pass them after `--`. A forgotten or incomplete list runs the whole E2E folder, other changes'
tests included, or misses a test. The kit already knows which cases and scenarios of the change need E2E and reads
the references in the test files, so `e2e-run.mjs` can pick the files itself.

## What Changes

- `e2e-run.mjs --change <change>` without file arguments selects the change's E2E test files itself: the files of
  the `Tests:` folder that hold a reference (`@case` / `@scenario`) to an item of the change that needs E2E — on
  `clarify-ai-qa` / `clarify-qa` the cases labelled `e2e`, on `clarify` / `lean` the scenarios under
  `## Scenarios`, in a meta-repository also the plan rows with the level `e2e` (the same items as the archive
  check). It passes them to Playwright before the developer's arguments and names them in its first output line.
- Options after `--` (`-g "<title>"`, `--headed`, `--workers 4`) keep the selection: a title filter runs within the
  change's files.
- File or folder arguments after `--` are used as given, with no files added: the developer's explicit choice.
- When no file of the folder references an item of the change, the script stops with an error that names the
  folder and the reference to write; it starts no Playwright and records no run.
- The E2E protocol, the schemas' apply instructions and the docs say: run `e2e-run.mjs --change <change>`; the
  script runs only the change's files; pass files after `--` only to narrow the run while fixing.
- Released in 0.11.0 together with `own-tests-only` (not tagged yet); the CHANGELOG entry gains this item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `e2e/tests`: the requirement "The E2E stage runs only the change's E2E tests" — the script selects the files.

## Impact

- `kit/openspec/tooling/bin/e2e-run.mjs`; the item list of `checks/check-e2e.mjs` moves into a shared function
  (no change of the check's behaviour).
- `kit/openspec/protocols/e2e.md` §7–§8, `subagents.md` §8, `task-implementer.md` if it names the file list,
  the four schemas' apply instructions.
- Tests: `tests/e2e-stage.test.mjs` and the other tests that run `e2e-run.mjs` without files (their fixtures need
  a test that references the change), the protocol and schema wording tests.
- Docs: `docs/how-it-works.md`, `CHANGELOG.md` 0.11.0, site pages that show the command.

## Clarifications

- Mockups: none; tooling only, no user interface. Settled from the request, not asked.
- Request (the owner, 2026-12-15): "сделай чтобы e2e-run.mjs сам выбирал файлы change". My decisions: explicit
  file arguments win (the developer's choice), options keep the selection, no matching file is an error, released
  in the same 0.11.0.
