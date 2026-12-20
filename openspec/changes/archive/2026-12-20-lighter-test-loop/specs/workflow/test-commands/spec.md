# Spec Delta

## MODIFIED Requirements

### Requirement: Test commands file
The project MAY keep its test commands in `openspec/test-commands.md`. A command SHALL be a list item ``- <label>: `<command>` `` with the label `One file`, `Failed only`, `Full suite` or `Quick check`, optionally followed by ` — <n> min`, a whole number of minutes. The one-file command holds the placeholder `<file>`. Every other line is free text and is ignored. The file SHALL hold no quality-check command but the quick check, and no start or stop command or address of the application.

#### Scenario: File with three commands
- **WHEN** `openspec/test-commands.md` holds the lines ``- One file: `make test FILE=<file>` — 1 min``, ``- Failed only: `make test-failed` `` and ``- Full suite: `make test` — 12 min``
- **THEN** the agent runs the test file `tests/orders.test` with `make test FILE=tests/orders.test`
- **AND** it treats the full suite as a run of 12 minutes and the failed-only run as a run of unknown duration

#### Scenario: Line that is not a command item
- **WHEN** the file holds the heading `# Test commands`, a sentence of notes and the line `- Full suite: make test` without backticks
- **THEN** the heading and the notes are ignored
- **AND** the file counts as having no full-suite command

#### Scenario: Duration in another form
- **WHEN** the file holds ``- Full suite: `make test` — 90 s``
- **THEN** the command counts and has no duration

#### Scenario: Same label twice
- **WHEN** the file, outside a meta-repository, holds two `- Full suite:` items
- **THEN** the first one counts

#### Scenario: Quality checks stay in the instructions
- **WHEN** the agent drafts the file for a project whose README names `make test` and `make lint`
- **THEN** the draft holds `make test` and no line for `make lint`

#### Scenario: Quick check item with the placeholder
- **WHEN** the file holds ``- Quick check: `npx eslint <files>` ``
- **THEN** the file counts as having the quick-check command `npx eslint <files>` with no duration

#### Scenario: Quick check item without the placeholder
- **WHEN** the file holds ``- Quick check: `make lint` ``
- **THEN** the file counts as having no quick-check command

#### Scenario: Quick check item with a duration
- **WHEN** the file holds ``- Quick check: `make lint FILES="<files>"` — 1 min``
- **THEN** the file counts as having the quick-check command `make lint FILES="<files>"` with a duration of 1 minute

## ADDED Requirements

### Requirement: The quick-check command takes the changed files
The `Quick check` item is optional. Its command SHALL hold the placeholder `<files>`; the agent replaces it with the files to check, separated by single spaces, each as a path relative to the root of the repository where the command runs (in a meta-repository the root of the group's clone). A `Quick check` item without `<files>` SHALL count as no quick-check command. In a meta-repository each `## Repository: <name>` section has its own `Quick check` item.

#### Scenario: Paths replace the placeholder
- **GIVEN** a file with ``- Quick check: `npx eslint <files>` ``
- **WHEN** the files `src/a.ts` and `src/lib/b.ts` are checked
- **THEN** the command run is `npx eslint src/a.ts src/lib/b.ts`

#### Scenario: Quick check in a repository section
- **GIVEN** a root file with ``Quick check: `mise run lint:frontend -- <files>` `` under `## Repository: frontend` and no `Quick check` item under `## Repository: backend`
- **WHEN** the quick check of a `[frontend]` group and of a `[backend]` group is looked up
- **THEN** the `[frontend]` group has the command `mise run lint:frontend -- <files>` and the `[backend]` group has no quick-check command

#### Scenario: Paths from the clone's root
- **GIVEN** a meta-repository with the clone `frontend` in the folder `frontend/`, and a root file with ``Quick check: `npx eslint <files>` `` under `## Repository: frontend`
- **WHEN** a `[frontend]` group that changed `frontend/src/cart.ts` and `frontend/src/cart.test.ts` runs its quick check in the clone
- **THEN** the command run is `npx eslint src/cart.ts src/cart.test.ts`

### Requirement: Only the developer adds the quick check
The agent SHALL NOT propose a `Quick check` item: neither in the draft of `openspec/test-commands.md` nor in the ready message at the end of apply, also when the project's instructions name a quality-check command that accepts files. A file without the item SHALL NOT count as a missing command.

#### Scenario: Draft holds no quick check
- **WHEN** the agent drafts the file for a project whose README names `make test` and `npx eslint <path>`
- **THEN** the draft holds no `Quick check` item

#### Scenario: Ready message proposes no quick check
- **GIVEN** a file with `One file:`, `Failed only:` and `Full suite:` items and no `Quick check` item, in a project whose README names `npx eslint <path>`
- **WHEN** apply ends
- **THEN** the ready message proposes no addition to the file
