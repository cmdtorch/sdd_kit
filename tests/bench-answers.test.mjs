// The bench's feature files and answers: bench/lib/feature.mjs (read feature.md and answers.md) and
// bench/lib/answers.mjs (answer the blank questions of clarifications.md, pick the chat reply), called directly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readAnswers, readFeature } from '../bench/lib/feature.mjs';
import { answerQuestions, chatReply, DEFAULT_CHAT_REPLY, withRecommendation } from '../bench/lib/answers.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'bench-answers-'));

/** A feature folder `<tmp>/features/<id>/` holding the given files; returns its path. */
function featureDir(id, files) {
  const dir = join(tmp(), 'features', id);
  mkdirSync(dir, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

/** The answers of `answers.md` text written into a fresh feature folder. */
function answersOf(text) {
  const dir = featureDir('f', { 'answers.md': text });
  return readAnswers(join(dir, 'answers.md'));
}

const lines = (text) => text.split('\n');

// @scenario bench/run :: Feature read
test('readFeature reads the change, the schema, the depth and the request', () => {
  const dir = featureDir('2-due-dates', {
    'feature.md': [
      '# Due dates',
      '',
      'Change: add-due-dates',
      'Schema: clarify',
      'Depth: medium',
      '',
      '## Request',
      '',
      'Tasks get an optional due date.',
      'GET /api/tasks?overdue=true lists the overdue ones.',
      '',
    ].join('\n'),
  });
  const feature = readFeature(dir);
  assert.equal(feature.id, '2-due-dates');
  assert.equal(feature.change, 'add-due-dates');
  assert.equal(feature.schema, 'clarify');
  assert.equal(feature.depth, 'medium');
  assert.equal(feature.request, 'Tasks get an optional due date.\nGET /api/tasks?overdue=true lists the overdue ones.');
  assert.deepEqual(feature.answers, { questions: [], chat: [], afterPlanning: [] });
});

test('readFeature of a lean feature has no depth', () => {
  const dir = featureDir('1-trim-titles', {
    'feature.md': 'Change: trim-titles\nSchema: lean\n\n## Request\n\nTrim titles.\n',
  });
  const feature = readFeature(dir);
  assert.equal(feature.schema, 'lean');
  assert.equal(feature.depth, null);
  assert.equal(feature.request, 'Trim titles.');
});

// @scenario bench/run :: Feature without a schema
test('readFeature without a Schema line throws an error naming feature.md and Schema', () => {
  const dir = featureDir('2-due-dates', {
    'feature.md': 'Change: add-due-dates\nDepth: medium\n\n## Request\n\nDue dates.\n',
  });
  const file = join(dir, 'feature.md');
  assert.throws(() => readFeature(dir), (err) => {
    assert.equal(err.message, `${file}: missing "Schema:" line`);
    return true;
  });
});

test('readFeature names each other missing or wrong item', () => {
  const cases = [
    ['Schema: lean\n\n## Request\n\nx\n', 'missing "Change:" line'],
    ['Change: c\nSchema: big\n\n## Request\n\nx\n', '"Schema:" must be lean or clarify, not "big"'],
    ['Change: c\nSchema: clarify\n\n## Request\n\nx\n', 'missing "Depth:" line'],
    ['Change: c\nSchema: clarify\nDepth: huge\n\n## Request\n\nx\n', '"Depth:" must be low, medium or high, not "huge"'],
    ['Change: c\nSchema: lean\n', 'missing "## Request" section'],
    ['Change: c\nSchema: lean\n\n## Request\n\n## Notes\n\nx\n', 'missing "## Request" section'],
  ];
  for (const [text, message] of cases) {
    const dir = featureDir('f', { 'feature.md': text });
    assert.throws(() => readFeature(dir), { message: `${join(dir, 'feature.md')}: ${message}` });
  }
  const empty = featureDir('f', {});
  assert.throws(() => readFeature(empty), { message: `${join(empty, 'feature.md')}: missing file` });
});

// @scenario bench/answers :: Entry read
test('readAnswers reads a question entry with its match words and answer words', () => {
  const answers = answersOf('# Answers\n\n## Questions\n\n### due date, format\nAnswer: ISO\n');
  assert.deepEqual(answers, {
    questions: [{ heading: 'due date, format', words: ['due date', 'format'], answer: { words: ['ISO'] } }],
    chat: [],
    afterPlanning: [],
  });
});

test('readAnswers reads Answer text entries and the chat section', () => {
  const answers = answersOf([
    '## Questions',
    '',
    '### overdue, colour',
    'Answer text: dark red',
    '',
    '## Chat',
    '',
    '### mockups',
    'Answer text: No mockups.',
    '',
  ].join('\n'));
  assert.deepEqual(answers, {
    questions: [{ heading: 'overdue, colour', words: ['overdue', 'colour'], answer: { text: 'dark red' } }],
    chat: [{ heading: 'mockups', words: ['mockups'], answer: { text: 'No mockups.' } }],
    afterPlanning: [],
  });
});

test('readAnswers reads the After planning section apart from the chat section', () => {
  const answers = answersOf([
    '## Chat',
    '',
    '### consent',
    'Answer text: I agree to all of them.',
    '',
    '## After planning',
    '',
    '### playwright, run',
    'Answer text: 1A, 2A',
    '',
    '### tests, order',
    'Answer: first, second',
    '',
  ].join('\n'));
  assert.deepEqual(answers, {
    questions: [],
    chat: [{ heading: 'consent', words: ['consent'], answer: { text: 'I agree to all of them.' } }],
    afterPlanning: [
      { heading: 'playwright, run', words: ['playwright', 'run'], answer: { text: '1A, 2A' } },
      { heading: 'tests, order', words: ['tests', 'order'], answer: { words: ['first', 'second'] } },
    ],
  });
});

test('readAnswers names the entry heading of an After planning entry without an answer', () => {
  const dir = featureDir('f', { 'answers.md': '## After planning\n\n### playwright\nSomething\n' });
  const file = join(dir, 'answers.md');
  assert.throws(() => readAnswers(file), { message: `${file}: entry "### playwright" has no "Answer:" or "Answer text:" line` });
});

test('readAnswers allows a section without entries', () => {
  assert.deepEqual(answersOf('## Questions\n\n## Chat\n\n## After planning\n'), { questions: [], chat: [], afterPlanning: [] });
});

// @scenario bench/answers :: Malformed entry
test('readAnswers throws an error naming the file and the entry heading of an entry without an answer', () => {
  const dir = featureDir('f', { 'answers.md': '## Questions\n\n### due date, format\nISO, please\n' });
  const file = join(dir, 'answers.md');
  assert.throws(() => readAnswers(file), (err) => {
    assert.equal(err.message, `${file}: entry "### due date, format" has no "Answer:" or "Answer text:" line`);
    return true;
  });
});

test('readFeature fails on a malformed answers.md before returning the feature', () => {
  const dir = featureDir('f', {
    'feature.md': 'Change: c\nSchema: lean\n\n## Request\n\nx\n',
    'answers.md': '## Chat\n\n### mockups\n',
  });
  assert.throws(() => readFeature(dir), {
    message: `${join(dir, 'answers.md')}: entry "### mockups" has no "Answer:" or "Answer text:" line`,
  });
});

// @scenario bench/answers :: No answers file
test('a feature without answers.md answers a blank question with its recommendation', () => {
  const dir = featureDir('f', { 'feature.md': 'Change: c\nSchema: clarify\nDepth: low\n\n## Request\n\nx\n' });
  const feature = readFeature(dir);
  assert.deepEqual(readAnswers(join(dir, 'answers.md')), { questions: [], chat: [], afterPlanning: [] });
  const text = [
    '## Main round',
    '',
    '### Q1. Where is the done state stored?',
    '- A. In the browser',
    '- B. In the tasks file',
    '- X. Other (please specify)',
    '',
    'Recommended: B — the server owns the data.',
    '',
    '[Answer]:',
    '',
  ].join('\n');
  const result = answerQuestions(text, feature.answers.questions);
  assert.equal(lines(result.text)[9], '[Answer]: B');
  assert.deepEqual(result.log, ['answer "Where is the done state stored?": B (recommendation)']);
});

const FORMAT_QUESTION = [
  '# Clarifications — add-due-dates',
  '',
  '## Main round',
  '',
  '### Q1. Are there UI mockups for this change?',
  '- A. Yes',
  '- B. No',
  '',
  '[Answer]: B',
  '',
  '### Q3. Which format does the due date use?',
  'Why this is asked: the API stores and returns it.',
  '- A. Local date',
  '- B. ISO 8601 date (YYYY-MM-DD)',
  '- X. Other (please specify)',
  '',
  'Recommended: A — matches the page.',
  '',
  '[Answer]:',
  '',
].join('\n');

// @scenario bench/answers :: Option chosen by its words
test('an Answer entry writes the letter of the first option holding its words', () => {
  const entries = answersOf('## Questions\n\n### due date, format\nAnswer: ISO\n').questions;
  const result = answerQuestions(FORMAT_QUESTION, entries);
  const expected = lines(FORMAT_QUESTION);
  expected[18] = '[Answer]: B';
  assert.equal(result.text, expected.join('\n'));
  assert.deepEqual(result.log, ['answer "Which format does the due date use?": B (file)']);
});

test('matching ignores case and the first matching entry wins', () => {
  const entries = answersOf([
    '## Questions',
    '',
    '### DUE DATE',
    'Answer: local',
    '',
    '### due date, format',
    'Answer: ISO',
    '',
  ].join('\n')).questions;
  const result = answerQuestions(FORMAT_QUESTION, entries);
  assert.equal(lines(result.text)[18], '[Answer]: A');
  assert.deepEqual(result.log, ['answer "Which format does the due date use?": A (file)']);
});

// @scenario bench/answers :: Free text
test('an Answer text entry writes X and the text on the next line', () => {
  const text = [
    '### Q2. Which colour marks an overdue task?',
    '- A. Red',
    '- B. Orange',
    '- X. Other (please specify)',
    '',
    '[Answer]:',
    '',
    '### Q3. Next?',
    '- A. Yes',
    '',
    '[Answer]: A',
    '',
  ].join('\n');
  const entries = answersOf('## Questions\n\n### overdue, colour\nAnswer text: dark red\n').questions;
  const result = answerQuestions(text, entries);
  const expected = lines(text);
  expected.splice(5, 1, '[Answer]: X', 'dark red');
  assert.equal(result.text, expected.join('\n'));
  assert.deepEqual(result.log, ['answer "Which colour marks an overdue task?": X dark red (file)']);
});

// @scenario bench/answers :: Multi-select question
test('a multi-select question gets the letters of every option holding the answer words', () => {
  const text = [
    '### Q4. Which fields can be filtered? (select all that apply)',
    '- A. Due date',
    '- B. Title',
    '- C. Done date',
    '',
    '[Answer]:',
    '',
  ].join('\n');
  const entries = answersOf('## Questions\n\n### fields, filtered\nAnswer: date\n').questions;
  const result = answerQuestions(text, entries);
  assert.equal(lines(result.text)[5], '[Answer]: A, C');
  assert.deepEqual(result.log, ['answer "Which fields can be filtered? (select all that apply)": A, C (file)']);
});

// @scenario bench/answers :: Recommendation used
test('a question with no matching entry gets the letters of its Recommended line', () => {
  const text = [
    '### Q5. How is the counter worded?',
    '- A. N/M',
    '- B. N done',
    '- C. N of M done',
    '- X. Other (please specify)',
    '',
    'Recommended: C — the request names it.',
    '',
    '[Answer]:',
    '',
  ].join('\n');
  const entries = answersOf('## Questions\n\n### due date, format\nAnswer: ISO\n').questions;
  const result = answerQuestions(text, entries);
  assert.equal(lines(result.text)[8], '[Answer]: C');
  assert.deepEqual(result.log, ['answer "How is the counter worded?": C (recommendation)']);
});

test('an entry whose answer words match no option falls back to the recommendation', () => {
  const entries = answersOf('## Questions\n\n### due date, format\nAnswer: epoch seconds\n').questions;
  const result = answerQuestions(FORMAT_QUESTION, entries);
  assert.equal(lines(result.text)[18], '[Answer]: A');
  assert.deepEqual(result.log, ['answer "Which format does the due date use?": A (recommendation)']);
});

// @scenario bench/answers :: First option used
test('a question with no matching entry and no recommendation gets its first option', () => {
  const text = [
    '### Q6. Do done tasks count as overdue?',
    '- A. No',
    '- B. Yes',
    '- C. Only for a day',
    '- D. Not yet defined',
    '',
    '[Answer]:',
    '',
  ].join('\n');
  const result = answerQuestions(text, []);
  const expected = lines(text);
  expected[6] = '[Answer]: A';
  assert.equal(result.text, expected.join('\n'));
  assert.deepEqual(result.log, ['answer "Do done tasks count as overdue?": A (first option)']);
});

test('answered questions and text outside the questions stay as they are', () => {
  const text = 'Intro\r\n\r\n### Q1. Mockups?\r\n- A. Yes\r\n- B. No\r\n\r\n[Answer]: B\r\n';
  const result = answerQuestions(text, []);
  assert.equal(result.text, text);
  assert.deepEqual(result.log, []);
});

// @scenario bench/answers :: Chat entry used
test('chatReply sends the answer of the first chat entry whose words are in the message', () => {
  const chat = answersOf('## Chat\n\n### mockups\nAnswer text: No mockups.\n').chat;
  const reply = chatReply('Before I start: does this change have UI MOCKUPS or screenshots?', chat);
  assert.deepEqual(reply, { reply: 'No mockups.', source: 'file', log: 'reply: No mockups. (file)' });
});

// @scenario bench/answers :: Default chat reply
test('chatReply without a matching entry sends the default reply', () => {
  const chat = answersOf('## Chat\n\n### mockups\nAnswer text: No mockups.\n').chat;
  const reply = chatReply('Which schema should the change use?', chat);
  assert.equal(DEFAULT_CHAT_REPLY, 'Use your recommendation and go on.');
  assert.deepEqual(reply, {
    reply: 'Use your recommendation and go on.',
    source: 'recommendation',
    log: 'reply: Use your recommendation and go on. (recommendation)',
  });
});

test('chatReply with a fallback sends the fallback when no entry matches and the entry answer when one does', () => {
  const chat = answersOf('## Chat\n\n### playwright\nAnswer text: 1A, 2A\n').chat;
  const fallback = withRecommendation('Go on with the open tasks of add-due-dates.');
  assert.equal(fallback, 'Go on with the open tasks of add-due-dates. Where a choice is open, take your recommendation.');
  assert.deepEqual(chatReply('All tasks are in progress.', chat, fallback), {
    reply: 'Go on with the open tasks of add-due-dates. Where a choice is open, take your recommendation.',
    source: 'recommendation',
    log: 'reply: Go on with the open tasks of add-due-dates. Where a choice is open, take your recommendation. (recommendation)',
  });
  assert.deepEqual(chatReply('Where should Playwright run?', chat, fallback), { reply: '1A, 2A', source: 'file', log: 'reply: 1A, 2A (file)' });
});
