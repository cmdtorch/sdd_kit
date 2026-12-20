# Clarifications — test-bench

Depth: medium
Answer mode: discussion

The owner chose the project, the feature set and the answer source in the chat on 2026-12-20 (Q3, Q4, Q5). Every
other answer is a maintainer decision: the owner delegated the questions of this change to the second maintainer.
The owner reviews them in this file afterwards.

## Sources

- [desc] Developer description: "да давай стенд для тестов, а то тестить через реальные сложно." Step 4 of the plan agreed on 2026-12-19: "Подготовить какой то слой чисто что бы тестить sdd kit. Давай что то такое написем что бы потом каждую версию sdd кит мы могли ооочень глобокой и четко тестить. Где зависает, на что тратит лишее время, где токенов уходит много и т.д."
- [desc] Owner's choices of 2026-12-20: a web application with E2E; 3 features; a file of answers per feature, the agent's recommendation when the file has no answer.

## Main round

### Q1. Are there UI mockups for this change? (UI mockups)
Why this is asked: screenshots switch on the UI inventory and the UI decisions of the plan.
- A. Yes
- B. No
- X. Other (please specify)

[Answer]: B

### Q2. Where does the bench live and who runs it?
Why this is asked: this decides whether the bench follows the rules for installed kit files or is a maintainers' tool.
- A. A maintainers' tool in the kit's repository (`bench/`), outside the installed kit, like `profiler/`
- B. A kit command installed into projects
- C. A separate repository
- X. Other (please specify)

Recommended: A — `docs/goals.md` keeps metrics out of the installed kit, and the bench uses `profiler/`.

[Answer]: A

### Q3. Which project do the features run on?
Why this is asked: this decides which parts of the kit a bench run exercises.
- A. A small web monorepo kept in the repository: a Node API, a web page it serves, `node:test` unit tests and Playwright E2E tests
- B. A backend-only Node API without UI
- X. Other (please specify)

Recommended: A — the only way to exercise the E2E stage and UI mode.

[Answer]: A

### Q4. Which features does one bench run do?
Why this is asked: this decides the coverage, the time and the token cost of one run.
- A. Three: a small fix on `lean`, a backend feature on `clarify`, a feature with UI and E2E on `clarify`
- B. One feature on `clarify`
- C. Five features
- X. Other (please specify)

Recommended: A — covers every path of the kit at a cost of one to three hours per run.

[Answer]: A

### Q5. Who answers the kit's questions during a run?
Why this is asked: this decides whether two runs of the same kit version can be compared.
- A. A file of answers per feature; a question with no answer in the file gets the agent's recommendation
- B. A second agent that plays the developer
- X. Other (please specify)

Recommended: A — the same answers on every run make runs comparable.

[Answer]: A

### Q6. Does each feature start from the same project state?
Why this is asked: this decides whether one failed feature spoils the next ones.
- A. Yes: each feature runs on a fresh copy of the base project, independent of the others
- B. No: the features build on each other in one project
- X. Other (please specify)

Recommended: A — a failure stays local and each feature's numbers are comparable on their own.

[Answer]: A

### Q7. Which kit does a run install?
Why this is asked: this decides how two kit versions are compared.
- A. The kit of a git ref (a tag, a branch or a commit) of this repository, the working tree by default
- B. Only the working tree
- X. Other (please specify)

Recommended: A — comparing `v0.13.1` with the working tree is the main use.

[Answer]: A

### Q8. How is the result of a feature judged?
Why this is asked: a fast run that builds the wrong thing must not look better.
- A. Hidden acceptance tests per feature, kept outside the project copy and run after the archive, plus the state of the change (archived, every task done)
- B. Only the state of the change
- X. Other (please specify)

Recommended: A — speed is worth nothing without a correct result.

[Answer]: A

### Q9. What does a run keep?
Why this is asked: this decides what can be compared later and what goes into git.
- A. Per feature: the profiler report (`profile.md`, `profile.json`), the grade and the run log in a results folder; the session logs are copied there; the results folder is not in git
- B. The same, and the results are committed
- X. Other (please specify)

Recommended: A — session logs are large; the profiler's `compare` works on the kept JSON files.

[Answer]: A

### Q10. How are the bench's own tests kept free of real model calls?
Why this is asked: `npm test` runs in CI without credentials and must stay fast.
- A. The runner takes the `claude` command as an option; tests pass a stub script that plays a scripted session
- B. The bench has no automated tests
- C. Not yet defined
- X. Other (please specify)

