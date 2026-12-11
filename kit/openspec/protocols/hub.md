<!-- sdd-kit: managed file. Do not edit; local changes are overwritten on kit update. -->
# Hub protocol

Applies only while the environment variables `SDD_HUB_URL` and `SDD_HUB_TOKEN` are both set. The Hub is a website
where the client answers the clarifying questions of a change by one link; the kit uploads the changes with a
`clarifications.md` and pulls the client's answers back into it. With either variable missing the module does
nothing and this protocol does not apply.

## 1. What the kit does by itself

- At the end of each turn a hook uploads every active change of the clarify family with a `clarifications.md`
  whose files changed. Do not upload after each edit.
- At session start and before each developer message a hook tells you which changes have client answers not
  pulled yet, with their question numbers.
- Archiving a change marks it archived in the Hub.
- The hooks never write into a change. A Hub notice (unreachable, token rejected, kit too old, a file refused as
  too large) is one line: pass it on to the developer once and go on with your work; never retry in a loop.

## 2. The tools

The MCP server `sdd-hub` offers these tools; each takes the change name. Each has a command of
`node openspec/tooling/bin/hub.mjs` with the same result, for a session without the server.

| Tool | Command | Does |
|---|---|---|
| `hub_upload` | `upload --change <change>` | uploads the change now; answers a confirmation and its Hub address |
| `hub_url` | `url --change <change>` | the developer page address of the change (a change never uploaded is uploaded first) |
| `hub_status` | `status --change <change>` | the change's links, open or closed, with the questions sent and answered |
| `hub_pull` | `pull --change <change>` | writes the unpulled client answers into `clarifications.md`; answers the questions written and every question not written |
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
- On a change that keeps the summary confirmation (stamped below 0.6.0, unstamped, `clarify-ai-qa`, `clarify-qa`)
  the pull itself may reset the summary answer of a round confirmed with `Looks correct` to blank: ask for the
  confirmation again (`openspec/protocols/questions.md` §6).
