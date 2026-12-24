# Verification Plan

## Scenario coverage

| Capability | Requirement | Scenario | Level | Critical | Test data / setup | Manual reason |
|---|---|---|---|---|---|---|
| hub/upload | The upload hook | Nothing changed | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); the hooks run as processes | — |
| hub/upload | The upload hook | Client language changed | integration | yes | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); the hooks run as processes | — |
| hub/upload | The upload hook | Client language removed | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); the hooks run as processes | — |
| hub/tools | The MCP entry passes the client language | Entry of a new install | integration | no | temporary project, installer run on it | — |
| hub/tools | The MCP entry passes the client language | Update refreshes an older entry | integration | yes | temporary project with `postgres` and the two-variable `sdd-hub` entry, installer update | — |
| hub/tools | The Hub tools | Translate tool listed | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); `hub-mcp.mjs` and `hub.mjs` run as processes | — |
| hub/translation | The client language setting | Language not set | integration | yes | saved `translations/az.json`, variable not set; the body is compared field by field | — |
| hub/translation | The client language setting | Unexpanded reference counts as not set | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | The client language setting | Letter case ignored | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | The client language setting | Language set without the Hub | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | An unknown language never stops an upload | Upload with an unknown language | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | An unknown language never stops an upload | Unknown language noticed once | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | An unknown language never stops an upload | Doctor with an unknown language | integration | no | installed temporary project, `SDD_HUB_CLIENT_LANGUAGE=de`, no Hub variables | — |
| hub/translation | The upload carries the translations | Translated question uploaded | integration | yes | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | The upload carries the translations | Question without a translation | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | The upload carries the translations | Hook sends translations | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | The upload carries the translations | Unreadable translations file | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | Translations are stored with the change | Translation saved in the change | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | Translations are stored with the change | Original option changed | integration | yes | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | Translations are stored with the change | Answer does not make a translation stale | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | The translate tool saves checked translations | Translations saved by number | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | The translate tool saves checked translations | Translate from a terminal | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | The translate tool saves checked translations | Several-answers mark left out | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | A wrong translation saves nothing | Wrong option letters | integration | yes | questions 2 and 3 in one call; the translations file is read back | — |
| hub/translation | A wrong translation saves nothing | Empty text | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | A wrong translation saves nothing | Missing why | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | A wrong translation saves nothing | Question not in the file | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | A wrong translation saves nothing | Translate without a language | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | A wrong translation saves nothing | Broken translations file kept | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | The agent is told which questions have no translation | Untranslated questions in the upload result | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | The agent is told which questions have no translation | Notice with the next message | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | The agent is told which questions have no translation | Notice not repeated in the session | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | The agent is told which questions have no translation | Original changed after the notice | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | The agent is told which questions have no translation | Every question translated | integration | no | temporary project, fake Hub (`tests/helpers/fake-hub.mjs`); tools, commands and hooks run as processes | — |
| hub/translation | Client answers to translated questions are compared with the original | Answer to a translated question | integration | yes | fake Hub returns choice B with `asked` holding the original | — |
| hub/translation | Client answers to translated questions are compared with the original | Contract describes the translation fields | unit | no | text of `docs/hub-api.md` | — |
| hub/translation | The agent translates in the same turn | Rules for translating | unit | no | text of `kit/openspec/protocols/hub.md` | — |

## Exclusions

| Capability | Scenario | Reason |
|---|---|---|
| hub/upload | Developer answered in the file | behaviour unchanged, covered by the existing test in `tests/hub-hooks.test.mjs` |
| hub/upload | Upload failed earlier | behaviour unchanged, covered by the existing test in `tests/hub-hooks.test.mjs` |
| hub/upload | First upload longer than the hook allows | behaviour unchanged, covered by the existing test in `tests/hub-hooks.test.mjs` |
| hub/upload | File refused as too large | behaviour unchanged, covered by the existing test in `tests/hub-hooks.test.mjs` |
| hub/upload | Hook writes no change file | behaviour unchanged, covered by the existing test in `tests/hub-hooks.test.mjs` |
| hub/tools | Address of a change | behaviour unchanged, covered by the existing test in `tests/hub-upload.test.mjs` |
| hub/tools | Status of a change | behaviour unchanged, covered by the existing test in `tests/hub-upload.test.mjs` |
| hub/tools | Address of a change never uploaded | behaviour unchanged, covered by the existing test in `tests/hub-upload.test.mjs` |
| hub/tools | Status without links | behaviour unchanged, covered by the existing test in `tests/hub-upload.test.mjs` |
| hub/tools | Status with a closed link | behaviour unchanged, covered by the existing test in `tests/hub-upload.test.mjs` |
| hub/tools | Change without clarifications | behaviour unchanged, covered by the existing test in `tests/hub-upload.test.mjs` |
| hub/tools | Unknown change | behaviour unchanged, covered by the existing test in `tests/hub-upload.test.mjs` |
| hub/tools | No file content in results | behaviour unchanged, covered by the existing test in `tests/hub-pull.test.mjs` |

## Requirement trace

| Capability | Requirement | Sources |
|---|---|---|
| hub/upload | The upload hook | [desc] |
| hub/tools | The MCP entry passes the client language | [desc] |
| hub/tools | The Hub tools | [desc] |
| hub/translation | The client language setting | [desc] |
| hub/translation | An unknown language never stops an upload | [desc] |
| hub/translation | The upload carries the translations | [desc] |
| hub/translation | Translations are stored with the change | [desc] |
| hub/translation | The translate tool saves checked translations | [desc] |
| hub/translation | A wrong translation saves nothing | [desc] |
| hub/translation | The agent is told which questions have no translation | [desc] |
| hub/translation | Client answers to translated questions are compared with the original | [desc] |
| hub/translation | The agent translates in the same turn | [desc] |

## Environment

- Node 22; a fake Hub on a free local port, no network and no real Hub. The pinned OpenSpec CLI 2.4.1 must be first on
  `PATH` for the tests that run it.
- Every test that starts a process sets or removes `SDD_HUB_URL`, `SDD_HUB_TOKEN` and `SDD_HUB_CLIENT_LANGUAGE`
  itself, so the variables of the developer's shell never reach it.
- `[desc]` is the owner's request of 2026-12-24, summarized in the proposal; the details it left open are under the
  proposal's `## Clarifications`.
- Assumed without a question: the critical scenarios are those that guard the unchanged upload body, the translation
  sent, stale translations, all-or-nothing saving, the upload after a language change, the pull without a false
  conflict and the update of existing projects.
- Running application: no
