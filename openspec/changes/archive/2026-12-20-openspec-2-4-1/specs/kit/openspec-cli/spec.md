## RENAMED Requirements

- FROM: `### Requirement: The kit is pinned to OpenSpec 2.2.0`
- TO: `### Requirement: The kit is pinned to OpenSpec 2.4.1`

## MODIFIED Requirements

### Requirement: The kit is pinned to OpenSpec 2.4.1
The kit SHALL be pinned to OpenSpec 2.4.1. The installer SHALL refuse to install or update with another OpenSpec version unless `--allow-version-mismatch` is passed, and its message SHALL name the command that installs the pinned version.

#### Scenario: Install with an older OpenSpec is refused
- **GIVEN** OpenSpec 1.15.0 is the installed CLI
- **WHEN** the developer runs `sdd-kit install --yes` in a git project
- **THEN** the installer exits with an error, writes no file, and its message names `npm i -g @fission-ai/openspec@2.4.1`

#### Scenario: Update with an older OpenSpec is refused
- **GIVEN** a project with kit 0.7.0 and OpenSpec 1.15.0 as the installed CLI
- **WHEN** the developer runs `sdd-kit update --yes` with the new kit
- **THEN** the installer exits with an error, changes no file, and its message names `npm i -g @fission-ai/openspec@2.4.1`

#### Scenario: Install with the pinned OpenSpec goes on
- **GIVEN** OpenSpec 2.4.1 is the installed CLI
- **WHEN** the developer runs `sdd-kit install --yes` in a git project
- **THEN** the install completes and `openspec/tooling/kit.json` holds `"openspecVersion": "2.4.1"`

### Requirement: OpenSpec skills are installed into the project
The installer and `node openspec/tooling/bin/openspec.mjs init|update` SHALL install the OpenSpec skills of the kit profile into the project: one copy in `.agents/skills/<skill>/` and a link `.claude/skills/<skill>` to it. They SHALL NOT write skills outside the project or change the developer's own OpenSpec configuration.

#### Scenario: New project gets the kit profile skills in the project
- **GIVEN** a git project without `openspec/` and OpenSpec 2.4.1
- **WHEN** the developer runs `sdd-kit install --yes`
- **THEN** `.agents/skills/` holds `openspec-new-change`, `openspec-continue-change`, `openspec-apply-change`, `openspec-verify-change`, `openspec-archive-change`, `openspec-explore`, `openspec-update-change`, `openspec-sync-specs` and `openspec`, each with a `SKILL.md`
- **AND** `.claude/skills/<name>` is a link to `.agents/skills/<name>` for each of them
- **AND** there is no `openspec-propose` skill in either folder

#### Scenario: Nothing is written outside the project
- **GIVEN** a git project, OpenSpec 2.4.1, and a home folder whose `.claude/skills/`, `.agents/skills/` and `.config/openspec/` folders have known contents, and `XDG_CONFIG_HOME` unset
- **WHEN** the developer runs `sdd-kit install --yes`
- **THEN** those three folders hold the same files with the same contents as before

#### Scenario: Nothing is written into the Claude config folder
- **GIVEN** a git project, OpenSpec 2.4.1, and `CLAUDE_CONFIG_DIR` set to a folder whose `skills/` folder has known contents
- **WHEN** the developer runs `sdd-kit install --yes`, then `node openspec/tooling/bin/openspec.mjs init --scope global --tools claude`
- **THEN** that `skills/` folder holds the same files with the same contents as before

#### Scenario: Update of a project installed with OpenSpec 1.15.0 moves the skills
- **GIVEN** a project with kit 0.7.0 installed with OpenSpec 1.15.0: skills as folders in `.claude/skills/openspec-*` and command files in `.claude/commands/opsx/`
- **WHEN** the developer runs `sdd-kit update --yes` with OpenSpec 2.4.1
- **THEN** `.claude/skills/openspec-new-change` is a link to `.agents/skills/openspec-new-change`
- **AND** `.claude/commands/opsx/` holds none of `new.md`, `continue.md`, `apply.md`, `verify.md`, `archive.md`, `explore.md`, `sync.md` and `update.md` that OpenSpec 1.15.0 generated unedited

### Requirement: The project's skills are versioned
The kit's `.gitignore` rules SHALL let git track `.agents/skills/openspec*/` and the links `.claude/skills/openspec*`, the `openspec` router skill included. A line that ignores `.agents/` as a whole (the same forms as for `.claude/`) SHALL be commented out like a whole-`.claude/` line, with only `.agents/skills/openspec*` let in, and `uninstall` SHALL restore it.

#### Scenario: Skill links are tracked when `.claude/` was ignored
- **GIVEN** a git project whose `.gitignore` holds the line `.claude/`, after `sdd-kit install --yes`
- **WHEN** the developer runs `git add -A`
- **THEN** the index holds `.claude/skills/openspec` and `.claude/skills/openspec-new-change` as symbolic links, and `.agents/skills/openspec-new-change/SKILL.md`

#### Scenario: Update of a 0.7.0 project tracks the links
- **GIVEN** a project with kit 0.7.0 whose `.gitignore` holds the line `.claude/` and the kit rule `!.claude/skills/openspec-*/`
- **WHEN** the developer runs `sdd-kit update --yes` with OpenSpec 2.4.1 and then `git add -A`
- **THEN** `.gitignore` no longer holds `!.claude/skills/openspec-*/`
- **AND** the index holds `.claude/skills/openspec` and `.claude/skills/openspec-new-change` as symbolic links, and `.agents/skills/openspec-new-change/SKILL.md`

