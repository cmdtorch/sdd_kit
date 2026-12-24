#!/usr/bin/env node
// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// hub-upload — Stop hook and PostToolUse hook (Bash) of the optional Hub module (openspec/protocols/hub.md). Never
// blocks and writes no file of a change. Off unless SDD_HUB_URL and SDD_HUB_TOKEN are both set (lib/hub-client.mjs
// hubConfig): then it exits at once, without output and without a request.
//
//   Stop         resends the archive marks the Hub has not taken yet, then uploads every change that qualifies
//                (lib/hub-sync.mjs: clarify family, with clarifications.md) and whose files or client language
//                differ from its last successful upload from this working copy; nothing changed and no mark queued → no
//                request. It waits at most 3 s per request and 10 s in all (HOOK_REQUEST_MS, HOOK_TOTAL_MS); an upload cut by the
//                budget goes on at the next end of a turn without sending finished files again. A Stop hook cannot
//                hand the agent context: its notices are saved in the local upload record and delivered by
//                hub-answers.mjs with the next prompt, and shown to the developer at once as a `systemMessage`.
//   PostToolUse  after a successful `openspec archive <change>` (same test as e2e-prune-reminder: the active folder
//                is gone and openspec/changes/archive/ holds <date>-<change>) of a change that qualified for the Hub,
//                tells the Hub the change is archived; a mark the Hub did not take is queued in the record and sent
//                again at the next end of a turn. A failed or blocked archive sends nothing.
//
// A failure becomes one line of notice, shown once per session per kind (`unreachable`, `token`, `too-old`, `other`,
// `too-large:<path>`); a success shows nothing. Session data lives in the record's `sessions` (lib/hub-sync.mjs):
//   sessions.<session id> = { start, at, shown: [kind], saved: [line], named: { "<change>#<n>": answerId },
//                             untranslated: { "<lang>:<change>#<n>": hash of the original } }
// `named` and `untranslated` belong to hub-answers.mjs; `untranslated` (the questions named as without a translation)
// is there only once a question was named. Sessions untouched for a week are dropped.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { runHook, hookRoot, addContext } from '../lib/hook-io.mjs';
import { archiveTargets, changeDir, isClarifyFamily, schemaOfDir } from '../lib/project.mjs';
import { sessionKey } from '../lib/session-state.mjs';
import { HOOK_REQUEST_MS, HubError, hubConfig, hubDeadline, markArchived } from '../lib/hub-client.mjs';
import { readRecord, refusedLines, updateRecord, uploadChangedToHub } from '../lib/hub-sync.mjs';
import { archivedFolder } from './e2e-prune-reminder.mjs';
import { isMain } from '../lib/report.mjs';

export const PREFIX = 'sdd-kit hub: ';
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const SAVED_MAX = 20;
/** HubError kinds after which no further request of the same run can succeed. */
const FATAL = new Set(['unreachable', 'token', 'too-old']);

// ---------------------------------------------------------------- session data (shared with hub-answers.mjs)

/** The key of the hook's session in the record. */
export const sessionOf = (input) => sessionKey(input?.session_id) ?? 'no-session';

/** The notice of a failure: { kind, line }. `not-found` and `too-large` count as `other` here. */
export function errorNotice(err, tail = '') {
  const kind = err instanceof HubError && FATAL.has(err.kind) ? err.kind : 'other';
  const message = String(err?.message ?? err).split('\n')[0];
  return { kind, line: `${PREFIX}${message}${tail}` };
}

/**
 * Changes the record of the session `key` with `fn(session, record) → void` (it may change both), in one atomic
 * record update; sets `start` on first sight and drops sessions untouched for a week. Returns fn's result.
 */
export function withSession(root, key, fn) {
  let out;
  updateRecord(root, (record) => {
    const now = new Date();
    const sessions = {};
    for (const [k, s] of Object.entries(record.sessions)) {
      const at = Date.parse(s?.at ?? '');
      if (k === key || (Number.isFinite(at) && now - at < SESSION_MAX_AGE_MS)) sessions[k] = s;
    }
    const before = sessions[key] && typeof sessions[key] === 'object' ? sessions[key] : {};
    const session = {
      start: typeof before.start === 'string' ? before.start : now.toISOString(),
      shown: Array.isArray(before.shown) ? [...before.shown] : [],
      saved: Array.isArray(before.saved) ? [...before.saved] : [],
      named: before.named && typeof before.named === 'object' ? { ...before.named } : {},
    };
    if (before.untranslated && typeof before.untranslated === 'object') session.untranslated = { ...before.untranslated };
    const next = { ...record, sessions };
    out = fn(session, next);
    session.at = now.toISOString();
    next.sessions = { ...next.sessions, [key]: session };
    return next;
  });
  return out;
}

