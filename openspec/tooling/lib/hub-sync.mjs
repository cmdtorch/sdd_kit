// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// What the kit mirrors into the Hub, and the local record of it (openspec/changes/hub-client-answers, design §4).
// The requests themselves are lib/hub-client.mjs; bin/hub.mjs, the Hub hooks and the MCP server call this module.
//
//   - Candidates: the active changes on a schema of the clarify family whose folder holds `clarifications.md`, with
//     any kit stamp or none (hubCandidates, checkChange).
//   - Manifest: every regular file under the change folder, recursively, with its SHA-256 and size; symbolic links
//     are skipped. The hash of the manifest decides whether a change differs from its last upload (changeManifest).
//   - Questions: the questions of `clarifications.md` as the kit parses them, texts as written (parsedQuestions).
//   - Upload: the manifest and the questions, then the missing blobs one by one while the time budget lasts; a blob
//     the Hub refuses as too large (413) is named and skipped; the record is updated only when no blob is missing
//     (refused ones aside), so an interrupted upload resumes without sending finished blobs again (uploadToHub,
//     uploadChangedToHub).
//   - Client language (cfg.clientLanguage, lib/hub-client.mjs): with one, the body also holds `clientLanguage` and per
//     question its current `translation` or null (lib/hub-translate.mjs), and the result names the untranslated
//     questions; without one the body has neither field. A change also differs from its last upload when the
//     language does (differsFromLastUpload).
//   - Address and status of a change (changeAddress uploads a change the Hub does not know yet; changeStatus).
//
// The local record is `<tmp>/sdd-kit-hub/<key of the canonical project root>.json`, one per working copy, never in
// the change or in git; a lost record only costs one more upload:
//   { root, changes: { <change>: { manifest, clientLanguage, url, refused: { <sha256>: <path> }, at } },
//     archive: [<change>], sessions: { <session id>: { ... } } }
// `clientLanguage` is the language of the last complete upload; null or missing means not set.
// `archive` (the archive marks the Hub has not taken) and `sessions` (notices shown, saved notices, questions
// announced) belong to the hooks; this module only keeps them. Nothing here writes into a change.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { parseClarifications, isBlankAnswer } from './clarifications.mjs';
import { toLines } from './markdown.mjs';
import { changeDir, changeSchema, isClarifyFamily, listChanges, usesNewPlanning } from './project.mjs';
import { canonicalRoot } from './session-state.mjs';
import { HubError, TOOL_REQUEST_MS, clientLanguageWarning, getChange, putBlob, uploadChange } from './hub-client.mjs';
import { questionTranslations, untranslatedLine } from './hub-translate.mjs';

export const RECORD_DIR_NAME = 'sdd-kit-hub';
const MULTIPLE = '(select all that apply)';

/** An error about the change named in a call, before any request: `unknown-change` or `no-questions`. */
export class HubChangeError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = 'HubChangeError';
    this.kind = kind;
  }
}

// ---------------------------------------------------------------- candidates, manifest, questions

/** True when the active change `name` qualifies for the Hub (clarify family, with clarifications.md). */
export function isCandidate(root, name) {
  return isClarifyFamily(changeSchema(root, name)) && existsSync(join(changeDir(root, name), 'clarifications.md'));
}

/** The active changes that qualify for the Hub, sorted. */
export function hubCandidates(root) {
  return listChanges(root).filter((name) => isCandidate(root, name));
}

