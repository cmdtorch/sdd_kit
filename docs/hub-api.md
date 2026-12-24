# Hub API contract

The HTTP API between sdd-kit and the Hub, the website where a client answers clarifying questions by one link.
The kit side is `openspec/tooling/lib/hub-client.mjs` (installed path; source in `kit/`); the Hub is built in its
own repository against this document. Both sides follow it: a change of the API changes this document first.

API version: **1**.

## The module switch

The kit's Hub module is on only when both environment variables are set to a non-empty value:

| Variable | What |
|---|---|
| `SDD_HUB_URL` | the Hub's base address, e.g. `https://hub.example.com`; the paths below are appended to it |
| `SDD_HUB_TOKEN` | the project's token, sent as a bearer token |

A value that is empty after trimming, or that still holds a literal `${` (an unexpanded reference), counts as not
set. With either variable not set the kit makes no request: hooks do nothing and every tool and command answers
`Hub is not configured: set SDD_HUB_URL and SDD_HUB_TOKEN`. No other setting switches the module.

## The client language

`SDD_HUB_CLIENT_LANGUAGE` is optional and names the language the client reads: `az`, `ru` or `en`, in any letter
case, spaces at the ends ignored. It does not switch the module on or off. A value that is empty after trimming or
still holds a literal `${` counts as not set. With it not set, or with any other value (the kit warns about that
one), the upload holds none of the translation fields described with the upload below.

## Every request

| Header | Value |
|---|---|
| `Authorization` | `Bearer <SDD_HUB_TOKEN>` |
| `X-SDD-Hub-API` | the kit's API version, `1` |
| `Content-Type` | `application/json` for JSON bodies; `application/octet-stream` for file contents |
| `Accept` | `application/json` |

- **Project from the token.** A token belongs to one project; the Hub derives the project from it. The kit never
  sends a project name.
- **Change names are path segments** (`{change}` below), URL-encoded. The kit sends the git branch in the upload
  body for reference only: two worktrees that upload the same change on different branches update the same change,
  and the Hub shows the files of the later upload.
- **Bodies are JSON** (UTF-8), except a file's contents in `PUT /api/v1/blobs/{sha256}`. Answers with no body use
  `204 No Content`.
- **No retry.** The kit sends every request once. A hook waits at most 3 seconds for one request (10 seconds in
  all); a tool or command waits at most 60 seconds.

## Endpoints

| Method and path | Request body | Success answer |
|---|---|---|
| `POST /api/v1/changes/{change}/upload` | the upload (below) | `200` `{url, missing: [sha256]}` |
| `PUT /api/v1/blobs/{sha256}` | the file's raw bytes | `204` |
| `GET /api/v1/changes/{change}` | — | `200` the state of the change (below) |
| `GET /api/v1/answers/pending` | — | `200` the unpulled answers of the project (below) |
| `GET /api/v1/changes/{change}/answers?pending=1` | — | `200` the unpulled answers of the change (below) |
| `POST /api/v1/changes/{change}/answers/pulled` | `{items: [{question, answerId, synced}]}` | `204` |
| `POST /api/v1/changes/{change}/archive` | — | `204` |

### `POST /api/v1/changes/{change}/upload`

Uploads a change: its file list and its parsed questions. The file list **replaces** the previous one of the
change; a file not in the list is no longer part of the change. The Hub creates the change on its first upload.

```json
{
  "branch": "feature/export",
  "schema": "clarify",
  "kitVersion": "0.10.0",
  "files": [
    { "path": "clarifications.md", "sha256": "9f2c…", "size": 4210 },
    { "path": "sources/ui/checkout.png", "sha256": "1ab0…", "size": 183004 }
  ],
  "questions": [
    {
      "number": 3,
      "round": "Main",
      "text": "Which formats does the export offer? (select all that apply)",
      "why": "The export screen lists one button per format.",
      "multiple": true,
      "options": [
        { "letter": "A", "text": "CSV" },
        { "letter": "B", "text": "XLSX" },
        { "letter": "X", "text": "Other" }
      ],
      "recommended": "A, B",
      "answer": "",
      "followUpOf": []
    }
  ]
}
```