Recommended: A — CI runs `npm test` without credentials ([desc] "четко тестить" needs a repeatable check).

[Answer]: A

## Technical round

### Q11. How does the runner know what to send after a turn of the agent ends?
Why this is asked: this decides how a run moves through the stages without a human.
- A. It reads the state of the change on disk after each turn: blank answers in the questions file get the answers; planning not finished without blank answers means a chat question and gets the chat reply; all planning artifacts written starts apply in a new session; all tasks done with the apply report starts verify, then archive
- B. It reads the agent's last message and guesses the stage from its text
- C. Not yet defined
- X. Other (please specify)

Recommended: A — the files are the kit's own contract; the wording of messages changes between versions.

[Answer]: A

### Q12. How does the answers file name the answer to a question whose wording and option letters change from run to run?
Why this is asked: this decides the format of the answers file.
- A. Each entry has match words that must all appear in the question title, and the answer as words of the chosen option (or a free text for "Other"); entries for chat questions are matched the same way against the agent's last message
- B. By question number
- C. Not yet defined
- X. Other (please specify)

Recommended: A — question numbers and letters differ between runs and versions; words of the domain do not.

[Answer]: A

### Q13. How does a question with several matching options or none get answered?
Why this is asked: the run must never stop on a question.
- A. The first entry whose match words all appear wins; with no entry, the option marked recommended; with no recommendation, the first option; every choice is logged with its source (file, recommendation, first option)
- B. The run stops with an error
- C. Not yet defined
- X. Other (please specify)

Recommended: A — the grade shows whether a fallback answer led to a wrong result.

[Answer]: A

### Q14. What limits stop a feature that runs away?
Why this is asked: a loop of the agent must not burn the budget.
- A. A cost limit per feature (default 40 USD, from the cost the CLI reports after each turn), a time limit per feature (default 120 minutes) and a limit of turns per stage (default 40); a feature that hits one is graded as stopped, and the run goes on with the next feature
- B. Only a time limit
- C. Not yet defined
- X. Other (please specify)

Recommended: A — the CLI reports the cost of each turn; turns catch a loop early.

[Answer]: A

### Q15. Which permissions does the agent get in the project copy?
Why this is asked: an unattended run cannot answer permission prompts.
- A. All permissions skipped, because the copy is a throwaway folder outside the repository; the runner refuses a target folder inside the repository
- B. The project's own permission settings, with prompts denied
- C. Not yet defined
- X. Other (please specify)

Recommended: A — a prompt with nobody to answer it would hang the run.

[Answer]: A

### Q16. How do the project copies get their packages (Playwright)?
Why this is asked: installing packages for every feature costs time that is not the kit's.
- A. `npm install` in each copy, before the agent starts, outside the measured time; the browser binaries come from the machine's Playwright cache
- B. One shared folder of packages linked into each copy
- C. Not yet defined
- X. Other (please specify)

Recommended: A — simple, and the npm cache makes repeats fast; the time is not in the sessions, so the profiler does not count it.

[Answer]: A

### Q17. Do the features of a run run one after another or at the same time?
Why this is asked: this decides machine load, ports and how long a run takes.
- A. One after another; a run can be limited to chosen features
- B. At the same time
- C. Not yet defined
- X. Other (please specify)

Recommended: A — parallel features share the machine and the E2E ports, which skews the numbers.

[Answer]: A

### Q18. Which model does a run use?
Why this is asked: the model changes time and tokens as much as the kit does.
- A. Opus by default, set by an option, and written into the results so that only runs of the same model are compared
- B. The CLI's default model
- C. Not yet defined
- X. Other (please specify)

Recommended: A — the maintainers' sessions run on Opus.

[Answer]: A

### Q19. What does the bench send when verify reports problems, or when the change is still not archived after the archive command?
Why this is asked: the spec review found that the run would archive after a failed verify, or loop without a rule.
- A. It still sends the archive command after verify; while the change is not archived after an archive turn, it sends a message to fix what blocks the archive and archive the change, within the turn limit
- B. It sends a message to fix the problems and verify again, within the turn limit, before the archive command
- C. It stops the feature with the stop reason `verify`
- D. Not yet defined
- X. Other (please specify)

Recommended: A — the kit's own archive gate blocks an unfinished change, which is what a developer meets too; the turn limit ends a loop.

[Answer]: A
