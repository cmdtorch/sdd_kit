---
description: sdd-kit — prune the E2E tests of archived changes (keep the main path, delete what is covered below the interface)
argument-hint: "[archived-change]"
---
<!-- sdd-kit: managed file. Do not edit; local changes are overwritten on kit update. -->
Prune the E2E tests of archived change `$ARGUMENTS`. Follow `openspec/protocols/e2e.md` §13 exactly.

1. With a name, prune only that archived change (`archive/<name>` or the bare `<name>` of the archive): list its
   tests with `node openspec/tooling/bin/e2e-prune.mjs --change archive/<name>`. When the script ends with an error
   (no archived change has that name, an open change, a change already pruned, a change without E2E tests), tell the
   developer its message and change no file.
2. Without a name, run `node openspec/tooling/bin/e2e-prune.mjs --pending` and prune the listed changes one at a
   time, each with its own list and the developer's consent. When it lists none, say there is nothing to prune and
   change no file.
3. For each change: split its tests into keep and delete, show both groups before any file changes, delete only
   what the developer agrees to (a "not covered" test only by an explicit agreement to delete that test), tag every
   kept test `@regression`, and write the `## Pruning` record in the archived `e2e.md`.

Change only the E2E test files of the pruning and the archived `e2e.md`. Never change an open change's tests or
files, the archived `e2e-runs.json` or any other artifact.