/** Throws HubChangeError unless `name` is an active change that qualifies for the Hub. */
export function checkChange(root, name) {
  if (typeof name !== 'string' || !name || !listChanges(root).includes(name)) {
    throw new HubChangeError('unknown-change', `${name || '(no name)'} is not found among the active changes`);
  }
  if (!isCandidate(root, name)) {
    throw new HubChangeError('no-questions', `${name} has no questions to upload: it has no clarifications.md on a schema of the clarify family`);
  }
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/**
 * Every regular file of the change folder: { files: [{ path, sha256, size }] sorted by path, hash }.
 * `hash` is the SHA-256 of the file list, so it changes with any file's content, a new file or a deleted one.
 */
export function changeManifest(root, name) {
  const dir = changeDir(root, name);
  const files = [];
  const walk = (abs, rel) => {
    for (const entry of readdirSync(abs).sort()) {
      const p = join(abs, entry);
      const r = rel ? `${rel}/${entry}` : entry;
      const st = lstatSync(p);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(p, r);
      else if (st.isFile()) files.push({ path: r, sha256: sha256(readFileSync(p)), size: st.size });
    }
  };
  walk(dir, '');
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { files, hash: sha256(JSON.stringify(files)) };
}

/**
 * The questions of the change's clarifications.md, as sent to the Hub:
 * [{ number, round, text, why, multiple, options: [{ letter, text }], recommended, answer, followUpOf: [n] }].
 * `text` is the question line after `### Q<n>.`; `why` the `Why this is asked:` text or null; `recommended` the
 * first `Recommended:` text or null; `answer` the repository answer, '' when blank. Texts are the file's.
 */
export function parsedQuestions(root, name) {
  const content = readFileSync(join(changeDir(root, name), 'clarifications.md'), 'utf8');
  const parsed = parseClarifications(content, { newPlanning: usesNewPlanning(root, name) });
  const lines = toLines(content);
  const questions = [];
  for (const round of parsed.rounds) {
    for (const q of round.questions) {
      questions.push({
        number: q.n,
        round: q.round,
        text: q.title,
        why: whyText(lines, q),
        multiple: q.title.includes(MULTIPLE),
        options: q.options.map((o) => ({ letter: o.key, text: o.text })),
        recommended: q.recommendations[0]?.text ?? null,
        answer: isBlankAnswer(q.answer) ? '' : q.answer,
        followUpOf: q.followUpOf,
      });
    }
  }
  return questions;
}

/** The `Why this is asked:` text of a question (between its heading and its answer), or null. */
function whyText(lines, q) {
  if (!q.why) return null;
  const end = q.answerLine ?? lines.length + 1;
  for (let i = q.line; i < end - 1 && i < lines.length; i++) {
    const m = lines[i].match(/^Why this is asked:\s*(\S.*?)\s*$/);
    if (m) return m[1];
  }
  return null;
}

const KIT_VERSION = (() => {
  try {
    return JSON.parse(readFileSync(new URL('../kit.json', import.meta.url), 'utf8')).kitVersion ?? null;
  } catch {
    return null;
  }
})();

/** The git branch of the working copy, or null (no git, detached HEAD). Sent for reference only. */
export function gitBranch(root) {
  return new Promise((done) => {
    execFile('git', ['symbolic-ref', '--short', '-q', 'HEAD'], { cwd: root, timeout: 2000, windowsHide: true }, (err, stdout) => {
      const branch = String(stdout ?? '').trim();
      done(err || !branch ? null : branch);
    });
  });
}

/**
 * The questions of a change without a current translation into `language`: [{ number, hash }] in file order, `hash`
 * that of the original (it changes when the text, the why or an option does). Reads local files only.
 */
export function untranslatedQuestions(root, name, language) {
  return untranslated(questionTranslations(root, name, language, parsedQuestions(root, name)));
}

const untranslated = (states) => states.filter((s) => s.translation === null).map(({ number, hash }) => ({ number, hash }));

/**
 * The upload body of a change (POST /api/v1/changes/{change}/upload), its manifest and the numbers of the questions
 * without a translation: { body, manifest, untranslated: [n] }. Without `clientLanguage` the body has no translation
 * field and `untranslated` is [].
 */
export async function buildUpload(root, name, clientLanguage = null) {
  const manifest = changeManifest(root, name);
  const body = {
    branch: await gitBranch(root),
    schema: changeSchema(root, name),
    kitVersion: KIT_VERSION,
    files: manifest.files,
    questions: parsedQuestions(root, name),
  };
  if (!clientLanguage) return { body, manifest, untranslated: [] };
  const states = questionTranslations(root, name, clientLanguage, body.questions);
  body.clientLanguage = clientLanguage;
  body.questions = body.questions.map((q, i) => ({ ...q, translation: states[i].translation }));
  return { body, manifest, untranslated: untranslated(states).map((q) => q.number) };
}

// ---------------------------------------------------------------- the local record

/** The record file of the working copy `root`. Resolved on every call, so TMPDIR set for a process is honoured. */
export function recordPath(root) {
  const abs = canonicalRoot(root);
  const name = basename(abs).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 40) || 'root';
  return join(tmpdir(), RECORD_DIR_NAME, `${name}-${sha256(abs).slice(0, 16)}.json`);
}

