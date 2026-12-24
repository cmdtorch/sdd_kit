# Test review — hub-client-language

Verdict: READY

| ID | Severity | Test | Scenario | Finding | Break it would miss | Suggested fix |
|---|---|---|---|---|---|---|
| T1 | minor | tests/hub-translate.test.mjs:150, :180, :284 | Upload with an unknown language; Translated question uploaded; Untranslated questions in the upload result | the WHEN says "the agent calls the upload tool", but the tests run `hub.mjs upload`; no test calls `hub_upload` with `SDD_HUB_CLIENT_LANGUAGE` set. Minor because the tool calls the same `COMMANDS.upload` with the same `hubConfig(env)`, and `hub_translate` is tested through the server with the language set | if `callTool` in `hub-mcp.mjs` dropped the client language for every tool except `hub_translate`, uploads by the agent would carry no translation, no untranslated line and no warning; all `tests/hub-*.test.mjs` still pass (tried as a mutation) | in `tests/hub-mcp.test.mjs`, call `hub_upload` once with `az` and once with `de`; assert `clientLanguage` and `translation` in the body, the `Without an az translation` line and the warning line |

Checked by running: the hub, doctor and installer tests pass (249 of 249, none skipped). In a scratch copy, five other
mutations each made at least one test of the matching scenario fail: options left out of the hash, stale translations
sent, a partial save on an error, the language not kept in the upload record, a notice not repeated after the original
changed.

The scenarios excluded in the verification plan have real tests that assert their results.

## Human decision

<!-- Filled by the human when the verdict stays NOT-READY: which findings are accepted, why, by whom. -->
