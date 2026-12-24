// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// The translations of a change's questions into the client's language (SDD_HUB_CLIENT_LANGUAGE, lib/hub-client.mjs).
//
// They live in the change, one file per language, `openspec/changes/<change>/translations/<lang>.json`:
//   { "language": "az", "questions": { "3": { "source": "<sha256>", "text": "...", "why": "..." | null,
//     "options": [{ "letter": "A", "text": "..." }] } } }
// `source` is the hash of the original the translation was made from: text, why and options as parsed (originalHash),
// not the answer or the recommendation. An entry whose hash is not that of the question now in clarifications.md is
// stale; a stale or malformed entry counts as untranslated and is never sent.
//
// saveTranslations checks and saves a list of translations by question number, all or nothing: the tool hub_translate
// and the command `hub.mjs translate`. Its errors (HubTranslateError) name question numbers, option letters and field
// names only, never a text of the original or of the input. The file is replaced by a rename; the temporary file is
// written beside the changes, not in the change, whose whole folder is uploaded. A symbolic link in the place of the
// file or its folder is not followed.
//
// The functions take the questions as lib/hub-sync.mjs parses them (parsedQuestions). This module does not import
// hub-sync.mjs, which imports it. It makes no request.
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { changeDir } from './project.mjs';
import { CLIENT_LANGUAGES, clientLanguageWarning } from './hub-client.mjs';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const hasText = (v) => typeof v === 'string' && v.trim() !== '';

/** What the tool and the command take as the list of translations. */
export const TRANSLATIONS_SHAPE = 'a non-empty list of {question, text, why, options}';

/**
 * An error of a save, which then wrote nothing. Kinds: `no-language` (none or an unknown one set), `translations`
 * (wrong translations), `file` (the translations file cannot be read or written).
 */
export class HubTranslateError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = 'HubTranslateError';
    this.kind = kind;
  }
}

/** The translations file of a language, relative to the change folder. */
export const translationsFile = (language) => `translations/${language}.json`;

/** The path of the translations file of a change. */
export const translationsPath = (root, change, language) => join(changeDir(root, change), 'translations', `${language}.json`);

/** The hash of an original question: SHA-256 over its text, why and options (letters and texts, in order). */
export function originalHash(question) {
  const original = [question.text, question.why, question.options.map((o) => [o.letter, o.text])];
  return createHash('sha256').update(JSON.stringify(original)).digest('hex');
}

/** A translated text without the mark `(select all that apply)`: the Hub reads `multiple` of the question. */
export const withoutMark = (text) => text.replace(/\s*\(select all that apply\)/gi, '').trim();

/**
 * The translations file of a change: { state, questions }.
 *   state      `missing` (no file), `ok`, or `unreadable` (not readable, a symbolic link or in one, not JSON, or
 *              not a translations file of this language)
 *   questions  the entries by question number as written, not checked; {} unless `ok`
 */
export function readTranslations(root, change, language) {
  const path = translationsPath(root, change, language);
  let value;
  try {
    if ([dirname(path), path].some((p) => lstatSync(p).isSymbolicLink())) return { state: 'unreadable', questions: {} };
    value = JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    return { state: err?.code === 'ENOENT' ? 'missing' : 'unreadable', questions: {} };
  }
  if (!isObject(value) || value.language !== language || !isObject(value.questions)) return { state: 'unreadable', questions: {} };
  return { state: 'ok', questions: value.questions };
}

/** The translation an entry holds for `question`, as the upload carries it, or null when it is stale or malformed. */
function currentTranslation(question, entry) {
  if (!isObject(entry) || entry.source !== originalHash(question) || !hasText(entry.text)) return null;
  const text = withoutMark(entry.text);
  if (!text) return null;
  if (question.why === null ? entry.why !== null : !hasText(entry.why)) return null;
  if (!Array.isArray(entry.options) || entry.options.length !== question.options.length) return null;
  if (!entry.options.every((o, i) => isObject(o) && o.letter === question.options[i].letter && hasText(o.text))) return null;
  return { text, why: entry.why, options: entry.options.map((o) => ({ letter: o.letter, text: o.text })) };
}

