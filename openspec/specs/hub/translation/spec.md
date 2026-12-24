# hub/translation Specification

## Purpose

Defines how the clarifying questions of a change reach the client in the client's language: the language setting, how the agent's translations are saved, checked and kept in step with the original questions, what the Hub receives, and what the agent is told and must do.

## Requirements

### Requirement: The client language setting
The environment variable `SDD_HUB_CLIENT_LANGUAGE` SHALL name the client's language: `az`, `ru` or `en`, in any letter case, spaces at the ends ignored. A value that is empty after trimming or still holds a literal `${` SHALL count as not set. With the variable not set, an upload body SHALL be the same as without this capability, with no translation field. The variable SHALL NOT switch the Hub module on or off.

#### Scenario: Language not set
- **GIVEN** the Hub is configured, `SDD_HUB_CLIENT_LANGUAGE` is not set, and `add-export` holds a saved Azerbaijani translation of question 3
- **WHEN** `add-export` is uploaded
- **THEN** the upload body has no `clientLanguage`, and no question in it has a `translation` field

#### Scenario: Unexpanded reference counts as not set
- **GIVEN** `SDD_HUB_CLIENT_LANGUAGE` holds the literal text `${SDD_HUB_CLIENT_LANGUAGE:-}`
- **WHEN** `add-export` is uploaded
- **THEN** the upload body has no `clientLanguage`, and the result holds no language warning

#### Scenario: Letter case ignored
- **GIVEN** `SDD_HUB_CLIENT_LANGUAGE=AZ`
- **WHEN** `add-export` is uploaded
- **THEN** the upload body holds `clientLanguage` with the value `az`

#### Scenario: Language set without the Hub
- **GIVEN** `SDD_HUB_CLIENT_LANGUAGE=az` and neither `SDD_HUB_URL` nor `SDD_HUB_TOKEN` is set
- **WHEN** the agent ends a turn after writing `clarifications.md`, and the developer then sends a message
- **THEN** no Hub request is made and the agent gets no Hub notice

### Requirement: An unknown language never stops an upload
With any other value of `SDD_HUB_CLIENT_LANGUAGE` the kit SHALL upload changes as if the variable were not set, and SHALL give the agent one line of warning that names the variable, the value and the allowed values: in the result of the upload tool, and with the developer's next message, once per session. Doctor SHALL show a warning, with the Hub configured or not.

#### Scenario: Upload with an unknown language
- **GIVEN** the Hub is configured and `SDD_HUB_CLIENT_LANGUAGE=de`
- **WHEN** the agent calls the upload tool for `add-export`
- **THEN** the change is uploaded without `clientLanguage` and without a `translation` field
- **AND** the result holds one line that names `SDD_HUB_CLIENT_LANGUAGE`, `de` and the values `az`, `ru` and `en`

#### Scenario: Unknown language noticed once
- **GIVEN** the Hub is configured and `SDD_HUB_CLIENT_LANGUAGE=de`
- **WHEN** the developer sends two messages in one session
- **THEN** the agent gets the one-line warning with the first message and no warning with the second

#### Scenario: Doctor with an unknown language
- **GIVEN** `SDD_HUB_CLIENT_LANGUAGE=de` and the Hub is not configured
- **WHEN** doctor runs
- **THEN** it shows a warning that names `SDD_HUB_CLIENT_LANGUAGE`, `de` and the values `az`, `ru` and `en`

### Requirement: The upload carries the translations
With a known language set, the upload body SHALL hold `clientLanguage` and, for every question, `translation`: its text, `why` and lettered options in that language, or `null` when the question has no current translation. The question's own text, `why` and options SHALL stay the original of `clarifications.md`. This SHALL be the same for every upload: the end-of-turn hook, the upload tool and the command.

#### Scenario: Translated question uploaded
- **GIVEN** `SDD_HUB_CLIENT_LANGUAGE=az` and question 3 of `add-export`, written in Russian with the options A, B and X, has a saved Azerbaijani translation
- **WHEN** the agent calls the upload tool for `add-export`
- **THEN** the body holds `clientLanguage: "az"`, and question 3 holds the Azerbaijani text, `why` and options A, B and X in `translation`
- **AND** the text, `why` and options of question 3 itself are the Russian ones of the file