/** Keeps the notices whose kind this session has not been shown yet (one per kind) and marks them shown. */
export function freshNotices(session, notices) {
  const lines = [];
  for (const { kind, line } of notices) {
    if (session.shown.includes(kind)) continue;
    session.shown.push(kind);
    lines.push(line);
  }
  return lines;
}

// ---------------------------------------------------------------- Stop

/** Uploads the changed changes and resends queued archive marks; resolves with the notices [{ kind, line }]. */
export async function syncAtStop(cfg, root) {
  const deadline = hubDeadline(cfg);
  const notices = [];
  const done = [];
  let fatal = false;
  for (const change of readRecord(root).archive) {
    if (deadline.expired()) break;
    try {
      await markArchived(cfg, change, { timeoutMs: deadline.timeoutFor(HOOK_REQUEST_MS) });
      done.push(change);
    } catch (err) {
      if (err instanceof HubError && err.kind === 'not-found') {
        done.push(change); // the Hub does not know the change: nothing to mark
        continue;
      }
      notices.push(errorNotice(err, `; the archive mark of ${change} is sent again at the next end of a turn`));
      if (err instanceof HubError && FATAL.has(err.kind)) {
        fatal = true;
        break;
      }
    }
  }
  if (done.length) updateRecord(root, (record) => ({ ...record, archive: record.archive.filter((c) => !done.includes(c)) }));
  if (fatal || deadline.expired()) return notices;

  const out = await uploadChangedToHub(cfg, root, { deadline, requestMs: HOOK_REQUEST_MS });
  for (const r of out.uploaded) {
    r.refused.forEach((path, i) => notices.push({ kind: `too-large:${path}`, line: `${PREFIX}${refusedLines(r.refused)[i]}` }));
  }
  for (const { change, error } of out.errors) notices.push(errorNotice(error, `; ${change} is uploaded at a later end of a turn`));
  return notices;
}

// ---------------------------------------------------------------- PostToolUse (archive)

/** True when the archived folder `dir` holds a change that qualified for the Hub. */
const qualified = (dir) => isClarifyFamily(schemaOfDir(dir)) && existsSync(join(dir, 'clarifications.md'));

/** The changes a Bash command archived successfully that qualified for the Hub. */
export function archivedChanges(root, command) {
  const out = [];
  for (const name of new Set(archiveTargets(String(command || '')))) {
    if (!name || name.includes('/') || existsSync(changeDir(root, name))) continue;
    const folder = archivedFolder(root, name);
    if (folder && qualified(join(root, 'openspec', 'changes', 'archive', folder))) out.push(name);
  }
  return out;
}

/** Marks the archived changes; a mark the Hub did not take is queued. Resolves with the notices. */
export async function markAfterArchive(cfg, root, changes) {
  const deadline = hubDeadline(cfg);
  const notices = [];
  const queued = [];
  const done = [];
  for (const change of changes) {
    if (deadline.expired()) {
      queued.push(change);
      continue;
    }
    try {
      await markArchived(cfg, change, { timeoutMs: deadline.timeoutFor(HOOK_REQUEST_MS) });
      done.push(change);
    } catch (err) {
      if (err instanceof HubError && err.kind === 'not-found') continue;
      queued.push(change);
      notices.push(errorNotice(err, `; the archive mark of ${change} is sent again at the next end of a turn`));
    }
  }
  if (queued.length || done.length) {
    updateRecord(root, (record) => ({ ...record, archive: [...new Set([...record.archive.filter((c) => !done.includes(c)), ...queued])] }));
  }
  return notices;
}

// ---------------------------------------------------------------- the hook

export async function onEvent(input, cfg = hubConfig()) {
  if (!cfg) return null;
  const root = hookRoot(input);
  if (!root) return null;
  const key = sessionOf(input);
  if (input.hook_event_name === 'Stop') {
    const notices = await syncAtStop(cfg, root);
    if (!notices.length) return null;
    const lines = withSession(root, key, (session) => {
      const fresh = freshNotices(session, notices);
      session.saved = [...session.saved, ...fresh].slice(-SAVED_MAX);
      return fresh;
    });
    return lines.length ? { systemMessage: lines.join('\n') } : null;
  }
  if (input.hook_event_name === 'PostToolUse' && input.tool_name === 'Bash') {
    const changes = archivedChanges(root, input.tool_input?.command);
    if (!changes.length) return null;
    const notices = await markAfterArchive(cfg, root, changes);
    if (!notices.length) return null;
    const lines = withSession(root, key, (session) => freshNotices(session, notices));
    return lines.length ? { context: lines.join('\n') } : null;
  }
  return null;
}

if (isMain(import.meta.url)) {
  runHook('hub-upload', async (input) => {
    const out = await onEvent(input);
    if (out?.systemMessage) process.stdout.write(JSON.stringify({ systemMessage: out.systemMessage }) + '\n');
    if (out?.context) addContext('PostToolUse', out.context);
  });
}
