---
title: Tests that prove
description: How the kit ties tests to scenarios and what the test reviewer checks.
---

A test suite can be green and still prove nothing. The kit ties every test to the scenario it proves and has
a reviewer check that tie.

## One scenario, one level

The verification plan gives every scenario a level: `unit`, `integration`, `e2e` or `manual`. A `manual` row
needs a reason; it is never a way to skip a test.

## The marker

A test that proves a scenario carries a comment on its own line, in any language:

```python
# @scenario inventory/sales-export :: Successful export
```

```ts
// @scenario inventory/sales-export :: Successful export
```

The archive is blocked until every automated scenario has a marked test.

## Test first

During apply the tests of a task group come before its code. A test that has never failed has not shown it can.

## E2E: the frontend with the real backend

Browser tests (Playwright) check only what the tests below the interface cannot: that the frontend and the real
backend work together. On changes stamped 0.9.0 or later a case or scenario gets E2E only for the main path of the
feature, access rights on a screen, or data updated across screens. Field validation, boundary values,
calculation variants, sorting and filters are tested below the interface. A capability usually needs one to three
E2E tests; with more, the agent shows you the list with a reason for each.

Until a change is archived its E2E tests are never deleted or weakened. Right after the archive the agent prunes
them:

- it keeps the main-path tests and tags them `@regression`;
- it lists every other test with the test below the interface that covers the same case, or "not covered";
- it deletes nothing before you agree, and a "not covered" test only when you name it;
- it records the result in the archived change's `e2e.md`.

For tests that piled up before, run `/sdd:e2e-prune`.

## The reviewer's question

Before apply finishes, a test reviewer reads every scenario next to its tests and asks: **would this test fail
if the feature broke?** It checks that

- every THEN is really asserted,
- assertions are specific: `total == 80`, not `total < 100`,
- an error scenario asserts the error.

The agent fixes the findings. It never weakens a test to get green; after two failed attempts it stops and asks
you.
