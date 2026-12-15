# sdd-kit

[![test](https://github.com/cmdtorch/sdd_kit/actions/workflows/test.yml/badge.svg)](https://github.com/cmdtorch/sdd_kit/actions/workflows/test.yml)
[![release](https://img.shields.io/github/v/release/cmdtorch/sdd_kit)](https://github.com/cmdtorch/sdd_kit/releases)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Spec-Driven Development for small teams on **OpenSpec + Claude Code**, for any stack.

Teams that hand vague client requirements straight to an AI agent get code that does what the agent guessed.
That means bugs for manual QA and rework. sdd-kit puts a structured, checked process around OpenSpec:

1. **Questions before code.** The agent asks structured clarifying questions before every planning artifact.
   Every question is written so it can be forwarded as is to whoever knows the answer. The answers are analysed
   for vagueness and contradictions and confirmed with an explicit "Looks correct". A hook blocks the next
   artifact until that happens.
2. **Grounded artifacts.** Every statement in the proposal and design cites the answer or source it comes from.
   Assumptions are labelled.
3. **Tests that prove scenarios.** Every spec scenario is planned at a verification level (`unit`,
   `integration`, `e2e` or `manual`) and tested by a test that carries its marker — a plain comment, in any language.
   A test reviewer asks of every test: "would this fail if the feature broke?". Apply uses TDD.
4. **Hard guarantees.** Claude Code hooks enforce the rules while you work: no artifact before its answers are
   confirmed, no archive before tasks, markers and the test review are done.

New in 0.4 (**beta**, see [the changelog](CHANGELOG.md)):

- **Test cases before code** (`clarify-ai-qa`, `clarify-qa`): Gherkin test cases after the specs, reviewed by an AI
  QA reviewer and, on `clarify-qa`, by a human QA.
- **UI screenshots as sources:** mockups in `sources/ui/` become requirements; the agent asks about every gap
  between the screens and the text.
- **E2E stage:** Playwright tests for web applications, run and recorded by the kit.
- **Autonomous apply:** after the planning rounds the agent implements, reviews and tests to the end, stopping
  only for decisions that belong to you.
- **Meta-repositories:** one root with the kit and the application clones in sub-folders, each with its own git.

The kit knows nothing about your stack: it never runs your tests and has no presets. The agent uses the
project's own commands.

```mermaid
flowchart LR
  Q[clarifications.md<br/>questions → answers → Looks correct] --> P[proposal] --> S[specs] --> C[test cases<br/>QA schemas only] --> D[design] --> V[verification-plan] --> T[tasks]
  T --> A[apply: TDD]
  A --> R[test review] --> F[the change's own tests] --> E[E2E stage<br/>web apps]
  E --> X[archive]
  S -. spec review .-> S
```

## Requirements

| | |
|---|---|
| Node.js | ≥ 22.12 |
| OpenSpec CLI | **2.2.0** exactly (`npm i -g @fission-ai/openspec@2.2.0`) |
| Claude Code | any current version |
| git | the kit finds test markers through git |
| OS | Linux, macOS, WSL (native Windows is not supported) |

No other dependencies: the kit is plain Node.js.

## Quick start

**Team lead, once per repository:**

```bash
npm i -g @fission-ai/openspec@2.2.0
npx github:cmdtorch/sdd_kit#v0.11.0 install --dry-run   # show the plan, write nothing
npx github:cmdtorch/sdd_kit#v0.11.0 install             # asks for the questions language, nothing else
git add -A && git commit -m "chore: install sdd-kit 0.6.1"
```

Make sure `CLAUDE.md` or the README of your project says how to run the tests and quality checks. Details:
[docs/guide/install.md](docs/guide/install.md).

**Every developer** (the kit is already committed):

1. Install Node 22.12+, Claude Code and `npm i -g @fission-ai/openspec@2.2.0`.
2. Clone the repository and run `node openspec/tooling/bin/doctor.mjs`.
3. Open Claude Code in the repository and accept the workspace trust dialog.

## Daily work

```
/openspec-new-change <change-name>  start a feature (schema clarify) and its first question round
/openspec-continue-change           next artifact (each one starts with its own question round)
/sdd:clarify                        continue or add questions for the current stage
/openspec-apply-change              implement with TDD; finish with the test review and the change's own tests
openspec archive <change>           when everything is done (the archive gate checks)
```

The walkthrough, including small changes (`lean`), is in [docs/guide/workflow.md](docs/guide/workflow.md).

Schemas: `clarify` (default, features), `lean` (small, clear changes), and the **beta** test-case schemas
`clarify-ai-qa` and `clarify-qa`; when a change names none, the agent asks. UI screenshots, the E2E stage,
autonomous apply and meta-repositories are **beta** too: they may still change after the pilots.

Useful commands in a project:

| Command | What it does |
|---|---|
| `node openspec/tooling/bin/doctor.mjs` | is this machine/repository ready? what to fix |
| `node openspec/tooling/checks/check-traceability.mjs --change <c> --markers` | every planned scenario has a marked test |
| `node openspec/tooling/bin/review-input.mjs --change <c>` | scenarios, THEN clauses and marked tests (what the test reviewer reads) |
| `node openspec/tooling/bin/openspec.mjs update` | `openspec update` with the kit's workflow profile (never run it plainly) |

## What it adds to your repository

| Path | What |
|---|---|
| `openspec/protocols/` | the rules the agent follows: questions, grounding, testing, reviews, test cases, UI screenshots, E2E, apply, meta-repositories |
| `openspec/schemas/` | the kit workflows `clarify`, `clarify-ai-qa`, `clarify-qa`, `lean`, forked from OpenSpec's `spec-driven` |
| `openspec/tooling/` | checks, hooks and tools (Node.js scripts, no dependencies) |
| `openspec/config.yaml` | a marked kit block in `context`; `clarify` becomes the default schema |
| `.claude/settings.json` | the kit hooks and read-only permissions, merged with yours |
| `.claude/agents/`, `.claude/commands/sdd/` | the spec, test and test-case reviewers, `/sdd:clarify` |
| `.agents/skills/openspec*/`, `.claude/skills/openspec*` | the OpenSpec skills of the kit profile (`/openspec-new-change`, …): one copy, and links to it for Claude Code |

The installer keeps a hash manifest: updates never overwrite files you edited, and `uninstall` restores
`config.yaml`, `settings.json` and `.gitignore`.

## Limitations

- **Claude Code only.** Other agents (Cursor, Codex, …) are not supported.
- **OpenSpec is pinned.** Each kit version supports exactly one OpenSpec version; doctor and session start
  warn on a mismatch.
- **Browser E2E only for web applications in one repository or a meta-repository** (the clones count as one
  application), with Playwright for JavaScript and Chromium only;
  no backend → frontend contract step yet ([decisions](docs/decisions.md) R7, R26).
- The kit runs only the E2E tests, through its own script; for every other test it relies on the agent
  using the commands your project documents.

## Documentation

- [How it works: what the kit adds to OpenSpec](docs/how-it-works.md)
- [Install, update, uninstall, onboarding](docs/guide/install.md)
- [Daily workflow](docs/guide/workflow.md)
- [Decisions](docs/decisions.md), [verified OpenSpec and Claude Code facts](docs/openspec-facts.md),
  [changelog](CHANGELOG.md), [roadmap](docs/roadmap.md)
- [Contributing](CONTRIBUTING.md), [security](SECURITY.md)

## License

[MIT](LICENSE)