#### Scenario: Other forms of the whole-`.agents/` line are commented out
- **GIVEN** a git project whose `.gitignore` holds the line `/.agents`
- **WHEN** the developer runs `sdd-kit install --yes`
- **THEN** `.gitignore` holds `# sdd-kit disabled: /.agents` in place of that line

#### Scenario: A whole-`.agents/` ignore line is commented out
- **GIVEN** a git project whose `.gitignore` holds the line `.agents/`
- **WHEN** the developer runs `sdd-kit install --yes` and then `git add -A`
- **THEN** `.gitignore` holds `# sdd-kit disabled: .agents/` in place of that line
- **AND** the index holds `.agents/skills/openspec-new-change/SKILL.md`
- **AND** a file `.agents/other/notes.md` present in the project is not in the index

#### Scenario: Uninstall restores the `.agents/` line
- **GIVEN** a project whose `.gitignore` line `.agents/` the installer commented out
- **WHEN** the developer runs `sdd-kit uninstall --yes`
- **THEN** `.gitignore` holds the line `.agents/` again and no `# sdd-kit disabled:` line

### Requirement: The router skill is kept as OpenSpec ships it
The `openspec` router skill that OpenSpec installs with every profile SHALL stay installed, and the kit's skill checks SHALL NOT report it.

#### Scenario: Router skill is not reported as drift
- **GIVEN** a project after `sdd-kit install --yes` with OpenSpec 2.4.1
- **WHEN** the developer runs `node openspec/tooling/bin/doctor.mjs`
- **THEN** `.claude/skills/openspec` exists and the `skills` line of the report is `ok`

### Requirement: Update names the active changes
When `sdd-kit update` moves a project from a kit pinned to OpenSpec 1.x, it SHALL list every active change (every folder of `openspec/changes/` except `archive/`) by name and say that it goes on with the OpenSpec skills (`/openspec-continue-change`, `/openspec-apply-change`), and SHALL then update. Other updates, and projects without active changes, get no such message.

#### Scenario: Active changes are listed and the update completes
- **GIVEN** a project with kit 0.7.0 and the active changes `add-export` on `clarify` and `old-fix` on `spec-driven`
- **WHEN** the developer runs `sdd-kit update --yes`
- **THEN** the output names `add-export` and `old-fix`, `/openspec-continue-change` and `/openspec-apply-change`
- **AND** the update completes and `openspec/tooling/kit.json` holds the new kit version

#### Scenario: No active changes, no message
- **GIVEN** a project with kit 0.7.0 whose `openspec/changes/` holds only `archive/`
- **WHEN** the developer runs `sdd-kit update --yes`
- **THEN** the output names no change and does not name `/openspec-continue-change`

#### Scenario: A later update does not repeat the message
- **GIVEN** a project with kit 0.8.0 pinned to OpenSpec 2.2.0 and the active change `add-export`
- **WHEN** the developer runs `sdd-kit update --yes`
- **THEN** the output does not name `add-export` or `/openspec-continue-change`

### Requirement: Leftover `/opsx` command files are reported
`doctor` SHALL report each file left in `.claude/commands/opsx/` as a warning that names the file and says to delete it.

#### Scenario: An edited command file is left behind
- **GIVEN** a project after `sdd-kit update --yes` with OpenSpec 2.4.1 that still holds an edited `.claude/commands/opsx/apply.md`
- **WHEN** the developer runs `node openspec/tooling/bin/doctor.mjs`
- **THEN** the report holds a warning naming `.claude/commands/opsx/apply.md` that says to delete it

#### Scenario: No command files, no warning
- **GIVEN** a project after `sdd-kit install --yes` with OpenSpec 2.4.1
- **WHEN** the developer runs `node openspec/tooling/bin/doctor.mjs`
- **THEN** the report names no file under `.claude/commands/opsx/`

## ADDED Requirements

### Requirement: The kit's lint accepts the settings of OpenSpec 2.4.1
`lint-kit` SHALL accept, without an error, the settings OpenSpec 2.4.1 adds: the keys `lifecycle` and `presets` in `openspec/config.yaml`, `store` as a store id or as a map with `id` and `checkout`, and the key `preset` in a change's `.openspec.yaml`. It SHALL still report an unknown key.

#### Scenario: A project with lifecycle actions and a preset
- **GIVEN** a project on the kit whose `openspec/config.yaml` has a `lifecycle:` block and a `presets:` list, and a change whose `.openspec.yaml` has `preset: team`
- **WHEN** `lint-kit` runs
- **THEN** it reports no error about these keys

#### Scenario: A store with a dedicated checkout
- **GIVEN** a project whose `openspec/config.yaml` has `store:` with `id: plans` and `checkout: dedicated`
- **WHEN** `lint-kit` runs
- **THEN** it reports no error about `store`

#### Scenario: An unknown key is still reported
- **GIVEN** a project whose `openspec/config.yaml` has the key `workflow: fast`
- **WHEN** `lint-kit` runs
- **THEN** it reports an error that names `workflow`
