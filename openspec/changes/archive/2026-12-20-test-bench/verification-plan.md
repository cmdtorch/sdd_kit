# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| bench/run | The command | Default run | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | The command | Chosen features | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | The command | Unknown feature | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | A feature | Feature read | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | A feature | Feature without a schema | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | A fresh project per feature | Features do not share a project | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | A fresh project per feature | Work folder inside the repository | integration | yes | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | Setup failure | Kit install fails | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | The kit of a git ref | A tag | integration | no | `--kit HEAD` (CI clones have no tags): the label is the working tree kit version and the short id of HEAD; `kit.json` in the copy holds that version | — |
| bench/run | The kit of a git ref | Unknown ref | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | The agent command | Resumed session | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | Agent failure | Agent exits with an error | integration | yes | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | The next message in planning | A clarify feature through every stage | integration | yes | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | The next message in planning | Change not created yet | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | The next message in planning | A lean feature | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | The next message after planning | An open task after a turn | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | The next message after planning | Tasks done without the apply report | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | The next message after planning | Verify sent once | integration | yes | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | The next message after planning | Archive blocked | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | The start message | Clarify start message | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | Limits | Turn limit | integration | yes | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | Limits | Cost limit | integration | yes | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | Limits | Time limit | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder; the stub sleeps 2 s per turn | — |
| bench/run | Results | Results of a finished feature | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | Results | Results folder not in git | unit | no | `git check-ignore bench/results/x/summary.md` in the repository | — |
| bench/run | Summary | Summary row | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | Comparing two runs | Two runs compared | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/run | Comparing two runs | Different models | integration | no | temporary bench root: copy of `bench/project/`, test features, `--claude "node tests/helpers/bench-stub-claude.mjs"` with a scripted session, `BENCH_NPM` set to a stub, `--work` and `--out` in the test temp folder | — |
| bench/answers | The answers file | Entry read | unit | no | answers files and `clarifications.md` texts written by the test; `lib/answers.mjs` called directly | — |
| bench/answers | The answers file | No answers file | unit | no | answers files and `clarifications.md` texts written by the test; `lib/answers.mjs` called directly | — |
| bench/answers | The answers file | Malformed entry | unit | no | answers files and `clarifications.md` texts written by the test; `lib/answers.mjs` called directly | — |
| bench/answers | Answering a question in the file | Option chosen by its words | unit | yes | answers files and `clarifications.md` texts written by the test; `lib/answers.mjs` called directly | — |
| bench/answers | Answering a question in the file | Free text | unit | no | answers files and `clarifications.md` texts written by the test; `lib/answers.mjs` called directly | — |
| bench/answers | Answering a question in the file | Multi-select question | unit | no | answers files and `clarifications.md` texts written by the test; `lib/answers.mjs` called directly | — |
| bench/answers | A question with no entry | Recommendation used | unit | no | answers files and `clarifications.md` texts written by the test; `lib/answers.mjs` called directly | — |
| bench/answers | A question with no entry | First option used | unit | no | answers files and `clarifications.md` texts written by the test; `lib/answers.mjs` called directly | — |
| bench/answers | The chat reply | Chat entry used | unit | no | answers files and `clarifications.md` texts written by the test; `lib/answers.mjs` called directly | — |
| bench/answers | The chat reply | Default chat reply | unit | no | answers files and `clarifications.md` texts written by the test; `lib/answers.mjs` called directly | — |
| bench/grading | Acceptance tests | Hidden while the agent works | unit | yes | a project copy with acceptance files written by the test (passing, failing, throwing on import); `lib/grade.mjs` called directly; Playwright reports from a recorded JSON report | — |
| bench/grading | Acceptance tests | Tests run after the feature | unit | yes | a project copy with acceptance files written by the test (passing, failing, throwing on import); `lib/grade.mjs` called directly; Playwright reports from a recorded JSON report | — |
| bench/grading | Acceptance tests | Acceptance file that does not load | unit | no | a project copy with acceptance files written by the test (passing, failing, throwing on import); `lib/grade.mjs` called directly; Playwright reports from a recorded JSON report | — |
| bench/grading | The state of the change | Stopped feature | unit | no | a project copy with acceptance files written by the test (passing, failing, throwing on import); `lib/grade.mjs` called directly; Playwright reports from a recorded JSON report | — |
| bench/grading | Verdict | Pass with every task and test | unit | no | a project copy with acceptance files written by the test (passing, failing, throwing on import); `lib/grade.mjs` called directly; Playwright reports from a recorded JSON report | — |
| bench/grading | Verdict | Fail on one test | unit | yes | a project copy with acceptance files written by the test (passing, failing, throwing on import); `lib/grade.mjs` called directly; Playwright reports from a recorded JSON report | — |
| bench/grading | Verdict | Fail on an open task | unit | no | a project copy with acceptance files written by the test (passing, failing, throwing on import); `lib/grade.mjs` called directly; Playwright reports from a recorded JSON report | — |

## Exclusions

| Capability | Scenario | Reason |
|---|---|---|
| — | — | None. |

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| bench/run | The command | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/run | A feature | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/run | A fresh project per feature | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/run | Setup failure | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/run | The kit of a git ref | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/run | The agent command | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/run | Agent failure | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/run | The next message in planning | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/run | The next message after planning | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/run | The start message | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/run | Limits | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/run | Results | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/run | Summary | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/run | Comparing two runs | [desc], [Q2], [Q4], [Q6], [Q7], [Q9], [Q11], [Q14], [Q15], [Q16], [Q17], [Q18], [Q19] |
| bench/answers | The answers file | [Q5], [Q12], [Q13] |
| bench/answers | Answering a question in the file | [Q5], [Q12], [Q13] |
| bench/answers | A question with no entry | [Q5], [Q12], [Q13] |
| bench/answers | The chat reply | [Q5], [Q12], [Q13] |
| bench/grading | Acceptance tests | [Q8] |
| bench/grading | The state of the change | [Q8] |
| bench/grading | Verdict | [Q8] |

## Environment

- Node.js and the repository's test helpers. The agent is the stub `tests/helpers/bench-stub-claude.mjs`: it reads a JSON script (a list of turns, each with files to write, a session id, a cost, an exit code and a sleep), records its arguments, and prints stream-json lines. No test calls a real model or the network.
- The kit install in the tests is real (the working tree's installer, which needs the pinned OpenSpec CLI, as other installer tests do).
- One real bench run (three features, real model) is a manual smoke check by a maintainer after the merge, not part of this plan's tests.
- Assumed without a question: the critical scenarios above; Playwright acceptance runs are tested through a recorded JSON report instead of a browser, because CI has no Playwright browsers.
- Running application: no
