# Proposal

## Why

The kit carries two test-case schemas, their protocols, a reviewer subagent, a check, hooks and the code that reads
test cases in the E2E stage, but only 16 of 289 changes of the main client project used them, and the starter menu has
offered only `clarify` since kit 0.6.0 [D1]. The owner decided to remove everything QA and to keep only what is used
[D1][desc]. Every agent reads these texts and every maintainer keeps them in step, so they cost tokens and work for
little use [desc].

## What Changes

- **BREAKING** The schemas `clarify-ai-qa` and `clarify-qa` are removed [Q2].
- The test-cases protocol, the review protocol of test cases and the `test-cases-reviewer` subagent are removed [Q2].
- The check of the test-cases file and the gates and hook rules that exist only for test cases are removed; the run
  limit of the spec reviewer stays [Q2].
- Test cases are no longer a source of the E2E stage, of the E2E pruning or of test references: the E2E stage works
  from the scenarios listed in `e2e.md`, and `@case` references are no longer read [Q2].
- Every protocol, schema, hook message, guide and site page that names the removed schemas is rewritten for `clarify`
  and `lean` only [Q2][Q5].
- **BREAKING** `update` stops before it writes anything when an open change of the project uses a removed schema, names
  each such change and says how to go on: archive it first, or switch it to `clarify` and delete its test-cases file
  [Q3].
- Archived changes with a test-cases file and tests with `@case` references stay as they are; the kit no longer reads,
  checks or warns about them [Q4].
- Out of scope: other cleanup of the kit (decided later from the profiler's data) and publishing the release; the
  owner tags and publishes it after the merge [Q5].

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `test-cases/document`: retired, every requirement removed [Q2].
- `test-cases/review`: retired, every requirement removed [Q2].
- `test-cases/coverage`: retired, every requirement removed [Q2].
- `workflow/test-case-schemas`: retired, every requirement removed [Q2].
- `e2e/stage`, `e2e/tests`, `e2e/pruning`, `metarepo/e2e`: test cases are no longer an E2E source [Q2].
- `kit/openspec-cli`: the update guard for open changes on a removed schema [Q3].
- `workflow/schema-starter`, `workflow/planning-flow`, `workflow/autonomous-apply`, `workflow/subagent-apply`,
  `workflow/subagent-delegation`, `workflow/task-groups`, `workflow/manual-checks`, `workflow/environment-check`,
  `workflow/test-commands`, `questions/rounds`, `questions/depth`, `questions/recommendations`, `ui-sources/coverage`,
  `ui-sources/screenshots`, `metarepo/test-discovery`, `hub/upload`, `hub/answers`: requirements that name the removed
  schemas, test cases or the QA reviewer are rewritten without them [Q2].

## Impact

- `kit/`: two schema folders, two protocols, one subagent, one check, hook and library code; most other protocols get
  shorter [Q2].
- `installer/`: the update guard [Q3].
- Tests and the fixtures `qa-good` and `ai-qa-good` of the removed parts go; tests of the rest are kept and updated
  [Q2].
- `docs/how-it-works.md`, the guides, `docs/decisions.md`, `docs/roadmap.md`, `CHANGELOG.md` (a breaking entry for the
  next minor version) and the site [Q2][Q5].

## Assumptions & Open Questions

- The run-limit hook keeps working for the spec reviewer; its file is renamed to describe what is left
  (`review-run-limit.mjs`), and the installer replaces the old file through its manifest [assumption].
- The version is 0.12.0, marked **Breaking** [assumption].
