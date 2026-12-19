# Spec Delta

## MODIFIED Requirements

### Requirement: Group plan lines
On both kit schemas (`clarify` and `lean`), the `tasks` instruction SHALL tell the agent to write three lines right under each task group heading of `tasks.md`, before its tasks: `Depends on:`, `Area:` and `Shared:`.

#### Scenario: Tasks instruction shows the plan lines
- **GIVEN** the installed kit
- **WHEN** the `tasks` instruction of `clarify` or of `lean` is read
- **THEN** it tells the agent to write the lines `Depends on:`, `Area:` and `Shared:` under every task group heading, with an example

#### Scenario: Group with its plan lines
- **GIVEN** a group `## 2. Order API` that depends on group 1, changes `src/api/orders/` and adds a library
- **WHEN** the agent writes `tasks.md`
- **THEN** the group heading is followed by `Depends on: 1`, `Area: src/api/orders/` and `Shared: dependencies`

### Requirement: Every task group names its shared resources
The `Shared:` line SHALL list the shared resources the group changes or its tests use, from this set: `dependencies` (dependency manifests and lock files), `migrations` (database migrations and schema), `settings` (shared project settings: build, linter, test configuration, environment variables), `assembly` (shared assembly points: route files, module registration), `database`, `ports`, `docker`; or say `none`.

#### Scenario: Tasks instruction lists the shared resources
- **GIVEN** the installed kit
- **WHEN** the `tasks` instruction of `clarify` or of `lean` is read
- **THEN** it names the shared resources `dependencies`, `migrations`, `settings`, `assembly`, `database`, `ports` and `docker`, each with what it covers

#### Scenario: Group installs a library
- **GIVEN** a task group whose tasks add a new library to the project
- **WHEN** the agent writes `tasks.md`
- **THEN** its `Shared:` line contains `dependencies`

#### Scenario: Group whose tests use the database
- **GIVEN** a task group whose tests read and write the project's test database and that changes no shared file
- **WHEN** the agent writes `tasks.md`
- **THEN** its `Shared:` line contains `database` and none of `dependencies`, `migrations`, `settings`, `assembly`

### Requirement: Group size limit
The `tasks` instruction SHALL tell the agent to keep each task group to at most 5 tasks and about 10 touched files, so that one subagent doing the group stays within about 200 to 300 thousand tokens of context, and to split a larger group into several groups. The limit is a rule for the agent only: no check SHALL block or report a group above it.

#### Scenario: Tasks instruction states the limit
- **GIVEN** the installed kit
- **WHEN** the `tasks` instruction of `clarify` or of `lean` is read
- **THEN** it says that a task group has at most 5 tasks and about 10 touched files and that a larger group is split

#### Scenario: Large group is split
- **GIVEN** a piece of work that needs 9 tasks
- **WHEN** the agent writes `tasks.md`
- **THEN** the work is spread over at least two task groups of at most 5 tasks each

#### Scenario: Group above the limit is not blocked
- **GIVEN** a `tasks.md` with a task group of 7 tasks
- **WHEN** the agent writes `tasks.md`
- **THEN** the write is not blocked and the kit's checks report no error or warning about the group size
