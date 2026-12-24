<!-- sdd-kit: managed file. Do not edit; local changes are overwritten on kit update. -->
# Hub protocol

Applies only while the environment variables `SDD_HUB_URL` and `SDD_HUB_TOKEN` are both set. The Hub is a website
where the client answers the clarifying questions of a change by one link; the kit uploads the changes with a
`clarifications.md` and pulls the client's answers back into it. With either variable missing the module does
nothing and this protocol does not apply.

## 1. What the kit does by itself

- At the end of each turn a hook uploads every active change on the `clarify` schema with a `clarifications.md`
  whose files changed, or whose client language changed, since its last upload. Do not upload after each edit. The
  upload also sends the saved translations (§5).
- At session start and before each developer message a hook tells you which changes have client answers not
  pulled yet, with their question numbers. With a client language set (`SDD_HUB_CLIENT_LANGUAGE`), before each
  developer message it also names the questions without a current translation, each once per session unless its
  original changed since.
- Archiving a change marks it archived in the Hub.
- The hooks never write into a change. A Hub notice (unreachable, token rejected, kit too old, a file refused as
  too large, an unknown client language) is one line: pass it on to the developer once and go on with your
  work; never retry in a loop.

## 2. The tools

The MCP server `sdd-hub` offers these tools; each takes the change name. Each has a command of
`node openspec/tooling/bin/hub.mjs` with the same result, for a session without the server.

| Tool | Command | Does |
|---|---|---|
| `hub_upload` | `upload --change <change>` | uploads the change now; answers a confirmation and its Hub address |
| `hub_url` | `url --change <change>` | the developer page address of the change (a change never uploaded is uploaded first) |
| `hub_status` | `status --change <change>` | the change's links, open or closed, with the questions sent and answered |
| `hub_pull` | `pull --change <change>` | writes the unpulled client answers into `clarifications.md`; answers the questions written and every question not written |
| `hub_translate` | `translate --change <change> --file <json>` | saves translations of questions, by number, into the client's language (`SDD_HUB_CLIENT_LANGUAGE`), all or nothing; answers the questions saved and those still untranslated. The tool takes the list as `translations`, the command reads the same list from the JSON file |
| `hub_settle` | `settle --change <change> --question <n> --keep repository\|client` | settles one question the pull did not write, on the developer's decision |

A result never holds a file's content: read `clarifications.md` itself when you need the questions.

## 3. Rules

- **The link.** When the developer asks for the Hub link of a change, call `hub_url` with the change name and answer
  with the address it returns; never build or guess an address yourself.
- **New answers.** When a notice says the client answered in the Hub, pull the answers of every change it names with
  `hub_pull` (or `node openspec/tooling/bin/hub.mjs pull --change <change>`) before anything else in that change.
- **Questions not written.** Show the developer every question the pull did not write (a conflict, an invalid
  answer, a question missing from the file), with both values: the answer in the repository and the client's,
  and for a question changed after the client answered, the text the client answered and the current text. Then
  wait for their decision. Never settle a question yourself. On the decision, call `hub_settle` with
  `keep: repository` or `keep: client`; a question left unsettled is not announced again in this session unless the client changes its
  answer.
- **Links are the developer's.** Never choose which questions go to the client, and never create, change or close a
  client link: the developer does it in the Hub.
- **Only the pull writes client answers.** Never write a client answer into `clarifications.md` by hand, even one the
  developer forwards from the Hub; pull it instead. Never add or remove the ` (client)` mark. An answer the developer
  gives you is their answer: write it as usual, without the mark.

## 4. After a pull

A pulled answer counts as an answer of its round like any other.

- After a pull that wrote an answer, analyse the answers as `openspec/protocols/questions.md` §5 says, exactly as
  after the developer's answers. A follow-up goes into the same round with the next free number and is answered in
  the recorded answer mode; the developer decides whether it goes to the client.
- When the analysis finds nothing to ask and the round is closed, go on with planning as after the developer's
  answers: write the artifact that depends on the round in the same turn (`openspec/protocols/planning.md` §5 on
  changes stamped 0.6.0 or later). While the round still has a blank answer, say which questions are open and end
  the turn.
- A pulled answer that changes an answer an artifact was already written from is a changed answer
  (`openspec/protocols/planning.md` §7): warn the developer and wait, as the answers gate says.
- On a change that keeps the summary confirmation (stamped below 0.6.0 or unstamped) the pull itself may reset the
  summary answer of a round confirmed with `Looks correct` to blank: ask for the confirmation again (`openspec/protocols/questions.md` §6).

## 5. Translating the questions

Applies only while `SDD_HUB_CLIENT_LANGUAGE` is set to `az`, `ru` or `en`: the client then reads the questions in that
language in the Hub. Without it, do not translate and do not call `hub_translate`.

- **When.** In the turn in which you wrote or changed a question, translate it with `hub_translate` before the turn
  ends: in every round (Main, Technical, Apply and the rounds of older changes), for follow-ups, and in every answer
  mode, the chat and the file alike. A question whose text, `Why this is asked:` text or options changed has lost its
  translation: translate it again. An answer or a recommendation does not change it.
- **What.** Translate the question text, the `Why this is asked:` text and every option, `X. Other` included. Do not
  send the `Recommended:` text.
- **How.** Keep the meaning, the option letters, names, numbers and terms. Leave out the mark
  `(select all that apply)`: the Hub shows it by itself. A question already written in the client's language is passed
  as it is.
- **Never.** Never translate an answer, the team's or the client's, nor the client's free text. `clarifications.md`
  stays in its own language: never change it for a translation.
- **Where.** The tool saves the translations in `translations/<lang>.json` of the change; the file is committed with
  the change. Never write into `translations/` by hand. For the command, write the JSON file for `--file` outside the
  change folder, in the system temporary folder: everything in the change folder is uploaded.
- **On an error.** When `hub_translate` answers with an error, nothing was saved: fix the questions it names and call it
  again with the whole list. When it says the translations file cannot be read, restore that file from git, or delete
  it when git has no good copy, and translate the questions again.
- **On a notice.** When a notice or an upload result names questions without a translation, translate them before any
  other work of that change, answered questions included. When a notice also names new client answers, pull them first
  (§3).
- **On an unknown language.** The warning names an unknown value of `SDD_HUB_CLIENT_LANGUAGE`: pass it on to the
  developer once and do not translate. The questions go to the Hub in their original language.
