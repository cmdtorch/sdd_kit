# Tasks

Own test files of this repository run with the one-file command of `openspec/test-commands.md`:
`node --import ./tests/helpers/isolate-tmp.mjs --test tests/<name>.test.mjs`. Put the pinned OpenSpec CLI 2.4.1
first on `PATH`. Edit only `kit/`, `installer/`, `tests/`, `docs/` and `CHANGELOG.md`, never the installed copy in
`openspec/` and `.claude/`. Every new behaviour of a kit file goes into `docs/how-it-works.md` in the same group.
Scenarios without a capability named are of `hub/translation`.

## 1. Contract and language setting

Depends on: none
Area: docs/hub-api.md, kit/openspec/tooling/lib/hub-client.mjs, kit/openspec/tooling/bin/doctor.mjs, tests/hub-client.test.mjs, tests/doctor.test.mjs, docs/how-it-works.md
Shared: ports

- [x] 1.1 Update `docs/hub-api.md` before any code: the variable `SDD_HUB_CLIENT_LANGUAGE` (it does not switch the module); the optional upload fields `clientLanguage` and per question `translation` (`{text, why, options: [{letter, text}]}` or `null`, `why` is `null` when the original has none, no `(select all that apply)` mark, letters as in the original) with an example; the question's own fields stay the original; each upload replaces the stored translations; the Hub shows the translation when present, else the original, and a link is allowed in both cases; `asked` always holds the original, even when the client saw the translation (replaces "as the client saw them"); API version stays 1. Verify with the test of 1.2
- [x] 1.2 Write tests for "Contract describes the translation fields" in `tests/hub-client.test.mjs` and "Doctor with an unknown language" in `tests/doctor.test.mjs`, plus a helper test of the language parsing (`az`, `AZ`, ` ru `, empty, `${...}`, `de`); verify the doctor and parsing tests fail
- [x] 1.3 In `lib/hub-client.mjs` add the exported language reader (known language in lower case, or not set, or the unknown value) and its one-line warning text, and carry the result in `hubConfig` without changing when it returns null; verify the parsing test passes
- [x] 1.4 In `bin/doctor.mjs` add the warning for an unknown language, with the Hub configured or not, and describe the setting and the warning in `docs/how-it-works.md`; verify `tests/doctor.test.mjs` and `tests/hub-client.test.mjs` pass

## 2. Stored translations in the upload

Depends on: 1
Area: kit/openspec/tooling/lib/hub-translate.mjs, kit/openspec/tooling/lib/hub-sync.mjs, tests/hub-translate.test.mjs, tests/hub-hooks.test.mjs, tests/hub-pull.test.mjs, docs/how-it-works.md
Shared: ports

- [x] 2.1 Write failing tests in a new `tests/hub-translate.test.mjs` (translation files written by the test) for "Language not set", "Unexpanded reference counts as not set", "Letter case ignored", "Upload with an unknown language", "Translated question uploaded", "Question without a translation", "Unreadable translations file", "Original option changed", "Answer does not make a translation stale" and "Untranslated questions in the upload result"; verify they fail for the right reason
- [x] 2.2 Write tests in `tests/hub-hooks.test.mjs` for "Client language changed", "Client language removed" and "Nothing changed" with a language set (hub/upload), "Hook sends translations" and "Language set without the Hub", and in `tests/hub-pull.test.mjs` for "Answer to a translated question"; verify those about the new upload fail
- [x] 2.3 Add `lib/hub-translate.mjs`: the path `translations/<lang>.json`, the hash of the original (text, `why`, options), reading the file (unreadable counts as empty for an upload), and the current translation or `null` of each parsed question; mention the file in `docs/how-it-works.md`
- [x] 2.4 In `lib/hub-sync.mjs` add `clientLanguage` and `translation` to the upload body only with a known language; keep the language of the last complete upload in the local record next to the manifest hash and compare both when choosing the changed changes (a record without a language counts as not set, so an update of the kit uploads nothing again); add the untranslated numbers and the unknown-language warning to the upload result and its text; update `docs/how-it-works.md`; verify the tests of 2.1 and 2.2 and `tests/hub-upload.test.mjs` pass

## 3. The translate tool and command

Depends on: 2
Area: kit/openspec/tooling/lib/hub-translate.mjs, kit/openspec/tooling/bin/hub.mjs, kit/openspec/tooling/bin/hub-mcp.mjs, kit/openspec/protocols/hub.md, tests/hub-translate.test.mjs, tests/hub-mcp.test.mjs, tests/hub-protocol.test.mjs, docs/how-it-works.md
Shared: ports