/**
 * The state of each question in `language`, in the order given: [{ number, hash, translation }]; `hash` is that of
 * the original, `translation` is { text, why, options } or null (untranslated). A missing or unreadable file counts
 * as no translations.
 */
export function questionTranslations(root, change, language, questions) {
  const entries = readTranslations(root, change, language).questions;
  return questions.map((q) => ({ number: q.number, hash: originalHash(q), translation: currentTranslation(q, entries[q.number]) }));
}

/** The line about untranslated questions in a result, by number only; '' when there are none. */
export function untranslatedLine(language, numbers) {
  if (!numbers.length) return '';
  const them = numbers.length === 1 ? 'it' : 'them';
  return `Without an ${language} translation: ${numbers.map((n) => `Q${n}`).join(', ')}. Translate ${them} with hub_translate.`;
}

// ---------------------------------------------------------------- save

/** A text on one line, as the originals are: line breaks and the spaces around them become one space. */
const oneLine = (text) =>
  text
    .split(/[\n\r\v\f\u0085\u2028\u2029]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');

/** A translated text as it is saved, or '' for anything but a text. */
const cleanText = (value) => (typeof value === 'string' ? withoutMark(oneLine(value)) : '');
const cleanWhy = (value) => (typeof value === 'string' ? oneLine(value) : '');

/**
 * Checks the options of a translation against the original's: { options, errors }, `options` in the original's order.
 * A letter of the input is shown only when it is one Latin letter; the others are counted.
 */
function checkOptions(question, given) {
  if (given !== undefined && given !== null && !Array.isArray(given)) return { options: [], errors: ['`options` is not a list'] };
  const letters = question.options.map((o) => o.letter);
  const list = given ?? [];
  if (!letters.length) return { options: [], errors: list.length ? ['options must be left out, the original has none'] : [] };

  const texts = new Map();
  const repeated = new Set();
  let invalid = 0;
  for (const o of list) {
    const letter = isObject(o) ? o.letter : null;
    if (typeof letter !== 'string' || !/^[A-Za-z]$/.test(letter)) invalid++;
    else if (texts.has(letter)) repeated.add(letter);
    else texts.set(letter, cleanText(o.text));
  }
  const missing = letters.filter((l) => !texts.has(l));
  const extra = [...texts.keys()].filter((l) => !letters.includes(l));
  const wrong = [];
  if (missing.length) wrong.push(`missing: ${missing.join(', ')}`);
  if (extra.length) wrong.push(`not in the original: ${extra.join(', ')}`);
  if (repeated.size) wrong.push(`repeated: ${[...repeated].join(', ')}`);
  if (invalid) wrong.push(`${invalid} ${invalid === 1 ? 'option' : 'options'} without a valid letter`);
  const errors = wrong.length ? [`the option letters must be ${letters.join(', ')} (${wrong.join('; ')})`] : [];
  for (const l of letters) if (texts.get(l) === '') errors.push(`option ${l} has no text`);
  return { options: letters.map((letter) => ({ letter, text: texts.get(letter) })), errors };
}

/**
 * Checks a list of translations against the parsed questions: { entries, errors }. `entries` are the entries of the
 * translations file by question number, `errors` one line per error of any item, without a text of the input.
 */
function checkTranslations(questions, list) {
  const entries = {};
  const errors = [];
  const times = new Map();
  list.forEach((item, i) => {
    if (!isObject(item)) return errors.push(`item ${i + 1}: not an object`);
    const n = item.question;
    if (!Number.isSafeInteger(n) || n <= 0) return errors.push(`item ${i + 1}: \`question\` is not a question number`);
    times.set(n, (times.get(n) ?? 0) + 1);
    const question = questions.find((q) => q.number === n);
    if (!question) return errors.push(`Q${n}: not found in clarifications.md`);
    const text = cleanText(item.text);
    const why = question.why === null ? null : cleanWhy(item.why);
    const { options, errors: optionErrors } = checkOptions(question, item.options);
    if (!text) errors.push(`Q${n}: \`text\` is empty`);
    if (why === '') errors.push(`Q${n}: \`why\` is missing, the original has one`);
    errors.push(...optionErrors.map((e) => `Q${n}: ${e}`));
    entries[n] = { source: originalHash(question), text, why, options };
  });
  for (const [n, count] of times) if (count > 1) errors.push(`Q${n}: given ${count} times`);
  return { entries, errors: [...new Set(errors)] };
}

/** Replaces the translations file of a change in one step; throws HubTranslateError when it cannot be written. */
function writeTranslations(root, change, language, questions) {
  const path = translationsPath(root, change, language);
  const tmp = join(root, 'openspec', `.sdd-kit-translations-${randomUUID()}.tmp`);
  try {
    writeFileSync(tmp, JSON.stringify({ language, questions }, null, 2) + '\n', { flag: 'wx' });
    mkdirSync(dirname(path), { recursive: true });
    renameSync(tmp, path);
  } catch (err) {
    throw new HubTranslateError('file', `${translationsFile(language)} of ${change} cannot be written (${err?.code ?? 'error'}); no translation saved`);
  } finally {
    rmSync(tmp, { force: true });
  }
}

/**
 * Checks and saves translations for the language of `cfg` (hubConfig), all or nothing.
 * @param {object[]} questions  the parsed questions of the change (parsedQuestions of lib/hub-sync.mjs)
 * @param {unknown} list  [{ question, text, why, options: [{ letter, text }] }]; options in any order, `why` ignored
 *   when the original has none, `options` absent or [] for a question without options
 * @returns {{ change, language, file, saved: number[], untranslated: number[] }} `file` relative to the change folder
 * Throws HubTranslateError and writes nothing on any error. Saved translations of other questions are kept as they are.
 */
export function saveTranslations(cfg, root, change, questions, list) {
  const language = cfg.clientLanguage;
  if (!language) {
    const reason = cfg.unknownLanguage ? clientLanguageWarning(cfg.unknownLanguage, cfg.token) : `SDD_HUB_CLIENT_LANGUAGE is not set (allowed: ${CLIENT_LANGUAGES.join(', ')})`;
    throw new HubTranslateError('no-language', `${reason}; no translation saved`);
  }
  if (!Array.isArray(list) || !list.length) throw new HubTranslateError('translations', `the translations must be ${TRANSLATIONS_SHAPE}; no translation saved`);
  const { entries, errors } = checkTranslations(questions, list);
  if (errors.length) throw new HubTranslateError('translations', [`No translation saved for ${change}:`, ...errors.map((e) => `- ${e}`)].join('\n'));
  const old = readTranslations(root, change, language);
  if (old.state === 'unreadable') {
    throw new HubTranslateError('file', `${translationsFile(language)} of ${change} cannot be read as a translations file; repair or delete it. No translation saved`);
  }
  writeTranslations(root, change, language, { ...old.questions, ...entries });
  const untranslated = questionTranslations(root, change, language, questions).filter((q) => q.translation === null);
  return { change, language, file: translationsFile(language), saved: Object.keys(entries).map(Number), untranslated: untranslated.map((q) => q.number) };
}

/** The text of a save: question numbers only. */
export function formatTranslate({ change, language, saved, untranslated }) {
  const head = `Saved the ${language} ${saved.length === 1 ? 'translation' : 'translations'} of ${change}: ${saved.map((n) => `Q${n}`).join(', ')}.`;
  return [head, untranslatedLine(language, untranslated)].filter(Boolean).join('\n');
}
