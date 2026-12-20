// The files of one bench feature (spec bench/run "A feature", spec bench/answers "The answers file"). Reads only;
// every problem throws an Error whose message starts with the file's path and names the missing or wrong item, and
// bench.mjs turns it into exit code 1 before any feature runs.
//
//   readFeature(dir)       { id, dir, change, schema, depth, request, answers } of the folder `features/<id>/`:
//                          `feature.md` holds the lines `Change: <name>`, `Schema: lean|clarify`, for clarify
//                          `Depth: low|medium|high` (depth is null for lean), and a non-empty `## Request` section
//                          (its text up to the next `## ` heading, trimmed); `answers` is readAnswers of the
//                          folder's `answers.md`
//   readAnswers(file)      { questions: [entry], chat: [entry], afterPlanning: [entry] } of an answers file; a
//                          missing file gives no entries. An entry is a `### ` heading under `## Questions`,
//                          `## Chat` (chat questions in planning) or `## After planning` (chat questions after
//                          planning):
//                            { heading, words, answer: { words } | { text } }
//                          `words` are the heading's comma-separated match words; `Answer: <words>` gives the
//                          comma-separated answer words, `Answer text: <text>` the free text. The first such line of
//                          an entry counts; other lines are ignored. An entry with neither line, or with no match
//                          words, is an error that names the entry heading. Entries under other sections are ignored.
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const SCHEMAS = ['lean', 'clarify'];
const DEPTHS = ['low', 'medium', 'high'];

/** Comma-separated words of a line: trimmed, empty ones dropped. */
export const splitWords = (text) => text.split(',').map((w) => w.trim()).filter(Boolean);

/** The value of the first line `<key>: <value>` of a text, or null. */
function field(text, key) {
  const m = text.match(new RegExp(`^${key}:[ \\t]*(.*?)[ \\t]*$`, 'm'));
  return m ? m[1] : null;
}

/** The text of the `## Request` section up to the next `## ` heading, trimmed, or ''. */
function requestOf(lines) {
  const start = lines.findIndex((l) => /^## Request\s*$/.test(l));
  if (start < 0) return '';
  const out = [];
  for (const line of lines.slice(start + 1)) {
    if (/^## /.test(line)) break;
    out.push(line);
  }
  return out.join('\n').trim();
}

export function readFeature(dir) {
  const file = join(dir, 'feature.md');
  const fail = (what) => {
    throw new Error(`${file}: ${what}`);
  };
  if (!existsSync(file)) fail('missing file');
  const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const change = field(text, 'Change');
  if (!change) fail('missing "Change:" line');
  const schema = field(text, 'Schema');
  if (!schema) fail('missing "Schema:" line');
  if (!SCHEMAS.includes(schema)) fail(`"Schema:" must be lean or clarify, not "${schema}"`);
  let depth = null;
  if (schema === 'clarify') {
    depth = field(text, 'Depth');
    if (!depth) fail('missing "Depth:" line');
    if (!DEPTHS.includes(depth)) fail(`"Depth:" must be low, medium or high, not "${depth}"`);
  }
  const request = requestOf(text.split('\n'));
  if (!request) fail('missing "## Request" section');
  const answers = readAnswers(join(dir, 'answers.md'));
  return { id: basename(resolve(dir)), dir, change, schema, depth, request, answers };
}

export function readAnswers(file) {
  const answers = { questions: [], chat: [], afterPlanning: [] };
  if (!existsSync(file)) return answers;
  const lines = readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('\n');
  const fail = (heading, what) => {
    throw new Error(`${file}: entry "### ${heading}" ${what}`);
  };
  let section = null; // 'questions', 'chat', 'afterPlanning' or null for any other section
  let entry = null;
  const close = () => {
    if (!entry) return;
    if (!entry.answer) fail(entry.heading, 'has no "Answer:" or "Answer text:" line');
    if (section) answers[section].push(entry);
    entry = null;
  };
  for (const line of lines) {
    const h2 = line.match(/^## (.*?)\s*$/);
    if (h2) {
      close();
      section = { questions: 'questions', chat: 'chat', 'after planning': 'afterPlanning' }[h2[1].toLowerCase()] ?? null;
      continue;
    }
    const h3 = line.match(/^### (.*?)\s*$/);
    if (h3) {
      close();
      entry = { heading: h3[1], words: splitWords(h3[1]), answer: null };
      if (!entry.words.length) fail(entry.heading, 'has no match words');
      continue;
    }
    if (!entry || entry.answer) continue;
    const text = line.match(/^Answer text:\s*(.*?)\s*$/);
    if (text) {
      if (!text[1]) fail(entry.heading, 'has an empty "Answer text:" line');
      entry.answer = { text: text[1] };
      continue;
    }
    const words = line.match(/^Answer:\s*(.*?)\s*$/);
    if (words) {
      const list = splitWords(words[1]);
      if (!list.length) fail(entry.heading, 'has an empty "Answer:" line');
      entry.answer = { words: list };
    }
  }
  close();
  return answers;
}
