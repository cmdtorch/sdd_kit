# Proposal

## Why

`e2e-run.mjs` passes the change's E2E test files to Playwright by name, but Playwright reads every file argument as
an unanchored, case-insensitive regular expression on the absolute path (`new RegExp(arg, 'gi')`, Playwright 1.63
`forceRegExp`). So a selected `export.spec.ts` also runs `bulk-export.spec.ts` of another change, and the dot matches
any character. The selection must run exactly the change's files.

## What Changes

- For each file it selects, `e2e-run.mjs` passes an exact file pattern in Playwright's `/…/` form: the file's path
  from the project root (the `Tests:` folder and the file in it), with regular-expression characters escaped,
  anchored at a path separator before it and at the end — `e2e/export.spec.ts` becomes
  `/(?:^|\/)e2e\/export\.spec\.ts$/`, which matches neither `e2e/bulk-export.spec.ts` nor
  `e2e/orders/export.spec.ts`. Checked with a real Playwright 1.63 `--list`. Playwright uses such an argument as the
  regular expression itself.
- The first output line shows these patterns; files named by the developer after `--` are still passed as given.
- Released in 0.11.0 (not tagged yet): the CHANGELOG item of the selection mentions the exact match.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `e2e/tests`: "The E2E stage runs only the change's E2E tests" — the selected files are passed as exact patterns;
  a file with a similar name is not run.

## Impact

- `kit/openspec/tooling/bin/e2e-run.mjs` (and `lib/e2e-items.mjs` if the pattern builder lives there).
- `tests/e2e-stage.test.mjs` (the assertions on Playwright's arguments and the first output line).
- `kit/openspec/protocols/e2e.md` §7 if it shows the selected argument; `docs/how-it-works.md`; `CHANGELOG.md`.

## Clarifications

- Mockups: none; tooling only. Not asked.
- Request (the owner, 2026-12-15): "поправь ограничение с регуляркой в e2e-run". Pattern form checked against
  Playwright 1.63 (`lib/common/index.js` `createFiltersFromArguments`, `lib/util.js` `forceRegExp`).
