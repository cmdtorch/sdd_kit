// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// Client answers from the Hub into clarifications.md (openspec/changes/hub-client-answers, design §6). The requests
// are lib/hub-client.mjs, the upload after a pull lib/hub-sync.mjs; bin/hub.mjs (pull, settle, pending), the Hub
// hooks and the MCP server call this module. The file is parsed by lib/clarifications.mjs, both round formats.
//
// pullAnswers takes the unpulled client answers of one change and judges each question, in this order:
//   1. the question is not in the file                                   → missing
//   2. several client answers for the question                           → conflict (several-answers)
//   3. its question line or an option line differs from what the client
//      answered (spaces at the ends ignored; `Why this is asked:` and
//      `Recommended:` lines do not count)                                → conflict (text-changed), both texts
//   4. a letter that is not an option, or several letters on a question
//      without `(select all that apply)`                                 → invalid
//   5. the value in the kit's answer syntax (formatClientAnswer): letters joined by `, `, `X — <other>`,
//      ` — <note>`, line breaks as spaces, then ` (client)`
//   6. three-way rule, comparing without spaces at the ends and a trailing ` (client)` (comparable): a blank
//      repository answer or one equal to `synced` is replaced → written; one equal to the client value stays →
//      unchanged; any other stays → conflict (answers-differ) with both values.
// A write replaces the `[Answer]:` line and its continuation lines with one line. On a change that keeps the summary
// confirmation (clarify family, not under the new planning rules) a write that changes a non-blank answer in a round
// confirmed with `Looks correct` blanks that summary's `[Answer]:`. The written and unchanged questions are marked
// pulled in one request with `synced` = the value now in the file; the others stay unpulled. A pull that changed the
// file ends with an upload of the change. settleAnswer settles one question the pull did not write, on the
// developer's decision: keep the repository answer (marked pulled, file unchanged) or take the client's (steps 4–5,
// written without the three-way check).
//
// The questions a pull did not write are kept in the local upload record (lib/hub-sync.mjs) of the working copy,
// `changes.<change>.unsettled` = { "<n>": { answerIds: [...], reason, at } }, until a pull or settle writes, keeps or
// settles them; the new-answers hook reads it to announce such a question once per session. Results hold answer
// values and, for a changed question, its texts; never a file's content. The file is written through the file
// system, so answers-gate and artifact-feedback do not see the write; answers-lock.json catches a changed answer at
// the next artifact write.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseClarifications, isBlankAnswer, roundStatus } from './clarifications.mjs';
import { fenceMask, stripComments, toLines } from './markdown.mjs';
import { changeDir, changeSchema, isClarifyFamily, listChanges, usesNewPlanning } from './project.mjs';
import { HubError, TOOL_REQUEST_MS, changeAnswers, markPulled, pendingAnswers } from './hub-client.mjs';
import { HubChangeError, changeManifest, checkChange, readRecord, updateRecord, uploadToHub } from './hub-sync.mjs';

export const CLIENT_MARK = ' (client)';
export const KEEP = ['repository', 'client'];
const MULTIPLE = '(select all that apply)';
const ANSWER = /^(\s*\[Answer\]:)(.*)$/;
const RECOMMENDED = /^\s*Recommended:/;

/** Time options as in lib/hub-sync.mjs: `{ deadline, requestMs }`; the nominal timeout of the next request. */
function nextTimeout({ deadline, requestMs = TOOL_REQUEST_MS } = {}) {
  return deadline ? deadline.timeoutFor(requestMs) : requestMs;
}

// ---------------------------------------------------------------- values

const oneLine = (text) => String(text ?? '').replace(/\s*[\r\n]+\s*/g, ' ').trim();

/** The letters of a client choice, upper-case, without blanks. */
const choiceLetters = (choice) => (Array.isArray(choice?.letters) ? choice.letters.map((l) => String(l).trim().toUpperCase()).filter(Boolean) : []);

/**
 * A client choice in the kit's answer syntax, with the client mark: `B (client)`, `A, C (client)`,
 * `X — <other> (client)`, `B — <note> (client)`. Line breaks of the client's texts become spaces.
 */
export function formatClientAnswer(choice) {
  const letters = choiceLetters(choice);
  let value = letters.join(', ');
  const other = oneLine(choice?.other);
  const note = oneLine(choice?.note);
  if (other && letters.includes('X')) value += ` — ${other}`;
  if (note) value += ` — ${note}`;
  return `${value}${CLIENT_MARK}`;
}

