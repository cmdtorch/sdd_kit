// Answering the kit's questions in place of the developer (spec bench/answers). Pure functions over texts and the
// entries of feature.mjs readAnswers; the caller writes the new text and the log lines (into run.log).
//
//   answerQuestions(text, entries)   { text, log } for the text of a clarifications.md and the `## Questions`
//                                    entries: every blank `[Answer]:` line of a `### ` question gets an answer;
//                                    nothing else in the text changes. `log` holds one line per answer:
//                                      answer "<title>": <letters> (<source>)
//                                    (`X <text>` for free text), the source being `file`, `recommendation` or
//                                    `first option`
//   chatReply(message, entries, fallback = DEFAULT_CHAT_REPLY)
//                                    { reply, source, log } for the agent's last message and the `## Chat`
//                                    entries; `fallback` is the reply when no entry matches (source
//                                    `recommendation`); log is `reply: <reply> (<source>)`
//   DEFAULT_CHAT_REPLY               the reply in planning when no chat entry matches
//   withRecommendation(message)      the fallback after planning: the bench's own message with
//                                    ` Where a choice is open, take your recommendation.` added
//
// A question is a `### ` heading (its title is the heading without a leading `Q<n>. `) up to the next `#`/`##`/`###`
// heading; its options are the lines `- <letter>. <text>`, its recommendation the letters of a line
// `Recommended: <letters> — <reason>`. A question is blank when its `[Answer]:` line has nothing after the colon.
//
// The answer of a blank question (requirements "Answering a question in the file" and "A question with no entry"):
// the first entry whose match words all appear in the title decides. `Answer text:` writes `X` and the text on the
// next line. `Answer:` writes the letter of the first option holding every answer word, or, for a title holding
// `(select all that apply)`, the letters of all such options joined by `, `. A word matches as a part of the text,
// case ignored. No matching entry, or answer words that match no option: the recommended letters; without a
// recommendation, the first option. A blank question without options and without a recommendation stays blank.

export const DEFAULT_CHAT_REPLY = 'Use your recommendation and go on.';

export const withRecommendation = (message) => `${message} Where a choice is open, take your recommendation.`;

const MULTI = '(select all that apply)';

/** True when every word appears in the text, as a part of it, case ignored. */
const holdsAll = (text, words) => words.every((w) => text.toLowerCase().includes(w.toLowerCase()));

/** The questions of the lines: [{ title, options: [{ letter, text }], recommended, answerAt }], blank ones only. */
function blankQuestions(lines) {
  const out = [];
  let q = null;
  const close = () => {
    if (q && q.answerAt >= 0) out.push(q);
    q = null;
  };
  lines.forEach((line, i) => {
    if (/^#{1,3} /.test(line)) {
      close();
      const h3 = line.match(/^### (?:Q\d+[a-z]?\.\s+)?(.*?)\s*$/);
      if (h3) q = { title: h3[1], options: [], recommended: null, answerAt: -1 };
      return;
    }
    if (!q) return;
    const option = line.match(/^\s*- ([A-Z])\.\s*(.*?)\s*$/);
    if (option) {
      q.options.push({ letter: option[1], text: option[2] });
      return;
    }
    const rec = line.match(/^Recommended:\s*([A-Z](?:\s*,\s*[A-Z])*)\b/);
    if (rec && !q.recommended) {
      q.recommended = rec[1].split(',').map((l) => l.trim()).join(', ');
      return;
    }
    if (/^\[Answer\]:\s*$/.test(line) && q.answerAt < 0) q.answerAt = i;
  });
  close();
  return out;
}

/** { letters, text, source } for one blank question, or null when it cannot be answered. */
function decide(q, entries) {
  const entry = entries.find((e) => holdsAll(q.title, e.words));
  if (entry?.answer.text !== undefined) return { letters: 'X', text: entry.answer.text, source: 'file' };
  if (entry) {
    const hits = q.options.filter((o) => holdsAll(o.text, entry.answer.words)).map((o) => o.letter);
    if (hits.length) {
      const letters = q.title.includes(MULTI) ? hits.join(', ') : hits[0];
      return { letters, text: null, source: 'file' };
    }
  }
  if (q.recommended) return { letters: q.recommended, text: null, source: 'recommendation' };
  if (q.options.length) return { letters: q.options[0].letter, text: null, source: 'first option' };
  return null;
}

export function answerQuestions(text, entries = []) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(eol);
  const log = [];
  const inserts = []; // [index, line] of the free texts, applied from the end
  for (const q of blankQuestions(lines)) {
    const answer = decide(q, entries);
    if (!answer) continue;
    lines[q.answerAt] = `[Answer]: ${answer.letters}`;
    if (answer.text !== null) inserts.push([q.answerAt + 1, answer.text]);
    const shown = answer.text !== null ? `${answer.letters} ${answer.text}` : answer.letters;
    log.push(`answer "${q.title}": ${shown} (${answer.source})`);
  }
  for (const [at, line] of inserts.reverse()) lines.splice(at, 0, line);
  return { text: lines.join(eol), log };
}

export function chatReply(message, entries = [], fallback = DEFAULT_CHAT_REPLY) {
  const entry = entries.find((e) => holdsAll(message, e.words));
  const reply = entry ? (entry.answer.text ?? entry.answer.words.join(', ')) : fallback;
  const source = entry ? 'file' : 'recommendation';
  return { reply, source, log: `reply: ${reply} (${source})` };
}