- [x] 3.1 Write failing tests in `tests/hub-translate.test.mjs` for "Translation saved in the change", "Translations saved by number", "Translate from a terminal", "Several-answers mark left out", "Wrong option letters", "Empty text", "Missing why", "Question not in the file", "Translate without a language" and "Broken translations file kept", and in `tests/hub-mcp.test.mjs` for "Translate tool listed" (hub/tools); every error test also compares the translations file before and after; verify they fail
- [x] 3.2 In `lib/hub-translate.mjs` add the check and save of a list of `{question, text, why, options}`: all checks before one atomic write, all errors in one answer with question numbers and letters only, other saved translations kept, `(select all that apply)` removed from the text, a `why` the original lacks saved as `null`; an empty list or a question given twice is an error
- [x] 3.3 In `bin/hub.mjs` add `translate --change <name> --file <json>` (the file holds the same list) and in `bin/hub-mcp.mjs` the tool `hub_translate` (`change`, `translations`) on the same code path; an unreadable `--file` is an error that names the file; no Hub request; verify the tests of 3.1 pass
- [x] 3.4 Add `hub_translate` to the tool table of `kit/openspec/protocols/hub.md` §2 and describe the tool and the command in `docs/how-it-works.md`; verify `tests/hub-protocol.test.mjs` and `tests/hub-mcp.test.mjs` pass

## 4. The notice for the agent

Depends on: 3
Area: kit/openspec/tooling/hooks/hub-answers.mjs, kit/openspec/tooling/hooks/hub-upload.mjs, tests/hub-hooks.test.mjs, docs/how-it-works.md
Shared: ports

- [x] 4.1 Write failing tests in `tests/hub-hooks.test.mjs` for "Notice with the next message", "Notice not repeated in the session", "Original changed after the notice", "Every question translated" and "Unknown language noticed once", plus one that the notice still comes when the Hub is unreachable; verify they fail
- [x] 4.2 In `hooks/hub-answers.mjs`, on `UserPromptSubmit` only, name the untranslated questions of every change that qualifies, computed from the local files without a further request, with `hub_translate` as the way to fix it, and the unknown-language warning once per session; remember each named question with the hash of its original in the session data (`withSession` in `hooks/hub-upload.mjs` keeps only known fields: add the new one there); verify the tests of 4.1 pass
- [x] 4.3 Update the header comments of both hooks and the hook table of `docs/how-it-works.md`; verify the whole of `tests/hub-hooks.test.mjs` passes, "No new answers" and "Neither variable set" included

## 5. The entry in .mcp.json

Depends on: 4
Area: installer/lib/mcp-config.mjs, kit/openspec/tooling/bin/hub-mcp.mjs, tests/installer.test.mjs, docs/how-it-works.md
Shared: none

- [x] 5.1 Write failing tests in `tests/installer.test.mjs` for "Entry of a new install" and "Update refreshes an older entry" (hub/tools), and add the variable to the expected `SDD_HUB` entry of the existing tests; verify they fail
- [x] 5.2 Add `SDD_HUB_CLIENT_LANGUAGE: '${SDD_HUB_CLIENT_LANGUAGE:-}'` to `mcpEntry()`, and update the entry shown in the header of `bin/hub-mcp.mjs` and in `docs/how-it-works.md`; verify `tests/installer.test.mjs` passes

## 6. Agent rules and guides

Depends on: 5
Area: kit/openspec/protocols/hub.md, tests/hub-protocol.test.mjs, docs/guide/install.md, docs/guide/workflow.md, docs/decisions.md, docs/how-it-works.md, CHANGELOG.md
Shared: none

- [x] 6.1 Write a failing test in `tests/hub-protocol.test.mjs` for "Rules for translating"; verify it fails
- [x] 6.2 Add the translation rules to `kit/openspec/protocols/hub.md`: when the language is set, translate the text, `why` and every option (`X. Other` included) of each question with `hub_translate` in the turn that wrote or changed it, before the turn ends, in all rounds and for follow-ups; keep meaning, letters, names, numbers and terms, and leave out `(select all that apply)`; pass a question already in the language as it is; never translate answers or the client's free text; never change `clarifications.md` for it; a JSON file for `--file` goes outside the change folder; what to do on the notice. Verify the test of 6.1 passes
- [x] 6.3 Update `docs/guide/install.md` (the variable, its values, the tool, the reference in `.mcp.json`, doctor) and `docs/guide/workflow.md` (what the client sees, the committed `translations/` folder, answers not translated)
- [x] 6.4 Append the decision to `docs/decisions.md` (translation by the session agent without an API key, original kept in `asked`, API version 1, translations in the change with a hash; rejected alternatives) and an entry under `## Unreleased` of `CHANGELOG.md` that names the needed Hub support; verify `tests/release.test.mjs` passes

## 7. Final checks

Depends on: 1, 2, 3, 4, 5, 6
Area: none
Shared: none

- [x] 7.1 Run the `test-reviewer` subagent and fix its blocker and major findings (`openspec/protocols/review-tests.md`)
- [x] 7.2 Run the change's own test files once, each with the one-file command, plus `tests/hub-upload.test.mjs` and `node openspec/tooling/bin/doctor.mjs`; fix what fails
- [x] 7.3 Write `apply-report.md` (`openspec/protocols/apply.md` section 7) and run `node openspec/tooling/checks/check-traceability.mjs --change hub-client-language --markers`

## Workflow follow-up

- Archive the change, then refresh the installed copy with `node installer/sdd-kit.mjs update --yes`.
- The Hub repository implements the new fields of `docs/hub-api.md`.
