# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| bench/run | The next message after planning | An open task after a turn | integration | yes | stub agent (`tests/helpers/bench-stub-claude.mjs`) and a test bench root; feature `2-due-dates` | — |
| bench/run | The next message after planning | Tasks done without the apply report | integration | no | same stub setup | — |
| bench/run | The next message after planning | Verify sent once | integration | no | same stub setup | — |
| bench/run | The next message after planning | Archive blocked | integration | no | same stub setup | — |
| bench/run | The next message after planning | A question in apply | integration | yes | same stub setup; answers file with an `## After planning` entry `### playwright, run` | — |
| bench/run | Limits | Turn limit | integration | no | same stub setup, `--max-turns 3` | — |
| bench/run | Limits | Cost limit | integration | yes | stub with a new session per turn and a total of 30 USD, `--max-cost 50` | — |
| bench/run | Turn cost | Resumed session cost | integration | yes | stub with one session and totals 1, 3, 6 USD, `--max-cost 5` | — |
| bench/run | Limits | Time limit | integration | no | stub with 2-second turns, `--max-minutes 0.05` | — |
| bench/answers | The chat reply after planning | Chat entry used after planning | integration | yes | same as "A question in apply" | — |
| bench/answers | The chat reply after planning | Default reply after planning | integration | no | same as "An open task after a turn" | — |
| bench/answers | The chat reply after planning | Planning chat entries not used after planning | integration | yes | stub setup; answers file with a `## Chat` entry `### consent` and no `## After planning` entry | — |
| bench/answers | The answers file | Entry read | unit | no | existing test | — |
| bench/answers | The answers file | No answers file | integration | no | existing test | — |
| bench/answers | The answers file | Malformed entry | integration | no | existing test | — |

## Exclusions

| Capability | Scenario | Reason |
|---|---|---|
| — | — | None. |

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| bench/run | The next message after planning | [desc] |
| bench/run | Limits | [desc] |
| bench/run | Turn cost | [desc] |
| bench/answers | The chat reply after planning | [desc] |
| bench/answers | The answers file | [desc] |

## Environment

- Node.js and the repository's test helpers only; the stub agent, no model.
- Running application: no