/** The record of the working copy; an unreadable or missing record counts as empty. */
export function readRecord(root) {
  let value = null;
  try {
    value = JSON.parse(readFileSync(recordPath(root), 'utf8'));
  } catch {
    value = null;
  }
  const record = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    ...record,
    root: canonicalRoot(root),
    changes: record.changes && typeof record.changes === 'object' ? record.changes : {},
    archive: Array.isArray(record.archive) ? record.archive : [],
    sessions: record.sessions && typeof record.sessions === 'object' ? record.sessions : {},
  };
}

/** Changes the record with `fn(record) → record` (read again just before, written atomically); returns it. */
export function updateRecord(root, fn) {
  const next = fn(readRecord(root));
  const p = recordPath(root);
  mkdirSync(join(tmpdir(), RECORD_DIR_NAME), { recursive: true });
  const tmp = `${p}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify({ ...next, updatedAt: new Date().toISOString() }, null, 2) + '\n');
  renameSync(tmp, p);
  return next;
}

/** True when the files or the client language of a change differ from its last complete upload from this working copy. */
export function differsFromLastUpload(cfg, root, name, { changes } = readRecord(root)) {
  const last = changes[name];
  return (last?.clientLanguage ?? null) !== (cfg.clientLanguage ?? null) || last?.manifest !== changeManifest(root, name).hash;
}

/** The candidates that differ from their last complete upload (differsFromLastUpload). */
export function changedCandidates(cfg, root) {
  const record = readRecord(root);
  return hubCandidates(root).filter((name) => differsFromLastUpload(cfg, root, name, record));
}

/** The warning about an unknown client language, or null. */
const languageWarning = (cfg) => (cfg.unknownLanguage ? clientLanguageWarning(cfg.unknownLanguage, cfg.token) : null);

// ---------------------------------------------------------------- upload

/**
 * Time options of the calls below: `{ deadline, requestMs }`. A hook passes `deadline` (hubDeadline: 10 s in all)
 * and `requestMs` HOOK_REQUEST_MS; a tool or command passes neither (TOOL_REQUEST_MS per request, no total).
 * Returns the nominal timeout of the next request, 0 when the budget is spent.
 */
function nextTimeout({ deadline, requestMs = TOOL_REQUEST_MS } = {}) {
  return deadline ? deadline.timeoutFor(requestMs) : requestMs;
}

/**
 * Uploads one change: the manifest and questions, then the blobs the Hub lacks.
 * Resolves with { change, url, complete, files, sent: [sha256], refused: [path], remaining, clientLanguage,
 * untranslated: [n], languageWarning }:
 *   complete         no blob is missing any more (refused ones aside); only then the record holds the manifest hash
 *                    and the client language
 *   remaining        blobs still to send when the time budget ran out
 *   clientLanguage   the language of the translations, null without one
 *   untranslated     the numbers of the questions without a current translation; [] without a language
 *   languageWarning  the line about an unknown SDD_HUB_CLIENT_LANGUAGE, or null
 * Throws HubChangeError for a change that does not qualify (before any request) and HubError when a request
 * fails, except a blob request cut by the end of the time budget (then complete is false).
 */
export async function uploadToHub(cfg, root, name, opts = {}) {
  checkChange(root, name);
  const clientLanguage = cfg.clientLanguage ?? null;
  const { body, manifest, untranslated: numbers } = await buildUpload(root, name, clientLanguage);
  const timeoutMs = nextTimeout(opts);
  const result = { change: name, url: null, complete: false, files: manifest.files.length, sent: [], refused: [], remaining: 0, clientLanguage, untranslated: numbers, languageWarning: languageWarning(cfg) };
  if (timeoutMs <= 0) {
    result.remaining = manifest.files.length;
    return result;
  }
  const answer = await uploadChange(cfg, name, body, { timeoutMs });
  result.url = typeof answer?.url === 'string' ? answer.url : null;
  const missing = [...new Set(Array.isArray(answer?.missing) ? answer.missing : [])];
  const byHash = new Map(manifest.files.map((f) => [f.sha256, f.path]));
  const before = readRecord(root).changes[name]?.refused ?? {};
  const refused = {};
  const queue = [];
  for (const hash of missing) {
    const path = byHash.get(hash);
    if (!path) continue; // not a file of this upload
    if (before[hash]) refused[hash] = before[hash];
    else queue.push({ hash, path });
  }

  let cut = false;
  for (let i = 0; i < queue.length; i++) {
    const { hash, path } = queue[i];
    const t = nextTimeout(opts);
    if (t <= 0) {
      result.remaining = queue.length - i;
      cut = true;
      break;
    }
    let bytes;
    try {
      bytes = readFileSync(join(changeDir(root, name), ...path.split('/')));
    } catch {
      continue; // deleted since the manifest was built; the next upload lists the folder again
    }
    if (sha256(bytes) !== hash) continue; // changed since the manifest was built; same as above
    try {
      await putBlob(cfg, hash, bytes, { timeoutMs: t });
      result.sent.push(hash);
    } catch (err) {
      if (err instanceof HubError && err.kind === 'too-large') {
        refused[hash] = path;
        continue;
      }
      if (opts.deadline && opts.deadline.expired()) {
        result.remaining = queue.length - i;
        cut = true;
        break;
      }
      throw err;
    }
  }
  result.refused = Object.values(refused).sort();
  result.complete = !cut;
  updateRecord(root, (record) => {
    const entry = { ...(record.changes[name] ?? {}), url: result.url ?? record.changes[name]?.url ?? null, refused };
    if (result.complete) Object.assign(entry, { manifest: manifest.hash, clientLanguage, at: new Date().toISOString() });
    return { ...record, changes: { ...record.changes, [name]: entry } };
  });
  return result;
}

/** HubError kinds after which no further request of the same run can succeed. */
const FATAL = new Set(['unreachable', 'token', 'too-old']);

/**
 * Uploads every candidate whose files or client language differ from its last complete upload (the Stop hook, `hub.mjs upload`
 * without a change). Makes no request when nothing changed. Resolves with
 * { uploaded: [result of uploadToHub], errors: [{ change, error }], skipped: [change], languageWarning } —
 * `skipped` are the changed changes not tried because the time budget ran out or the Hub failed for all of them.
 */
export async function uploadChangedToHub(cfg, root, opts = {}) {
  const out = { uploaded: [], errors: [], skipped: [], languageWarning: languageWarning(cfg) };
  const changed = changedCandidates(cfg, root);
  for (let i = 0; i < changed.length; i++) {
    const name = changed[i];
    if (opts.deadline && opts.deadline.expired()) {
      out.skipped.push(...changed.slice(i));
      break;
    }
    try {
      out.uploaded.push(await uploadToHub(cfg, root, name, opts));
    } catch (error) {
      out.errors.push({ change: name, error });
      if (error instanceof HubError && FATAL.has(error.kind)) {
        out.skipped.push(...changed.slice(i + 1));
        break;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- address and status

/**
 * The developer page address of a change: { change, url, uploaded }. A change the Hub does not know yet (404) is
 * uploaded first (`uploaded: true`).
 */
export async function changeAddress(cfg, root, name, opts = {}) {
  checkChange(root, name);
  try {
    const state = await getChange(cfg, name, { timeoutMs: nextTimeout(opts) });
    if (typeof state?.url === 'string' && state.url) return { change: name, url: state.url, uploaded: false };
  } catch (err) {
    if (!(err instanceof HubError && err.kind === 'not-found')) throw err;
  }
  const result = await uploadToHub(cfg, root, name, opts);
  return { change: name, url: result.url, uploaded: true, upload: result };
}

const numbers = (list) => (Array.isArray(list) ? list.filter((n) => Number.isInteger(n)) : []);

/**
 * The state of a change in the Hub: { change, url, archived, links: [{ label, open, sent, answered }], sent,
 * answered }. `sent` and `answered` in all count each question once, whatever links it was on.
 */
export async function changeStatus(cfg, root, name, opts = {}) {
  checkChange(root, name);
  const state = (await getChange(cfg, name, { timeoutMs: nextTimeout(opts) })) ?? {};
  const links = Array.isArray(state.links) ? state.links : [];
  const sent = new Set();
  const answered = new Set();
  const shown = links.map((l) => {
    const q = numbers(l?.questions);
    const a = numbers(l?.answered);
    q.forEach((n) => sent.add(n));
    a.forEach((n) => answered.add(n));
    return { label: String(l?.label ?? ''), open: l?.open === true, sent: q.length, answered: a.length };
  });
  return { change: name, url: typeof state.url === 'string' ? state.url : null, archived: state.archived === true, links: shown, sent: sent.size, answered: answered.size };
}

// ---------------------------------------------------------------- short texts (commands and tools)

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** One line per refused file. */
export function refusedLines(refused) {
  return refused.map((path) => `${path} is too large for the Hub; the other files were uploaded.`);
}

/** The lines about the client language in an upload result: the untranslated questions, an unknown language. */
const languageLines = ({ clientLanguage, untranslated, languageWarning }) => [untranslatedLine(clientLanguage, untranslated), languageWarning].filter(Boolean);

/** The text of an upload result. Never holds a file's content. */
export function formatUpload(result) {
  const lines = [];
  if (result.complete) lines.push(`Uploaded ${result.change} to the Hub (${plural(result.files, 'file', 'files')}, ${result.sent.length} sent): ${result.url ?? '(no address)'}`);
  else lines.push(`Upload of ${result.change} not finished: ${plural(result.remaining, 'file', 'files')} still to send; the next upload goes on.`);
  lines.push(...refusedLines(result.refused), ...languageLines(result));
  return lines.join('\n');
}

/** The text of the upload of every changed change; the warning about an unknown language comes once, at the end. */
export function formatUploadChanged(out) {
  const lines = [];
  for (const r of out.uploaded) lines.push(formatUpload({ ...r, languageWarning: null }));
  for (const { change, error } of out.errors) lines.push(`${change}: ${error.message}`);
  if (out.skipped.length) lines.push(`Not uploaded this time: ${out.skipped.join(', ')}.`);
  if (!lines.length) lines.push('No change to upload: every change of the Hub is as last uploaded.');
  if (out.languageWarning) lines.push(out.languageWarning);
  return lines.join('\n');
}

export function formatAddress(result) {
  const head = result.uploaded ? `${result.change} was not in the Hub yet: uploaded it.\n` : '';
  const upload = result.upload ? [...refusedLines(result.upload.refused), ...languageLines(result.upload)] : [];
  return [`${head}Hub address of ${result.change}: ${result.url ?? '(no address)'}`, ...upload].join('\n');
}

export function formatStatus(status) {
  const lines = [`${status.change} in the Hub: ${status.url ?? '(no address)'}${status.archived ? ' (archived)' : ''}`];
  if (!status.links.length) {
    lines.push('No links: 0 questions sent, 0 answered');
    return lines.join('\n');
  }
  for (const l of status.links) {
    lines.push(`- link "${l.label}" (${l.open ? 'open' : 'closed'}): ${plural(l.sent, 'question', 'questions')} sent, ${l.answered} answered`);
  }
  lines.push(`In all: ${plural(status.sent, 'question', 'questions')} sent, ${status.answered} answered`);
  return lines.join('\n');
}