#### Scenario: Question without a translation
- **GIVEN** `SDD_HUB_CLIENT_LANGUAGE=az`, question 3 has a saved translation and question 4 has none
- **WHEN** `add-export` is uploaded
- **THEN** question 4 is sent with `translation: null`, and question 3 with its translation

#### Scenario: Hook sends translations
- **GIVEN** `SDD_HUB_CLIENT_LANGUAGE=az` and the agent saved the translation of question 3 in this turn
- **WHEN** the agent ends the turn
- **THEN** the upload the hook makes holds `clientLanguage: "az"` and the translation of question 3

#### Scenario: Unreadable translations file
- **GIVEN** `SDD_HUB_CLIENT_LANGUAGE=az` and `translations/az.json` of `add-export` is not valid JSON
- **WHEN** `add-export` is uploaded
- **THEN** the upload succeeds and every question is sent with `translation: null`

### Requirement: Translations are stored with the change
Saved translations SHALL live in `openspec/changes/<change>/translations/<lang>.json`, one file per language, each question with its translation and a hash of the original text, `why` and options it was made from. A translation whose original has changed since SHALL be stale: it SHALL NOT be sent, and its question SHALL count as untranslated. Saving a translation SHALL NOT change `clarifications.md`.

#### Scenario: Translation saved in the change
- **GIVEN** `SDD_HUB_CLIENT_LANGUAGE=az`
- **WHEN** the agent saves the translation of question 3 of `add-export`
- **THEN** `openspec/changes/add-export/translations/az.json` holds the translation of question 3 with the hash of its original
- **AND** `clarifications.md` is unchanged byte for byte

#### Scenario: Original option changed
- **GIVEN** question 3 has a saved translation, and option B of question 3 has since been changed in `clarifications.md`
- **WHEN** `add-export` is uploaded
- **THEN** question 3 is sent with `translation: null`, and the result names Q3 as untranslated

#### Scenario: Answer does not make a translation stale
- **GIVEN** question 3 has a saved translation, and only its `[Answer]:` and `Recommended:` lines have changed since
- **WHEN** `add-export` is uploaded
- **THEN** question 3 is sent with its translation

### Requirement: The translate tool saves checked translations
The kit SHALL offer the tool `hub_translate` and the command `hub.mjs translate --change <name> --file <json>`, which save translations given by question number for the language set, together with the hash of the original, and keep the saved translations of other questions. The result SHALL name the questions saved and those still untranslated by number, and SHALL hold no question text. Neither SHALL make a Hub request.

#### Scenario: Translations saved by number
- **GIVEN** `SDD_HUB_CLIENT_LANGUAGE=az` and `add-export` has questions 1 to 4, of which only question 1 has a translation
- **WHEN** the agent calls the translate tool with valid translations of questions 2 and 3
- **THEN** the translations of questions 1, 2 and 3 are in `translations/az.json`
- **AND** the result names Q2 and Q3 as saved and Q4 as untranslated, holds no original or translated text, and no request is sent

#### Scenario: Translate from a terminal
- **GIVEN** a JSON file with a valid translation of question 3
- **WHEN** the developer runs `hub.mjs translate --change add-export --file <that file>`
- **THEN** the translation is saved as the translate tool saves it, and the same result is printed

#### Scenario: Several-answers mark left out
- **GIVEN** question 5 reads `Which formats? (select all that apply)`
- **WHEN** a translation of question 5 whose text ends with `(select all that apply)` is saved and `add-export` is uploaded
- **THEN** `translation.text` of question 5 is sent without that mark, and the question's own text still has it

### Requirement: A wrong translation saves nothing
The translate tool SHALL check every translation of a call before it saves: a known language is set, each question exists and is given once, the option letters are exactly those of the original, no text is empty, and `why` is given when the original has one. On any error it SHALL write nothing and SHALL answer with an error that names the question numbers and what is wrong with each, without question text.

#### Scenario: Wrong option letters
- **GIVEN** question 3 has the options A, B and X
- **WHEN** the agent saves a valid translation of question 2 and a translation of question 3 with the options A, B and C
- **THEN** the result is an error that names Q3 and its option letters, and neither translation is saved

#### Scenario: Empty text
- **WHEN** the agent saves a translation of question 3 whose option B has only spaces as its text
- **THEN** the result is an error that names Q3 and option B, and nothing is saved