/** An answer as the three-way rule compares it: spaces at the ends and a trailing ` (client)` ignored. */
export function comparable(value) {
  return String(value ?? '').trim().replace(/\s*\(client\)$/, '').trim();
}

/** The repository answer of a parsed question: '' when blank. */
const repositoryAnswer = (q) => (q && !isBlankAnswer(q.answer) ? q.answer.trim() : '');

/** Why a choice is not valid for the parsed question, or null. */
function invalidReason(q, choice) {
  if (q.answerLine === null) return `Q${q.n} has no [Answer]: tag in clarifications.md`;
  const letters = choiceLetters(choice);
  const keys = new Set(q.options.map((o) => o.key));
  if (!letters.length) return 'the client answer has no option';
  const bad = letters.filter((l) => !keys.has(l));
  if (bad.length) return `${bad.join(', ')} ${bad.length === 1 ? 'is not an option' : 'are not options'} of Q${q.n}`;
  if (letters.length > 1 && !q.title.includes(MULTIPLE)) return `Q${q.n} takes one option, the client gave ${letters.join(', ')}`;
  return null;
}

/** The question line and option lines of a parsed question, as the Hub sends `asked`. */
const currentText = (q) => ({ text: q.title, options: q.options.map((o) => ({ letter: o.key, text: o.text })) });

/** True when the file's question line or option lines differ from what the client answered (ends trimmed). */
function textChanged(q, asked) {
  if (!asked || typeof asked !== 'object') return false;
  const t = (s) => String(s ?? '').trim();
  if (t(asked.text) !== t(q.title)) return true;
  const was = Array.isArray(asked.options) ? asked.options : [];
  if (was.length !== q.options.length) return true;
  return was.some((o, i) => t(o?.letter) !== q.options[i].key || t(o?.text) !== t(q.options[i].text));
}

// ---------------------------------------------------------------- the file

function readClarifications(root, change) {
  const path = join(changeDir(root, change), 'clarifications.md');
  const raw = readFileSync(path, 'utf8');
  return { path, raw, parsed: parseClarifications(raw, { newPlanning: usesNewPlanning(root, change) }) };
}

/**
 * The 0-based lines an `[Answer]:` tag at 1-based line `answerLine` spans: its own line and, when it is empty, the
 * continuation lines the parser reads as its answer (up to a blank line or a heading; under the new rules also a
 * `Recommended:` line). Same rule as readAnswer of lib/clarifications.mjs.
 */
