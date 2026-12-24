#!/usr/bin/env node
// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// hub-answers — SessionStart and UserPromptSubmit hook of the optional Hub module (openspec/protocols/hub.md). Never
// blocks and writes no file of a change. Off unless SDD_HUB_URL and SDD_HUB_TOKEN are both set: then it exits at
// once, without output and without a request.
//
// It asks the Hub once (`GET /api/v1/answers/pending`, at most 3 s) which changes have client answers not pulled
// yet and tells the agent, with the question numbers, to pull them (the `hub_pull` tool or `hub.mjs pull`). Left out:
//   - changes with no active folder in this checkout (archived here, or on another branch);
//   - a question a pull did not write (a conflict, an invalid answer, a question missing from the file; kept as
//     `unsettled` in the local upload record by lib/hub-pull.mjs) with the same answer id, when a pull of this
//     session reported it or this session was already told of it. A question unsettled by an earlier session is
//     announced once, as waiting for the developer's decision; a changed client answer (a new answer id) is new.
// With a client language set (SDD_HUB_CLIENT_LANGUAGE) a developer message, not a session start, also gets one line
// naming the questions without a current translation of every change that qualifies, by number, with the hub_translate
// tool to fix it. They come from the local files, with no further request, also when the Hub cannot be reached. A
// question is named once per session, and again only when its original (text, why, options) has changed since; a
// change that cannot be read is left out. An unknown language gets its one-line warning once per session instead.
// The hook also hands the agent the notices hub-upload.mjs saved at the end of the last turn, and a failure of its own
// request as one line, once per session per kind (session data: see hub-upload.mjs). With nothing to say, no output.
import { runHook, hookRoot, addContext } from '../lib/hook-io.mjs';
import { HOOK_REQUEST_MS, clientLanguageWarning, hubConfig } from '../lib/hub-client.mjs';
import { pendingChanges } from '../lib/hub-pull.mjs';
import { hubCandidates, untranslatedQuestions } from '../lib/hub-sync.mjs';
import { PREFIX, errorNotice, freshNotices, sessionOf, withSession } from './hub-upload.mjs';
import { isMain } from '../lib/report.mjs';

const list = (items) => items.map(({ change, numbers }) => `${change}: ${numbers.map((n) => `Q${n}`).join(', ')}`).join('; ');

/**
 * Splits the pending questions into those to announce and those unsettled by an earlier session to announce once;
 * marks every announced question in the session. Returns { fresh: [{ change, numbers }], unsettled: [...] }.
 */
export function judgePending(session, record, pending) {
  const fresh = [];
  const unsettled = [];
  for (const { change, questions } of pending.changes) {
    const open = record.changes?.[change]?.unsettled ?? {};
    const a = [];
    const b = [];
    for (const { number, answerId } of questions) {
      const key = `${change}#${number}`;
      const u = open[number];
      if (u && Array.isArray(u.answerIds) && u.answerIds.includes(answerId)) {
        if (session.named[key] === answerId) continue; // already told in this session
        session.named[key] = answerId;
        if (typeof u.at === 'string' && u.at >= session.start) continue; // a pull of this session reported it
        b.push(number);
      } else {
        session.named[key] = answerId;
        a.push(number);
      }
    }
    if (a.length) fresh.push({ change, numbers: a });
    if (b.length) unsettled.push({ change, numbers: b });
  }
  return { fresh, unsettled };
}

/** The untranslated questions of every change that qualifies: [{ change, questions: [{ number, hash }] }]. Never throws. */
function untranslatedChanges(root, language) {
  const out = [];
  try {
    for (const change of hubCandidates(root)) {
      try {
        out.push({ change, questions: untranslatedQuestions(root, change, language) });
      } catch {
        // its files cannot be read or parsed: the other changes are still named
      }
    }
  } catch {
    // the changes cannot be listed: no notice
  }
  return out;
}

/**
 * The questions this session has not been told of with their present original: [{ change, numbers }]; marks them told.
 */
export function judgeUntranslated(session, language, changes) {
  const out = [];
  for (const { change, questions } of changes) {
    const numbers = [];
    for (const { number, hash } of questions) {
      const key = `${language}:${change}#${number}`;
      if (session.untranslated?.[key] === hash) continue;
      session.untranslated = { ...session.untranslated, [key]: hash };
      numbers.push(number);
    }
    if (numbers.length) out.push({ change, numbers });
  }
  return out;
}

/** The context for the agent, or null. */
export async function onPrompt(input, cfg = hubConfig()) {
  if (!cfg) return null;
  const root = hookRoot(input);
  if (!root) return null;
  let pending = null;
  let failure = null;
  try {
    pending = await pendingChanges(cfg, root, { requestMs: HOOK_REQUEST_MS });
  } catch (err) {
    failure = errorNotice(err);
  }
  const onMessage = input.hook_event_name === 'UserPromptSubmit';
  const language = onMessage ? cfg.clientLanguage : null;
  const untranslated = language ? untranslatedChanges(root, language) : [];
  const lines = withSession(root, sessionOf(input), (session, record) => {
    const out = [...session.saved];
    session.saved = [];
    if (failure) out.push(...freshNotices(session, [failure]));
    if (pending) {
      const { fresh, unsettled } = judgePending(session, record, pending);
      if (fresh.length) {
        out.push(
          `${PREFIX}the client answered in the Hub, not pulled yet: ${list(fresh)}. Pull them with the hub_pull tool ` +
            '(or `node openspec/tooling/bin/hub.mjs pull --change <change>`) and follow openspec/protocols/hub.md.',
        );
      }
      if (unsettled.length) {
        out.push(
          `${PREFIX}client answers not written by an earlier pull, waiting for the developer's decision: ${list(unsettled)}. ` +
            'Pull to see both answers, show them to the developer and settle as they decide (openspec/protocols/hub.md).',
        );
      }
    }
    const named = judgeUntranslated(session, language, untranslated);
    if (named.length) {
      out.push(
        `${PREFIX}questions without a current ${language} translation for the client: ${list(named)}. Translate them with the ` +
          'hub_translate tool (or `node openspec/tooling/bin/hub.mjs translate --change <change> --file <json>`) and follow ' +
          'openspec/protocols/hub.md.',
      );
    }
    if (onMessage && cfg.unknownLanguage) {
      out.push(...freshNotices(session, [{ kind: 'unknown-language', line: `${PREFIX}${clientLanguageWarning(cfg.unknownLanguage, cfg.token)}` }]));
    }
    return out;
  });
  return lines.length ? lines.join('\n') : null;
}

if (isMain(import.meta.url)) {
  runHook('hub-answers', async (input) => {
    const text = await onPrompt(input);
    if (text) addContext(input.hook_event_name === 'SessionStart' ? 'SessionStart' : 'UserPromptSubmit', text);
  });
}
