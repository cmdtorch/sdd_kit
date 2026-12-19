# Design

## Context

The test-case schemas live in `kit/openspec/schemas/clarify-ai-qa/` and `kit/openspec/schemas/clarify-qa/`; their rules
are in two protocols and one subagent; the library `kit/openspec/tooling/lib/test-cases.mjs` parses `test-cases.md` and
is imported by one check, two gates, one hook and the two E2E libraries; about 40 kit files, 26 test files, two
fixtures, the guides and two site pages name them [Q2]. The installer already deletes a kit file that is no longer in
the kit, through its manifest [Q2]. The starter menu has offered only `clarify` since 0.6.0 [D1].

## Goals / Non-Goals

**Goals:**
- After the change no kit file, test, guide or site page names the removed schemas, test cases, `@case` or the
  test-cases reviewer, except the changelog, the decisions log and archived changes, which are history [Q2][Q4].
- Every kit behaviour that is not about test cases stays the same, and its tests keep passing [Q2].

**Non-Goals:**
- No other cleanup of the kit [Q5].
- No release: the version entry is written, the tag and the published release are the owner's [Q5].

## Decisions

### Files deleted

| File | Why |
|---|---|
| `kit/openspec/schemas/clarify-ai-qa/`, `kit/openspec/schemas/clarify-qa/` | the removed schemas [Q2] |
| `kit/openspec/protocols/test-cases.md`, `kit/openspec/protocols/review-test-cases.md` | their protocols [Q2] |
| `kit/claude/agents/test-cases-reviewer.md` | the AI QA reviewer [Q2] |
| `kit/openspec/tooling/checks/check-test-cases.mjs`, `kit/openspec/tooling/lib/test-cases.mjs` | the check and the parser of `test-cases.md` [Q2] |
| `tests/test-cases.test.mjs`, the test-case parts of `tests/qa-hooks.test.mjs`, `fixtures/projects/qa-good`, `fixtures/projects/ai-qa-good` | tests and fixtures of removed parts only [Q2] |

### Files rewritten

- The hook `test-cases-run-limit.mjs` keeps only the spec-reviewer run limit and is renamed `review-run-limit.mjs`;
  `kit/claude-settings.fragment.json` names the new file and drops the permission for `check-test-cases.mjs`. The
  settings merge replaces the kit's own hook entries, and the manifest deletes the old file in a project [Q2].
- `answers-gate.mjs`, `archive-gate.mjs`, `planning-continue.mjs`, `session-start.mjs`, `schema-starter.mjs`,
  `doctor.mjs`, `check-traceability.mjs`, `check-e2e.mjs`, `check-answers.mjs`, `check-grounding.mjs`,
  `check-ui.mjs`, `project.mjs`, `plan.mjs`, `markers.mjs`, `e2e-items.mjs`, `e2e-prune.mjs`: the test-case branches
  and the `@case` reading go; the rest stays [Q2][Q4].
- The protocols `apply.md`, `e2e.md`, `hub.md`, `metarepo.md`, `planning.md`, `questions.md`, `subagents.md`,
  `testing.md`, `ui-inventory.md`, the schemas `clarify` and `lean` and the config fragment: every mention of the
  removed schemas goes, and "the four kit schemas" become `clarify` and `lean` [Q2].

### The update guard

`installer/sdd-kit.mjs update` reads, before any write, the `schema:` line of every
`openspec/changes/<name>/.openspec.yaml` except `archive/`; when one is `clarify-ai-qa` or `clarify-qa` it prints each
such change with the two ways on and exits 1, with or without `--yes`. A file without a readable `schema:` line is
skipped. Install and uninstall are not guarded [Q3]. Alternative rejected: going on with a warning, because the
change would then fail at its next step with an unknown schema [Q3].

### Work order

Each task group leaves the suite green for its own test files: first the E2E libraries and the checks (the code that
reads test cases), then hooks and gates, then the protocols and schemas, then the installer guard, then the
deletions with their tests and fixtures, then the documentation and the site. The deletions come after every reader
of the deleted files is gone [Q2].

### Documentation

`docs/how-it-works.md` loses the parts of the removed files (the kit test fails while a kit file is not mentioned
there, and an entry of a deleted file must go too); `docs/guide/` and the site pages `choosing-a-schema` and `install`
describe `clarify` and `lean` only; `docs/roadmap.md` moves "QA stage and E2E rework" to done; `docs/decisions.md`
gets a dated section with the next free R-number; `CHANGELOG.md` gets `## 0.12.0` marked **Breaking** with an
upgrade note naming the update guard [Q2][Q3][Q5].

### Purpose texts

The Purpose of the main specs `e2e/tests` and `metarepo/test-discovery` names test cases; a delta cannot change a
Purpose, so the main agent edits them directly after the archive [Q2].

## Risks / Trade-offs

- [A project with an open change on a removed schema cannot update until it finishes or switches the change] → the
  guard says exactly which change and how; only 5.5 % of changes used these schemas [Q3][D1].
- [Projects keep `@case` lines in their tests that nothing reads] → harmless comments; Q4 leaves them as they are
  [Q4].
- [A large diff over many protocols can drop a rule that is not about test cases] → every protocol test file that
  exists today keeps passing, and the verify step compares the protocols with the specs [Q2].

## Assumptions & Open Questions

- The run-limit hook keeps working for the spec reviewer under the name `review-run-limit.mjs` [assumption].
- The version is 0.12.0, marked **Breaking** [assumption].
