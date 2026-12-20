# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| kit/openspec-cli | A removed default schema is reset | clarify-qa default is reset on update | integration | yes | temporary project installed with the kit, `kit.json` set to 0.11.0, `schema: clarify-qa` in `openspec/config.yaml`, no active change; `installer/sdd-kit.mjs update --yes` run as a process | — |
| kit/openspec-cli | A removed default schema is reset | clarify-ai-qa default is reset on install | integration | no | temporary project with `openspec/config.yaml` holding `schema: clarify-ai-qa`; `install --yes` run as a process | — |
| kit/openspec-cli | A removed default schema is reset | A project's own default schema is kept | integration | no | same as the first row with `schema: team-flow` | — |
| profiler/session-report | The current change | Reading an archived change is not work on it | unit | no | existing test, kept (results in the same second) | — |
| profiler/session-report | The current change | A call naming two changes keeps the current one | unit | no | existing test, kept | — |
| profiler/session-report | The current change | Time after the last call is not counted | unit | no | existing test; each call gets its result in the same second | — |
| profiler/session-report | The current change | Subagent calls do not switch the change | unit | no | existing test, kept | — |
| profiler/session-report | The current change | A subagent started by the last call counts | integration | yes | `tests/helpers/session-log.mjs` log: Skill call naming `add-export` at 10:00:05, `Agent` call `change-verifier` naming it at 10:00:10 with result at 10:30:00, subagent `v1` with a model call at 10:29:50 (cacheRead 500 000, output 20 000); `gather()` | — |
| profiler/session-report | One session in two files | The same session in two project folders | integration | yes | logs folder with `app/s1.jsonl` and `app-2/s1.jsonl`, the second the first plus two records; `gather()` and the CLI | — |
| profiler/session-report | One session in two files | Subagents of both copies count once | integration | no | both copies with `s1/subagents/agent-v1.jsonl` of 100 000 tokens | — |

## Exclusions

| Capability | Scenario | Reason |
|---|---|---|
| — | — | None. |

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| kit/openspec-cli | A removed default schema is reset | [desc], proposal: Clarifications |
| profiler/session-report | The current change | [desc] |
| profiler/session-report | One session in two files | [desc], proposal: Clarifications |

## Environment

- Node.js and the repository's test helpers only; installer tests run `installer/sdd-kit.mjs` as a process in a
  temporary project; profiler tests build session logs with `tests/helpers/session-log.mjs`.
- Running application: no
