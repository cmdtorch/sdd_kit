# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| kit/openspec-cli | The kit is pinned to OpenSpec 2.4.1 | Install with an older OpenSpec is refused | integration | yes | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | The kit is pinned to OpenSpec 2.4.1 | Update with an older OpenSpec is refused | integration | yes | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | The kit is pinned to OpenSpec 2.4.1 | Install with the pinned OpenSpec goes on | integration | yes | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | OpenSpec skills are installed into the project | New project gets the kit profile skills in the project | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | OpenSpec skills are installed into the project | Nothing is written outside the project | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | OpenSpec skills are installed into the project | Update of a project installed with OpenSpec 1.15.0 moves the skills | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | The project's skills are versioned | Skill links are tracked when `.claude/` was ignored | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | The project's skills are versioned | Update of a 0.7.0 project tracks the links | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | The project's skills are versioned | Other forms of the whole-`.agents/` line are commented out | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | The project's skills are versioned | A whole-`.agents/` ignore line is commented out | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | The project's skills are versioned | Uninstall restores the `.agents/` line | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | The router skill is kept as OpenSpec ships it | Router skill is not reported as drift | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | Update names the active changes | Active changes are listed and the update completes | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | Update names the active changes | No active changes, no message | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | Update names the active changes | A later update does not repeat the message | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | Leftover `/opsx` command files are reported | An edited command file is left behind | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | Leftover `/opsx` command files are reported | No command files, no warning | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| checks/delta-specs | Every scenario has a trigger step and an outcome step | A scenario without WHEN or GIVEN is an error | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| checks/delta-specs | Every scenario has a trigger step and an outcome step | A scenario without THEN is an error | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| checks/delta-specs | Every scenario has a trigger step and an outcome step | GIVEN counts as the trigger step | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| checks/delta-specs | Every scenario has a trigger step and an outcome step | A keyword only in the name or in a fence does not count | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| checks/delta-specs | Every scenario has a trigger step and an outcome step | A bare upper-case keyword inside a line counts | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| checks/delta-specs | Every scenario has a trigger step and an outcome step | A lower-case bare keyword does not count | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| checks/delta-specs | Every scenario has a trigger step and an outcome step | An earlier change only gets a warning | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| checks/delta-specs | Every scenario has a trigger step and an outcome step | The error blocks the next artifact | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| checks/delta-specs | Every scenario has a trigger step and an outcome step | An unstamped change only gets a warning | integration | no | existing test, run with OpenSpec 2.4.1 as the installed CLI; version literals in the test moved to 2.4.1 | — |
| kit/openspec-cli | OpenSpec skills are installed into the project | Nothing is written into the Claude config folder | integration | yes | temporary project and a temporary `CLAUDE_CONFIG_DIR` with a `skills/` file; real install with OpenSpec 2.4.1, then the kit wrapper with `init --scope global --tools claude` (the path that wrote links before the fix); compare the folder before and after | — |
| kit/openspec-cli | The kit's lint accepts the settings of OpenSpec 2.4.1 | A project with lifecycle actions and a preset | integration | no | temporary installed project, config and change files written by the test; `lint-kit` run as a function | — |
| kit/openspec-cli | The kit's lint accepts the settings of OpenSpec 2.4.1 | A store with a dedicated checkout | integration | no | same | — |
| kit/openspec-cli | The kit's lint accepts the settings of OpenSpec 2.4.1 | An unknown key is still reported | integration | no | same | — |

## Exclusions

| Capability | Scenario | Reason |
|---|---|---|
| — | — | None. |

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| kit/openspec-cli | The kit is pinned to OpenSpec 2.4.1 | [desc] |
| kit/openspec-cli | OpenSpec skills are installed into the project | [desc] |
| kit/openspec-cli | The project's skills are versioned | [desc] |
| kit/openspec-cli | The router skill is kept as OpenSpec ships it | [desc] |
| kit/openspec-cli | Update names the active changes | [desc] |
| kit/openspec-cli | The kit's lint accepts the settings of OpenSpec 2.4.1 | [desc] |
| kit/openspec-cli | Leftover `/opsx` command files are reported | [desc] |
| checks/delta-specs | Every scenario has a trigger step and an outcome step | [desc] |

## Environment

- OpenSpec 2.4.1 as the installed CLI (`npm i -g @fission-ai/openspec@2.4.1`); Node.js and the repository's test helpers.
- Running application: no
