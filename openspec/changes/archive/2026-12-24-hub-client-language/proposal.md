# Proposal

## Why

The client reads the questions of a change in the Hub in the language of `clarifications.md`, which is the team's
language. A client who reads Azerbaijani cannot answer Russian questions. The agent that writes the questions can
translate them in the same session, so no separate translation API key is needed.

## What Changes

- **A new optional environment variable `SDD_HUB_CLIENT_LANGUAGE`** next to `SDD_HUB_URL` and `SDD_HUB_TOKEN`:
  `az`, `ru` or `en`, in any letter case. Not set, empty or with an unexpanded `${`: everything works as today and
  the upload body does not change. An unknown value: the upload goes without translations, the agent gets one line of
  warning and doctor shows a warning. The variable never switches the Hub module on or off.
- **The contract `docs/hub-api.md` changes first.** The upload body gains the optional `clientLanguage` and, per
  question, `translation` (`{text, why, options}` or `null`). The question's own fields stay the original. The Hub
  shows the translation when there is one, else the original; `asked` in the answers is always the original. Fields
  are only added, so the API version stays 1.
- **Translations are stored in the change**, in `translations/<lang>.json`, each with a hash of the original (text,
  why, options). When the original changes, its translation is stale: it is not sent and the question counts as
  untranslated. `clarifications.md` is never translated or changed.
- **A new tool `hub_translate`** and the command `hub.mjs translate --change <name> --file <json>` check and save
  translations by question number, all or nothing.
- **Both upload paths send the translations** (the Stop hook and `hub_upload`), and a changed language uploads a
  change again even when no file changed.
- **The agent learns which questions have no translation**: in the `hub_upload` result and in a notice with the next
  developer message, once per session.
- **Rules for the agent** in `kit/openspec/protocols/hub.md`: translate in the same turn in which a question is
  written or changed; never translate answers.
- **`.mcp.json`**: the `sdd-hub` entry passes `${SDD_HUB_CLIENT_LANGUAGE:-}`; an ordinary update refreshes the entry
  of projects that already have it.

Out of scope: the Hub website itself (its own repository), translating answers, languages other than the three.

## Capabilities

### New Capabilities

- `hub/translation`: the client language setting, how translations of the questions are saved, checked, kept in step
  with the original and sent to the Hub, and what the agent is told and must do about them.

### Modified Capabilities

- `hub/upload`: the upload hook also uploads a change when the client language differs from its last upload.
- `hub/tools`: the tools gain translate; the `sdd-hub` entry of `.mcp.json` passes the client language.

## Impact

- Contract: `docs/hub-api.md`. The Hub repository must support the new fields to show translations; a Hub that
  ignores them keeps showing the original.
- Kit: `kit/openspec/tooling/lib/hub-client.mjs`, `lib/hub-sync.mjs`, a new `lib/hub-translate.mjs`,
  `bin/hub.mjs`, `bin/hub-mcp.mjs`, `bin/doctor.mjs`, `hooks/hub-answers.mjs`, `hooks/hub-upload.mjs` and
  `kit/openspec/protocols/hub.md`.
- Installer: `installer/lib/mcp-config.mjs`.
- Docs: `docs/how-it-works.md`, `docs/guide/install.md`, `docs/guide/workflow.md`, `docs/decisions.md`,
  `CHANGELOG.md` (Unreleased).
- Only `kit/`, `installer/`, `tests/`, `docs/` and `CHANGELOG.md` change, not the installed copy in `openspec/` and
  `.claude/`. No new dependency.

## Clarifications

- Mockups (the owner, 2026-12-24): "Макетов нет, UI в этом изменении нет."
- The request of the owner (2026-12-24) settles the behaviour above. Details it leaves open, decided here without a
  question:
  - Each upload replaces the translations of the previous one: with the variable removed, the client sees the
    original again.
  - The untranslated questions are all questions of the change, answered ones included, because the developer may
    put any of them on a link.
  - The notice about untranslated questions and the unknown-language warning come with a developer message, not at
    session start. A question is named again in the same session only after its original changed again.
  - `hub_translate` needs the Hub module on, like every other Hub tool, and saves for the language of the variable
    only. It makes no request; the Stop hook uploads the result.
  - `hub_translate` removes the mark `(select all that apply)` from a translated text instead of refusing it.
  - A `why` given for a question that has none in the original is saved as `null`.
  - A translations file that cannot be read counts as no translations for an upload; `hub_translate` refuses to
    overwrite it and names the file.
  - Doctor warns about an unknown value with the module on or off.
