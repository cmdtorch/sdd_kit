# Test review — hub-client-answers

Verdict: READY

All 72 planned scenarios have at least one marked test, every marked test was read in full, and the six Hub
test files pass (116 tests, 0 skipped, 0 todo). The assertions are specific: exact `[Answer]:` lines, exact
`pulled` items with `answerId` and `synced`, whole-file equality where the file must stay unchanged, exact
stdout and stderr of `hub.mjs`, exact error messages and request counts. Error scenarios assert the message and
kind, not only a non-zero exit. The fake Hub stands in for the remote system only; the kit's own code (library,
`hub.mjs`, the hooks, the MCP server, the installer, doctor and the real `answers-gate.mjs`) is never mocked.
Two agent-behaviour scenarios (`Developer asks for the link`, the "goes on with the proposal" half of
`Pull closes the Main round`) are proved by protocol text, as the verification plan says.

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T1 | minor | tests/hub-hooks.test.mjs:393 | Answers of a change on another branch | The only pending change is `add-import`, and the test asserts an empty notice. An empty notice is also what a hook that never asked the Hub, or one that drops every change, produces. The neighbouring tests prove that the hook works in general, but this test alone does not. | If the hook skipped the pending request on `SessionStart`, this test would still pass. | Also list an unpulled answer of the active `add-export`. Assert that the notice names `add-export` and not `add-import`, and that one `GET /api/v1/answers/pending` was made. |
| T2 | minor | tests/hub-upload.test.mjs:188, :229 | Clarify change with questions; Lean change | The WHEN is "the agent ends a turn", but the tests run `hub.mjs upload` with no change name. That command shares `uploadChangedToHub` with the Stop hook, so the selection of changes is exercised, but the hook itself is not. The Stop hook does upload a clarify change in tests/hub-hooks.test.mjs:184, but no hook test proves that it leaves a lean change out. | If `hub-upload.mjs` added its own filter or bypassed `hubCandidates` for the lean case, these marked tests would still pass. | Add (or mark) a Stop-hook test in tests/hub-hooks.test.mjs: a lean `fix-typo` next to a clarify change, then one Stop. Assert that only `/api/v1/changes/add-export/upload` is requested. |
| T3 | minor | tests/hub-upload.test.mjs:487–578 | Address of a change; Status of a change; Status with a closed link; Address of a change never uploaded | The scenarios name the MCP tools, but the marked tests drive the `hub.mjs` commands. The tool and command are shown to give the same output (tests/hub-mcp.test.mjs:240) only for the address and for status with no links. The labelled open and closed links, and the upload-first address, are never checked through the tool. | A tool-side formatting difference for links (for example, the MCP layer dropping the `(closed)` state) or a tool that does not upload first would go unnoticed. The risk is small because `hub-mcp.mjs` dispatches to `COMMANDS` of `hub.mjs`. | In tests/hub-mcp.test.mjs, call `hub_status` with the two-link Hub answer and `hub_url` on a change the Hub does not know. Assert the same text as the command prints. |
| T4 | minor | tests/hub-hooks.test.mjs:281, :291 | Hook writes no change file | `before` is only used for `Object.keys(before).length > 0`. The real comparison is against `withSource`, so the first snapshot is noise. | None; readability only. | Drop `before`, or assert that the snapshot holds the `clarifications.md` of `add-export`. |
| T5 | minor | tests/hub-upload.test.mjs:480 | Same change from two worktrees | "The Hub shows the files of the later upload" is checked against the fake Hub's own state, which the test's route sets on each upload. The kit-side half (the second upload carries the full file list and the branch) is asserted. The Hub-side half restates the fake. | None on the kit side. The Hub's real behaviour is not under test here. | Keep, or note in the test that the Hub-side clause belongs to the Hub's own tests. |

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