- `files`: every regular file under the change folder, recursively (`sources/` with its PDFs and screenshots
  included), with its path relative to the change folder (`/` as separator), its SHA-256 (lower-case hex) and its
  size in bytes. Symbolic links are not sent.
- `questions`: the questions of `clarifications.md` as the kit parses them. `number` is the question's number,
  `round` its round (`Main`, `Technical`, `Apply`, or the round heading of an older change), `text` the question
  line as written in the file, `why` the `Why this is asked:` text or `null`, `multiple` is `true` when the
  question text holds `(select all that apply)`, `options` the lettered options in file order, `recommended` the
  first `Recommended:` text as written or `null`, `answer` the repository answer (empty string when blank),
  `followUpOf` the numbers of the questions this one follows up (`(follow-up to Q1, Q2)`), `[]` when none. Texts
  are the file's, unchanged.
- `clientLanguage` and, per question, `translation`: optional, see "Translations" below.
- Answer: `{url, missing}`. `url` is the Hub address of the change; `missing` lists the SHA-256 of the listed files
  whose contents the Hub does not hold yet. The kit then sends each with `PUT /api/v1/blobs/{sha256}`. A file the
  Hub already holds (from any change of the project) is never sent again, so an interrupted upload resumes.

#### Translations

With a client language set, the upload also holds the questions in that language. Both fields are optional:

- `clientLanguage` (on the upload): `az`, `ru` or `en`, always lower case.
- `translation` (on every question of an upload with `clientLanguage`): `{text, why, options: [{letter, text}]}`, or
  `null` when the question has no current translation. `why` is `null` when the original has none; the options have
  the same letters in the same order as the original. `text` does not hold the mark `(select all that apply)`: the
  Hub reads `multiple`.

An upload without `clientLanguage` has no `translation` field on any question. The other fields of the upload are
the same with and without a client language. This example leaves out `files` and the other top-level fields:

```json
{
  "clientLanguage": "az",
  "questions": [
    {
      "number": 3,
      "round": "Main",
      "text": "Which formats does the export offer? (select all that apply)",
      "why": "The export screen lists one button per format.",
      "multiple": true,
      "options": [
        { "letter": "A", "text": "CSV" },
        { "letter": "B", "text": "XLSX" },
        { "letter": "X", "text": "Other" }
      ],
      "recommended": "A, B",
      "answer": "",
      "followUpOf": [],
      "translation": {
        "text": "Eksport hansı formatları təklif edir?",
        "why": "Eksport ekranında hər format üçün bir düymə var.",
        "options": [
          { "letter": "A", "text": "CSV" },
          { "letter": "B", "text": "XLSX" },
          { "letter": "X", "text": "Digər" }
        ]
      }
    },
    {
      "number": 4,
      "round": "Main",
      "text": "Who may export?",
      "why": null,
      "multiple": false,
      "options": [
        { "letter": "A", "text": "Administrators" },
        { "letter": "X", "text": "Other" }
      ],
      "recommended": "A",
      "answer": "",
      "followUpOf": [],
      "translation": null
    }
  ]
}
```

- The question's own `text`, `why` and `options` always stay the original of `clarifications.md`.
- Each upload replaces the client language and the translations of the previous one. After an upload without
  `clientLanguage` the Hub holds no translation of the change.
- The Hub shows the client the `translation` of a question when the latest upload holds one, else the original. A
  question may be put on a link in both cases.
- The fields are only added, so the API version stays 1. A Hub that does not know them ignores them and shows the
  original.

### `PUT /api/v1/blobs/{sha256}`

The raw bytes of one file, `Content-Type: application/octet-stream`. The Hub checks that the bytes hash to
`{sha256}`. Answer `204`; `413` when the file is larger than the Hub accepts (the kit names the file in one notice
and uploads the others).

### `GET /api/v1/changes/{change}`

The state of a change in the Hub.

```json
{
  "url": "https://hub.example.com/p/acme/changes/add-export",
  "archived": false,
  "links": [
    { "label": "Export formats", "open": true, "questions": [3, 4, 5], "answered": [3] }
  ]
}
```