function answerSpan(lines, answerLine, newPlanning) {
  const start = answerLine - 1;
  let end = start;
  const m = lines[start].match(ANSWER);
  if (m && !m[2].trim()) {
    for (let j = start + 1; j < lines.length; j++) {
      const t = lines[j].trim();
      if (!t || /^#{1,6}\s/.test(t)) break;
      if (newPlanning && RECOMMENDED.test(t)) break;
      end = j;
    }
  }
  return { start, end };
}

/**
 * Writes answers into the file text: `writes` = [{ line, value }] (1-based answer lines; '' leaves the tag blank).
 * Line endings and a byte-order mark are kept. Returns the new text.
 */
function applyWrites(raw, writes, newPlanning) {
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const bom = raw.startsWith('﻿') ? '﻿' : '';
  const original = toLines(raw);
  const fences = fenceMask(original);
  const visible = stripComments(original, fences).map((l, i) => (fences[i] ? '' : l));
  const lines = [...original];
  for (const w of [...writes].sort((a, b) => b.line - a.line)) {
    const { start, end } = answerSpan(visible, w.line, newPlanning);
    const tag = lines[start].match(ANSWER)?.[1] ?? '[Answer]:';
    lines.splice(start, end - start + 1, w.value ? `${tag} ${w.value}` : tag);
  }
  return bom + lines.join(eol);
}

/** True when the change keeps the summary confirmation of a round (clarify family, earlier planning rules). */
function keepsConfirmation(root, change) {
  return isClarifyFamily(changeSchema(root, change)) && !usesNewPlanning(root, change);
}

/**
 * Writes `values` ([{ q, value }]) into clarifications.md and resets the summary answer of a confirmed round where a
 * non-blank answer changes (keepsConfirmation). Returns the rounds whose confirmation was reset.
 */
function writeAnswers(root, change, file, values) {
  if (!values.length) return [];
  const writes = values.map(({ q, value }) => ({ line: q.answerLine, value }));
  const reset = [];
  if (keepsConfirmation(root, change)) {
    for (const round of file.parsed.rounds) {
      const status = roundStatus(file.parsed, round.name);
      if (status.summaryAnswer !== 'Looks correct') continue;
      const changes = values.some(({ q, value }) => q.round === round.name && repositoryAnswer(q) && comparable(q.answer) !== comparable(value));
      if (!changes) continue;
      writes.push({ line: round.summary.answerLine, value: '' });
      reset.push(round.name);
    }
  }
  writeFileSync(file.path, applyWrites(file.raw, writes, file.parsed.newPlanning));
  return reset;
}

// ---------------------------------------------------------------- the record of unsettled questions

/**
 * Records the questions not written (`notWritten` [{ question, answerIds, reason }]) and forgets `settled` [n]. `at`
 * is when a pull last reported the question, so the new-answers hook leaves it out for the session of that pull.
 */
function recordUnsettled(root, change, notWritten, settled) {
  const before = readRecord(root).changes[change]?.unsettled ?? {};
  if (!notWritten.length && !settled.some((n) => before[n])) return;
  const at = new Date().toISOString();
  updateRecord(root, (record) => {
    const entry = { ...(record.changes[change] ?? {}) };
    const unsettled = { ...(entry.unsettled ?? {}) };
    for (const n of settled) delete unsettled[n];
    for (const u of notWritten) unsettled[u.question] = { answerIds: u.answerIds, reason: u.reason, at };
    entry.unsettled = unsettled;
    return { ...record, changes: { ...record.changes, [change]: entry } };
  });
}

/** The questions of a change the last pull did not write: { "<n>": { answerIds, reason, at } } (the hooks read it). */
export function unsettledQuestions(root, change) {
  return readRecord(root).changes[change]?.unsettled ?? {};
}

// ---------------------------------------------------------------- pull

/** The unpulled client answers of a change, grouped by question number (in the Hub's order). */
async function answersByQuestion(cfg, change, opts) {
  const answer = await changeAnswers(cfg, change, { timeoutMs: nextTimeout(opts) });
  const list = Array.isArray(answer?.answers) ? answer.answers.filter((a) => a && Number.isInteger(a.question)) : [];
  const byQuestion = new Map();
  for (const a of list) {
    if (!byQuestion.has(a.question)) byQuestion.set(a.question, []);
    byQuestion.get(a.question).push(a);
  }
  return byQuestion;
}

/** Marks items pulled; a failure after the file was written names what was kept. */
async function markItems(cfg, change, items, opts, wrote) {
  if (!items.length) return;
  try {
    await markPulled(cfg, change, items, { timeoutMs: nextTimeout(opts) });
  } catch (err) {
    if (!(err instanceof HubError) || !wrote) throw err;
    throw new HubError(err.kind, `${err.message}; the answers written into clarifications.md stay, and the next pull marks them as pulled`, err);
  }
}

/** Uploads the change after the pull when its files differ from its last upload; an error is reported, not thrown. */
async function uploadAfter(cfg, root, change, opts) {
  if (readRecord(root).changes[change]?.manifest === changeManifest(root, change).hash) return { upload: null, uploadError: null };
  try {
    return { upload: await uploadToHub(cfg, root, change, opts), uploadError: null };
  } catch (err) {
    if (err instanceof HubError) return { upload: null, uploadError: err.message };
    throw err;
  }
}

/**
 * Pulls the client answers of one change into its clarifications.md. Resolves with
 * { change, total, written: [{ question, value }], unchanged: [{ question, value }],
 *   conflicts: [{ question, reason, repository, client, synced?, answers?, asked?, current? }],
 *   invalid: [{ question, client, reason }], missing: [{ question, client }], resetRounds: [round],
 *   upload, uploadError }
 * where a conflict's `reason` is `answers-differ` (repository, client, synced), `several-answers` (answers: the
 * client values) or `text-changed` (asked: what the client answered, current: the file's question; client).
 * Throws HubChangeError for a change that does not qualify (before any request) and HubError when a request fails;
 * nothing is written when the answers cannot be read.
 */
export async function pullAnswers(cfg, root, change, opts = {}) {
  checkChange(root, change);
  const byQuestion = await answersByQuestion(cfg, change, opts);
  const file = readClarifications(root, change);
  const result = { change, total: 0, written: [], unchanged: [], conflicts: [], invalid: [], missing: [], resetRounds: [], upload: null, uploadError: null };
  const values = [];
  const items = [];
  const notWritten = [];
  const settled = [];

  for (const [n, answers] of byQuestion) {
    result.total += answers.length;
    const q = file.parsed.questions.get(n);
    const ids = answers.map((a) => String(a.answerId));
    const skip = (reason) => notWritten.push({ question: n, answerIds: ids, reason });
    if (!q) {
      result.missing.push({ question: n, client: formatClientAnswer(answers[0].choice) });
      skip('missing');
      continue;
    }
    const repository = repositoryAnswer(q);
    if (answers.length > 1) {
      result.conflicts.push({ question: n, reason: 'several-answers', repository, answers: answers.map((a) => formatClientAnswer(a.choice)) });
      skip('several-answers');
      continue;
    }
    const [a] = answers;
    const client = formatClientAnswer(a.choice);
    if (textChanged(q, a.asked)) {
      result.conflicts.push({ question: n, reason: 'text-changed', repository, client, asked: { text: String(a.asked.text ?? ''), options: Array.isArray(a.asked.options) ? a.asked.options : [] }, current: currentText(q) });
      skip('text-changed');
      continue;
    }
    const invalid = invalidReason(q, a.choice);
    if (invalid) {
      result.invalid.push({ question: n, client: choiceLetters(a.choice).join(', ') || '(none)', reason: invalid });
      skip('invalid');
      continue;
    }
    const synced = typeof a.synced === 'string' ? a.synced : '';
    if (!repository || comparable(repository) === comparable(synced)) {
      values.push({ q, value: client });
      result.written.push({ question: n, value: client });
      items.push({ question: n, answerId: a.answerId, synced: client });
      settled.push(n);
    } else if (comparable(repository) === comparable(client)) {
      result.unchanged.push({ question: n, value: repository });
      items.push({ question: n, answerId: a.answerId, synced: repository });
      settled.push(n);
    } else {
      result.conflicts.push({ question: n, reason: 'answers-differ', repository, client, synced });
      skip('answers-differ');
    }
  }

  result.resetRounds = writeAnswers(root, change, file, values);
  await markItems(cfg, change, items, opts, values.length > 0);
  recordUnsettled(root, change, notWritten, settled);
  if (values.length) Object.assign(result, await uploadAfter(cfg, root, change, opts));
  return result;
}

// ---------------------------------------------------------------- settle

/**
 * Settles one question the pull did not write, on the developer's decision `keep`:
 *   repository  marks its client answers pulled with `synced` = the repository answer ('' when blank or the question
 *               is gone); the file is unchanged
 *   client      writes the client answer as a pull does (steps 4–5, no three-way check) and marks it pulled; refused
 *               for a question missing from the file, several client answers or an invalid one
 * Resolves with { change, question, kept, value, written, resetRounds, upload, uploadError }. Throws HubChangeError
 * (`usage`, `no-answer`, `not-settleable`) before any write, and HubError when a request fails.
 */
export async function settleAnswer(cfg, root, change, { question, keep } = {}, opts = {}) {
  checkChange(root, change);
  const n = Number(question);
  if (!Number.isInteger(n) || n <= 0) throw new HubChangeError('usage', 'the question is a number, e.g. --question 3');
  if (!KEEP.includes(keep)) throw new HubChangeError('usage', 'keep is repository or client (--keep repository|client)');
  const answers = (await answersByQuestion(cfg, change, opts)).get(n) ?? [];
  if (!answers.length) throw new HubChangeError('no-answer', `Q${n} of ${change} has no unpulled client answer in the Hub`);
  const file = readClarifications(root, change);
  const q = file.parsed.questions.get(n);
  const result = { change, question: n, kept: keep, value: '', written: false, resetRounds: [], upload: null, uploadError: null };

  if (keep === 'repository') {
    result.value = repositoryAnswer(q);
    await markItems(cfg, change, answers.map((a) => ({ question: n, answerId: a.answerId, synced: result.value })), opts, false);
    recordUnsettled(root, change, [], [n]);
    return result;
  }

  if (!q) throw new HubChangeError('not-settleable', `Q${n} is missing from clarifications.md of ${change}: only keeping the repository answer settles it`);
  if (answers.length > 1) throw new HubChangeError('not-settleable', `Q${n} of ${change} has several client answers (${answers.map((a) => formatClientAnswer(a.choice)).join('; ')}): only keeping the repository answer settles it`);
  const [a] = answers;
  const invalid = invalidReason(q, a.choice);
  if (invalid) throw new HubChangeError('not-settleable', `${invalid}: only keeping the repository answer settles Q${n}`);
  result.value = formatClientAnswer(a.choice);
  result.written = true;
  result.resetRounds = writeAnswers(root, change, file, [{ q, value: result.value }]);
  await markItems(cfg, change, [{ question: n, answerId: a.answerId, synced: result.value }], opts, true);
  recordUnsettled(root, change, [], [n]);
  Object.assign(result, await uploadAfter(cfg, root, change, opts));
  return result;
}

// ---------------------------------------------------------------- pending

/**
 * The project's unpulled client answers of the changes active in this working copy:
 * { changes: [{ change, questions: [{ number, answerId }] }], elsewhere: [change] } — `elsewhere` are the changes
 * the Hub lists that have no active folder here (archived, or on another branch).
 */
export async function pendingChanges(cfg, root, opts = {}) {
  const answer = await pendingAnswers(cfg, { timeoutMs: nextTimeout(opts) });
  const active = new Set(listChanges(root));
  const out = { changes: [], elsewhere: [] };
  for (const c of Array.isArray(answer?.changes) ? answer.changes : []) {
    if (typeof c?.change !== 'string') continue;
    const questions = (Array.isArray(c.questions) ? c.questions : []).filter((q) => Number.isInteger(q?.number)).map((q) => ({ number: q.number, answerId: String(q.answerId ?? '') }));
    if (!questions.length) continue;
    if (active.has(c.change)) out.changes.push({ change: c.change, questions });
    else out.elsewhere.push(c.change);
  }
  return out;
}

// ---------------------------------------------------------------- short texts (commands and tools)

const settleHint = (change, n) => `settle: hub.mjs settle --change ${change} --question ${n} --keep repository|client (the developer decides)`;
const optionsText = (options) => options.map((o) => `${o.letter}. ${o.text}`).join(' | ');
const shown = (value) => value || '(blank)';

/** The text of a pull result: answer values and, for a changed question, its texts; never a file's content. */
export function formatPull(result) {
  const { change } = result;
  if (!result.total) return `No new client answers for ${change}.`;
  const lines = [`Client answers of ${change}:`];
  for (const w of result.written) lines.push(`- Written: Q${w.question} = ${w.value}`);
  for (const u of result.unchanged) lines.push(`- Unchanged: Q${u.question} already holds the client's choice (${u.value}); marked as pulled`);
  for (const c of result.conflicts) {
    if (c.reason === 'several-answers') {
      lines.push(`- Conflict Q${c.question}: several client answers (${c.answers.join('; ')}); nothing written; repository: ${shown(c.repository)}`);
    } else if (c.reason === 'text-changed') {
      lines.push(`- Conflict Q${c.question}: the question changed after the client answered; client: ${c.client}`);
      lines.push(`    asked: ${c.asked.text} — ${optionsText(c.asked.options)}`);
      lines.push(`    now:   ${c.current.text} — ${optionsText(c.current.options)}`);
    } else {
      lines.push(`- Conflict Q${c.question}: repository: ${shown(c.repository)}; client: ${c.client}`);
    }
    lines.push(`    ${settleHint(change, c.question)}`);
  }
  for (const i of result.invalid) lines.push(`- Invalid Q${i.question}: ${i.reason}; not written`, `    ${settleHint(change, i.question)}`);
  for (const m of result.missing) lines.push(`- Missing Q${m.question}: missing from clarifications.md (client: ${m.client}); not written`, `    ${settleHint(change, m.question)}`);
  if (result.resetRounds.length) lines.push(`Summary confirmation reset (a confirmed answer changed): ${result.resetRounds.join(', ')} round.`);
  if (result.uploadError) lines.push(`The upload after the pull failed: ${result.uploadError}`);
  return lines.join('\n');
}

export function formatSettle(result) {
  const head = result.kept === 'repository'
    ? `Q${result.question} of ${result.change}: kept the repository answer (${shown(result.value)}); the Hub records the client answer as pulled.`
    : `Q${result.question} of ${result.change}: wrote the client answer ${result.value}.`;
  const lines = [head];
  if (result.resetRounds.length) lines.push(`Summary confirmation reset (a confirmed answer changed): ${result.resetRounds.join(', ')} round.`);
  if (result.uploadError) lines.push(`The upload after the settle failed: ${result.uploadError}`);
  return lines.join('\n');
}

export function formatPending(pending) {
  if (!pending.changes.length) return 'No unpulled client answers.';
  return ['Unpulled client answers:', ...pending.changes.map((c) => `- ${c.change}: ${c.questions.map((q) => `Q${q.number}`).join(', ')}`)].join('\n');
}