#### Scenario: Missing why
- **GIVEN** question 3 has a `Why this is asked:` line
- **WHEN** the agent saves a translation of question 3 without `why`
- **THEN** the result is an error that names Q3 and `why`, and nothing is saved

#### Scenario: Question not in the file
- **GIVEN** `add-export` has questions 1 to 4
- **WHEN** the agent saves a translation of question 9
- **THEN** the result is an error that names Q9 as not found, and nothing is saved

#### Scenario: Translate without a language
- **GIVEN** the Hub is configured and `SDD_HUB_CLIENT_LANGUAGE` is not set
- **WHEN** the agent calls the translate tool for `add-export`
- **THEN** the result is an error that names `SDD_HUB_CLIENT_LANGUAGE` and the values `az`, `ru` and `en`, and nothing is saved

#### Scenario: Broken translations file kept
- **GIVEN** `translations/az.json` of `add-export` is not valid JSON
- **WHEN** the agent saves a valid translation of question 3
- **THEN** the result is an error that names `translations/az.json`, and the file is unchanged

### Requirement: The agent is told which questions have no translation
With a known language set, the result of an upload by the tool or command SHALL name the change's untranslated questions by number. Before a developer message a hook SHALL name the untranslated questions of every active change that qualifies for the Hub, each question once per session unless its original has changed since. With none left, neither SHALL mention translations. The hook SHALL NOT block the turn or write into a change.

#### Scenario: Untranslated questions in the upload result
- **GIVEN** `SDD_HUB_CLIENT_LANGUAGE=az` and questions 4 and 5 of `add-export` have no translation
- **WHEN** the agent calls the upload tool for `add-export`
- **THEN** the change is uploaded, and the result names Q4 and Q5 as without an `az` translation

#### Scenario: Notice with the next message
- **GIVEN** `SDD_HUB_CLIENT_LANGUAGE=az` and the agent ended a turn with questions 4 and 5 of `add-export` untranslated
- **WHEN** the developer sends a message
- **THEN** the agent gets a notice that names `add-export` with Q4 and Q5 and the translate tool, and no file of the change is changed

#### Scenario: Notice not repeated in the session
- **GIVEN** the agent was told in this session that questions 4 and 5 have no translation, and they still have none
- **WHEN** the developer sends another message
- **THEN** the agent gets no notice about questions 4 and 5

#### Scenario: Original changed after the notice
- **GIVEN** the agent was told in this session that question 4 has no translation, and the text of question 4 has changed since
- **WHEN** the developer sends a message
- **THEN** the agent gets a notice that names Q4

#### Scenario: Every question translated
- **GIVEN** `SDD_HUB_CLIENT_LANGUAGE=az` and every question of every active change has a current translation
- **WHEN** the developer sends a message
- **THEN** the agent gets no notice about translations

### Requirement: Client answers to translated questions are compared with the original
The contract SHALL require the Hub to show the client the `translation` of a question when the latest upload holds one, else the original, to allow a question on a link in both cases, and to return in `asked` always the original text and options, even when the client saw the translation. The new fields are optional, so the API version SHALL stay 1.

#### Scenario: Answer to a translated question
- **GIVEN** question 3 was uploaded with an Azerbaijani translation, and the client chose B in the Hub
- **WHEN** the answers are pulled and `asked` holds the original Russian text and options
- **THEN** the line of question 3 reads `[Answer]: B (client)`, and the result holds no conflict

#### Scenario: Contract describes the translation fields
- **WHEN** `docs/hub-api.md` is read
- **THEN** it names `clientLanguage` and `translation` as optional upload fields, says that `asked` always holds the original, and gives the API version as 1

### Requirement: The agent translates in the same turn
The kit's Hub rules SHALL tell the agent, when a client language is set, to translate the text, the `why` and every option (`X. Other` included) of each question before it ends the turn in which the question was written or changed, in every round and for follow-ups; to keep meaning, letters, names, numbers and terms; to pass a question already in that language as it is; and never to translate an answer, the team's or the client's.

#### Scenario: Rules for translating
- **WHEN** the agent reads the Hub protocol
- **THEN** it says to translate with `hub_translate` in the turn that wrote or changed a question, in all rounds and for follow-ups, with every option including `X. Other`
- **AND** it says that answers and the client's free text are never translated, and that `clarifications.md` stays in its own language