`links`: every link the Hub created for the change, with its label, whether it is still open, the question numbers
on it and those the client has answered. `404` when the change was never uploaded.

### `GET /api/v1/answers/pending`

The changes of the project that hold client answers not yet pulled.

```json
{
  "changes": [
    { "change": "add-export", "questions": [{ "number": 3, "answerId": "a-81f2" }] }
  ]
}
```

A change without unpulled answers is not listed; with none at all `changes` is `[]`. `answerId` identifies one
client answer and changes whenever the client changes the answer.

### `GET /api/v1/changes/{change}/answers?pending=1`

The unpulled client answers of one change.

```json
{
  "answers": [
    {
      "question": 3,
      "answerId": "a-81f2",
      "choice": { "letters": ["A", "X"], "other": "PDF", "note": "PDF for the accountant" },
      "asked": {
        "text": "Which formats does the export offer? (select all that apply)",
        "options": [
          { "letter": "A", "text": "CSV" },
          { "letter": "B", "text": "XLSX" },
          { "letter": "X", "text": "Other" }
        ]
      },
      "synced": "A"
    }
  ]
}
```

- `choice`: the letters the client picked, the text of Other (`other`, or `null`) and a free note (`note`, or
  `null`).
- `asked`: the original question line and option lines (the question's own `text` and `options` in the upload) as
  they were when the client answered. `asked` always holds the original, even when the client saw the translation,
  so the kit can tell when the question changed in the repository after the client answered.
- `synced`: the repository answer the Hub last knew for this question (below); empty string when it was blank.
- `404` when the change was never uploaded.

### `POST /api/v1/changes/{change}/answers/pulled`

Marks answers as pulled: they no longer appear in the two pending lists until the client changes them.

```json
{ "items": [{ "question": 3, "answerId": "a-81f2", "synced": "A, X — PDF — PDF for the accountant (client)" }] }
```

`synced` is the answer now in the repository file for that question; the Hub stores it as the question's `synced`.
Answer `204`. An item whose `answerId` is no longer the current answer is ignored (the client changed it meanwhile,
so it stays pending).

### `POST /api/v1/changes/{change}/archive`

Marks the change archived after `openspec archive` in the repository. No body; answer `204`. What the Hub does with
the change's links is the Hub's decision.

## `synced`

The Hub keeps one `synced` value per question: the repository answer the kit and the Hub last agreed on.

- When a question is put on a link, `synced` is the question's `answer` in the latest upload.
- Each `POST /api/v1/changes/{change}/answers/pulled` sets it to the item's `synced`.

The kit compares three values when it pulls an answer: the repository answer, `synced`, and the client's answer.
A repository answer that is blank or equal to `synced` is replaced by the client's; one equal to the client's is
kept; any other is a conflict the developer settles. Comparisons ignore spaces at the ends and a trailing
` (client)`.

## One open link per question

A question is on at most one **open** link at a time. The Hub refuses to add a question to a link while it is on
another open link, with `409`. So an answers response holds at most one answer per question. When a response still
holds several answers for one question, the kit writes none of them and reports a conflict for that question.

## Errors

| Status | Meaning | What the kit reports |
|---|---|---|
| `401` | the token is missing, unknown or revoked | `Hub rejected the token (SDD_HUB_TOKEN)` |
| `404` | unknown change | the change is not in the Hub |
| `409` | a question is already on another open link (Hub website only; the kit never adds questions to links) | — |
| `413` | a file is larger than the Hub accepts | the file is named as refused |
| `426` | the kit's API version is no longer supported; body `{"minApiVersion": 2}` | `Hub needs a newer sdd-kit (API 2 or later); update the kit` |
| other | any other status, an unreadable answer | `Hub error` with the status |

A refused connection, a failed name lookup or no answer within the timeout is reported as
`Hub could not be reached`. The token never appears in a message, a hook output or a file the kit writes.

## `X-SDD-Hub-API`

The kit sends its API version on every request. The Hub answers `426` with the lowest version it supports when the
kit's version is older; the kit reports it and does not retry. A new API version is a new version of this document;
the kit raises `X-SDD-Hub-API` in the release that follows it.
