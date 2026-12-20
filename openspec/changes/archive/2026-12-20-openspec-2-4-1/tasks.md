# Tasks

Own test files run with `node --import ./tests/helpers/isolate-tmp.mjs --test tests/<name>.test.mjs`, with OpenSpec
2.4.1 first on `PATH`.

## 1. The pin and the tests

Depends on: none
Area: kit/openspec/tooling/kit.json, tests/, fixtures/upstream/
Shared: none

- [x] 1.1 Set `openspecVersion` to 2.4.1 in `kit/openspec/tooling/kit.json` and `PINNED_VERSION` in `tests/helpers/openspec.mjs`; rename `fixtures/upstream/spec-driven-2.2.0/` to `spec-driven-2.4.1/` after checking it is byte-for-byte the 2.4.1 built-in schema, and update its references
- [x] 1.2 Move the version literals of the tests that name the pinned version to 2.4.1 (the installer, session-start, doctor and release tests and their scenario names where they name the version), keeping the historical ones (kit 0.8.0 on 2.2.0, the 1.15.0 layout); verify every test file that failed on 2.4.1 passes with 2.4.1 on `PATH`

## 2. Facts and docs

Depends on: 1
Area: docs/openspec-facts.md, kit/openspec/tooling/checks/check-specs.mjs, kit/openspec/tooling/lib/project.mjs, README.md, docs/guide/install.md, site/src/content/docs/start/install.md, CONTRIBUTING.md, CLAUDE.md, docs/how-it-works.md, docs/decisions.md, CHANGELOG.md, package.json
Shared: none

- [x] 2.1 Re-verify `docs/openspec-facts.md` against 2.4.1 (re-run the checks of the rows the tooling relies on: config fields, validate rules, `init`/`update` scope and skills, global skills, `instructions --json` and `status --json` fields, archive); mark changed rows `*(changed in 2.4.1)*`; report any fact the kit's tooling depends on that changed
- [x] 2.2 Move the current-version mentions to 2.4.1 in the user docs and the site (README, `docs/guide/install.md`, the site's Install page), `CONTRIBUTING.md`, `CLAUDE.md`, `docs/how-it-works.md` where it states the current behaviour, and the comments of `check-specs.mjs` and `lib/project.mjs` that name the validator version; keep historical mentions
- [x] 2.3 Add R90 to `docs/decisions.md` (OpenSpec pinned to 2.4.1; new upstream features not adopted yet; schema unchanged); turn `## Unreleased` of `CHANGELOG.md` into `## 0.14.0 — 2026-12-20` with a **Breaking** pin bullet and the upgrade line, and set version 0.14.0 where 0.13.1 is the current version (as `CONTRIBUTING.md` "Releasing" says); verify `tests/release.test.mjs` passes

## 3. Final checks

Depends on: 1, 2
Area: none
Shared: none

- [x] 3.1 Run the `test-reviewer` subagent and fix its blocker and major findings
- [x] 3.2 Run the full suite once with OpenSpec 2.4.1 on `PATH` and `node openspec/tooling/bin/doctor.mjs`; fix what fails
- [x] 3.3 Write `apply-report.md` and run `node openspec/tooling/checks/check-traceability.mjs --change openspec-2-4-1 --markers`

## 4. Kit fixes from the facts

Depends on: 1
Area: kit/openspec/tooling/lib/project.mjs, kit/openspec/tooling/checks/lint-kit.mjs, tests/, docs/how-it-works.md, CHANGELOG.md, docs/decisions.md
Shared: none

- [x] 4.1 Write failing tests for "Nothing is written into the Claude config folder" (kit/openspec-cli) and for the three scenarios of "The kit's lint accepts the settings of OpenSpec 2.4.1", each with its `@scenario` marker; verify they fail (the unknown-key one may pass)
- [x] 4.2 In `openspecEnv` drop `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `AUTOHAND_HOME`, `GROK_HOME`, `HERMES_HOME`, `REASONIX_HOME`, `SARVAM_HOME`, `VIBE_HOME` and `FLATPAK_XDG_CONFIG_HOME` (as `docs/openspec-facts.md` W18 lists); in `lint-kit` accept `lifecycle`, `presets`, `store` as a string or a map with `id` and `checkout`, and a change's `preset`; update the header comments and `docs/how-it-works.md`; add both fixes to the `## 0.14.0` entry of `CHANGELOG.md` and to R90 (also: 2.4.1 `init` writes `skillsScope: project` itself, without the kit's marker, so `uninstall` keeps that line); verify the tests pass
