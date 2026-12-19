# Clarifications — remove-qa-schemas

Depth: medium
Answer mode: discussion

Every answer below is a maintainer decision: on 2026-12-19 the owner delegated the questions of this work to the
second maintainer ("делай"). The owner reviews them in this file.


## Sources

- [desc] Developer description: "Очистим из репы все что не нужно по типу qa схемы и т.д. Оставим только то что используется ит нужно"
- [D1] Owner's decisions on the QA stage — `sources/D1.md`

## Main round

### Q1. Are there UI mockups for this change? (UI mockups)
Why this is asked: screenshots switch on the UI inventory and the UI decisions of the plan.
- A. Yes
- B. No
- C. Not applicable
- X. Other (please specify)

[Answer]: B

### Q2. What does the kit stop offering? (select all that apply)
Why this is asked: this decides which requirements of the kit are removed and which stay.
- A. The two test-case schemas (Gherkin test cases reviewed by the AI QA reviewer, and also by a human QA)
- B. The test-cases protocol, the review protocol of test cases and the AI QA reviewer subagent
- C. The check of the test-cases file and the gates and hooks that exist only for it
- D. Test cases as a source of the E2E stage, of the E2E pruning and of the `@case` test references
- E. None
- X. Other (please specify)

Recommended: A, B, C, D — the owner's decision [D1] removes everything QA, and the E2E stage already works from the listed scenarios.

[Answer]: A, B, C, D

### Q3. A project updates the kit while one of its open changes uses a removed test-case schema. What happens?
Why this is asked: after the update such a change has no schema, so its next step would fail without a word.
- A. The update stops before it writes anything, names each such change and says how to go on: archive it first, or switch it to `clarify` and delete its test-cases file
- B. The update goes on; such changes break
- C. The kit keeps the schemas one more release
- D. Not yet defined
- X. Other (please specify)

[Answer]: A

### Q4. What happens to archived changes that hold a test-cases file, and to tests that carry `@case` references?
Why this is asked: this decides whether the kit still reads, checks or warns about them.
- A. They stay as they are; the kit no longer reads, checks or warns about them
- B. The update rewrites the `@case` references into `@scenario` references
- C. Not yet defined
- X. Other (please specify)

[Answer]: A

### Q5. What is in and out of scope of this change?
Why this is asked: this decides whether the change also cleans other parts of the kit and publishes a release.
- A. Only the removal of the test-case schemas and everything that exists for them, with the update guard, the documentation and the site; other cleanup of the kit is decided later from the profiler's data; the release itself (tag and published release) is done by the owner after the merge
- B. Also other cleanup of the kit
- C. Not yet defined
- X. Other (please specify)

Recommended: A — the agreed plan cleans the rest of the kit only from the profiler's data [D1].

[Answer]: A

## Technical round

No questions.
