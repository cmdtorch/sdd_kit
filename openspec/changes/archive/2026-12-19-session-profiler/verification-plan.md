# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| profiler/session-report | The command | Successful run | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | The command | Nothing to profile | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | The command | Unknown option | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | The command | Missing logs folder | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | The command | Not part of the installed kit | integration | yes | the installer run into an empty temporary project | — |
| profiler/session-report | Sessions of a change | Sessions found by the change name | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Sessions of a change | Archived folder counts | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Sessions of a change | A command with the change name | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Sessions of a change | A longer change name is not a match | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Sessions of a change | Text written into a file is not a mention | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Sessions of a change | No session found | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Sessions of a change | Default logs folder | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Named session files | Two named files | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Named session files | Files and a change name | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Named session files | Unreadable named file | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | The part of a session that belongs to the change | A session with two changes | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | The part of a session that belongs to the change | Another change inside the part | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | The part of a session that belongs to the change | Two sessions at the same time | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Subagents | Subagent reported | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Subagents | Subagent without its description file | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Subagent records count | Test run inside a subagent | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Subagent records count | Total tokens include subagents | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Kinds of time | Parts add up | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Kinds of time | A tool call | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Kinds of time | Two parallel tool calls | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Kinds of time | A subagent call | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Kinds of time | Model time | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Kinds of time | Hook time | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Kinds of time | Failed API request | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Test and E2E runs | E2E run | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Test and E2E runs | Test run | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Test and E2E runs | Package manager and wrapper runs | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Test and E2E runs | A command that only names a runner | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Test and E2E runs | Other command | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waiting for a human and breaks | Short pause | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waiting for a human and breaks | Pause of exactly the threshold | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waiting for a human and breaks | Long pause | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waiting for a human and breaks | Changed threshold | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waiting for a human and breaks | Invalid threshold | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waiting for a human and breaks | Inserted text is not a human | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Hooks | Hook run time | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Hooks | A blocked call | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Hooks | A stop hook kept a turn going | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Tokens | Split model call counted once | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Stages | Stage durations | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Stages | Time before the first stage | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Stages | A stage that did not happen | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Stages | Events out of order | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Stages | Verify stage | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Stages | What starts verify and archive | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waste | Repeated read | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waste | What counts as a write | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waste | Another range of a file is not a repeat | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waste | Read after a change is not waste | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waste | Repeated test run | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waste | Different test commands are not a repeat | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waste | A write between runs resets | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waste | Failed tool call | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waste | Command cut by the limit | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waste | Small task with a large context | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waste | Slow call with little output | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Waste | Large context growth | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | The most expensive places | Top list by time | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | The most expensive places | Top list by tokens | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | What a report may contain | Prompt text left out | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | What a report may contain | Long command cut | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Secrets masked | Bearer header | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Secrets masked | Named variable and option | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Secrets masked | Key header and user password | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Secrets masked | Password in a URL | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Secrets masked | Secret at the cut | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Secrets masked | Known key prefix | unit | yes | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Unrecognised records | Broken line | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Output | Output folder | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Output | Existing files overwritten | integration | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Output | Kit version | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/session-report | Output | Kit version not found | unit | no | synthetic session logs written by `tests/helpers/session-log.mjs` in a temporary folder | — |
| profiler/comparison | Comparison table | Two results compared | unit | no | two hand-written JSON results in a temporary folder | — |
| profiler/comparison | Comparison table | Different break thresholds | unit | no | two hand-written JSON results in a temporary folder | — |
| profiler/comparison | Comparison table | Missing argument | integration | no | two hand-written JSON results in a temporary folder | — |
| profiler/comparison | Comparison table | Metric only in one result | unit | no | two hand-written JSON results in a temporary folder | — |
| profiler/comparison | Growth marked | Growth over 10 % | unit | no | two hand-written JSON results in a temporary folder | — |
| profiler/comparison | Growth marked | Growth of exactly 10 % | unit | no | two hand-written JSON results in a temporary folder | — |
| profiler/comparison | Growth marked | Zero base | unit | no | two hand-written JSON results in a temporary folder | — |
| profiler/comparison | Exit code | Grown metrics still exit 0 | integration | no | two hand-written JSON results in a temporary folder | — |
| profiler/comparison | Exit code | Missing result file | integration | no | two hand-written JSON results in a temporary folder | — |
| profiler/comparison | Exit code | Invalid input | integration | no | two hand-written JSON results in a temporary folder | — |
| profiler/comparison | Exit code | Unknown format version | integration | no | two hand-written JSON results in a temporary folder | — |
| profiler/comparison | Labels | Kit versions as headers | unit | no | two hand-written JSON results in a temporary folder | — |
| profiler/comparison | Labels | Result without a change name | unit | no | two hand-written JSON results in a temporary folder | — |
| profiler/comparison | Labels | Result without a kit version | unit | no | two hand-written JSON results in a temporary folder | — |

## Exclusions

None.

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| profiler/session-report | The command | [Q2][Q13] |
| profiler/session-report | Sessions of a change | [Q3][Q17] |
| profiler/session-report | Named session files | [Q3] |
| profiler/session-report | The part of a session that belongs to the change | [Q12] |
| profiler/session-report | Subagents | [Q3][Q4] |
| profiler/session-report | Subagent records count | [Q4][Q7][desc] |
| profiler/session-report | Kinds of time | [Q4] |
| profiler/session-report | Test and E2E runs | [Q4][Q15] |
| profiler/session-report | Waiting for a human and breaks | [Q5] |
| profiler/session-report | Hooks | [Q4][Q7] |
| profiler/session-report | Tokens | [Q10][desc] |
| profiler/session-report | Stages | [Q6][Q16] |
| profiler/session-report | Waste | [Q7][Q17][desc] |
| profiler/session-report | The most expensive places | [Q17][D1] |
| profiler/session-report | What a report may contain | [Q9][Q17] |
| profiler/session-report | Secrets masked | [Q9] |
| profiler/session-report | Unrecognised records | [D1] |
| profiler/session-report | Output | [Q8][Q13] |
| profiler/comparison | Comparison table | [Q8][Q14] |
| profiler/comparison | Growth marked | [Q14] |
| profiler/comparison | Exit code | [Q14] |
| profiler/comparison | Labels | [Q8][D1] |

## Environment

- Node.js 22.12 or later; no service, database or network. Integration tests run `node profiler/profile.mjs` as a
  child process on logs and results in a temporary folder, with `CLAUDE_CONFIG_DIR` pointed at that folder.
- Unit tests call the library functions of `profiler/lib/` on records built in the test.
- Assumed without a question: the scenarios that guard secrets and client data (masking, no prompt text), the
  correctness of the totals (parts add up, split model calls counted once, parallel calls) and the change matching
  are critical; every scenario is automated, none is manual, because the tool has no user interface and touches no
  shared data.
- Running application: no
