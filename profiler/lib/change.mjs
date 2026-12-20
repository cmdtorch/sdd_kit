// The change of a report (design.md "Change matching" and "Stages"). Pure functions over the events of
// session.mjs (and, for the kit version, the raw records of logs.mjs). Every time is epoch ms.
//
//   changePattern(name)               a RegExp that finds the change in a text: its active folder
//                                     `openspec/changes/<name>`, its archived folder
//                                     `openspec/changes/archive/<yyyy-mm-dd>-<name>` (followed by `/`, a quote,
//                                     whitespace or the end) or `--change[ =]["']?<name>` (followed by a quote,
//                                     whitespace or the end)
//   touchesChange(events, name)       true when a tool call of the main session names the change
//   namedChanges(call, name)          the set of changes one tool call names, read for the profiled change `name`
//   changeSpans(events, name)         [{ start, end, endsAtCall }] the spans of a session in which the change is the
//                                     current change (the rule below), sorted; the last one ends at the result of
//                                     its last call that names the change
//   countedPart(events, name)         { start, end } from the start of the first to the end of the last span, or
//                                     null
//   inSpans(spans, t)                 true when a moment belongs to a span: from its start, up to its end without
//                                     the end itself (the switch belongs to the next change), the end included for
//                                     a span that ends at a call naming the change
//   otherChanges(events, name)        [{ name, ms }] the other changes current between the start of the first and
//                                     the end of the last span, with their time there, sorted by name
//   kitVersion(session, name)         the `x-sdd-kit` value from the result of a tool call that reads the change's
//                                     `.openspec.yaml`, or null; `session` is { records } or a records array
//   stageEvents(events, name)         [{ stage, time, weak }] the stage signs in the tool calls of a session and
//                                     its subagents; `weak` signs start verify and archive only when no strong
//                                     sign (the verify or archive skill) does
//   stages(eventsList, name, parts)   [{ stage, start, end }] the stage segments of the counted parts, sorted
//   stageDurations(segments)          { stage: ms } in stage order
//   stageAt(segments, time)           the stage of a moment, or null outside every segment
//
// A tool call names the change when one string value of its input matches changePattern, or, for a Skill call,
// one word of its `args` is the change name. The text a tool writes into a file (`content`, `old_string`,
// `new_string`, `edits`, `new_source`) is not matched: only paths, commands, arguments and prompts are
// (design.md "Commands and written text").
//
// The current change (spec "The current change"): the main-session tool calls are walked in time order; a call that
// names exactly one change makes it current, a call that names none or several keeps the current one. A mention of
// another change's archived folder names nothing; the profiled change's own archived folder names it. A span of the
// change ends where another change becomes current; its last span in a session ends when its last call that names it
// ends: the latest result time among the calls that name it in that period, or a call's start when it has no result.
// So a subagent that this call starts, and the work inside the call, count. Subagent calls never switch the change.

import { runCommands } from './timeline.mjs';

/** The stages in their fixed order; `start` is the time before the first. */
export const STAGES = ['start', 'questions', 'specs', 'tasks', 'apply', 'e2e', 'verify', 'archive'];

const NAME = '[A-Za-z0-9][A-Za-z0-9._-]*';
const DATE = '\\d{4}-\\d{2}-\\d{2}';
const END = '(?=[/"\'`\\s]|$)';
const END_ARG = '(?=["\'`\\s]|$)';

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The pattern of one change name (escaped) in a text. */
export function changePattern(name) {
  const n = escape(name);
  return new RegExp(
    `openspec/changes/(?:archive/${DATE}-)?${n}${END}|--change[ =]["'\`]?${n}${END_ARG}`,
  );
}

// any change name: group 1 archived, group 2 active, group 3 a --change argument
const ANY_CHANGE = new RegExp(
  `openspec/changes/(?:archive/${DATE}-(${NAME})${END}|(?!archive${END})(${NAME})${END})|--change[ =]["'\`]?(${NAME})${END_ARG}`,
  'g',
);

/** The input fields that hold text written into a file, not a path, a command, an argument or a prompt. */
const WRITTEN_TEXT = new Set(['content', 'old_string', 'new_string', 'edits', 'new_source']);

/** Every string value of a tool input that is not written text, nested ones included. */
function matchedStrings(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return stringsOf(input);
  const out = [];
  for (const [key, value] of Object.entries(input)) if (!WRITTEN_TEXT.has(key)) stringsOf(value, out);
  return out;
}

/** Every string value inside a tool input, nested ones included. */
function stringsOf(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) stringsOf(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) stringsOf(v, out);
  return out;
}

const skillWords = (call) =>
  call.name === 'Skill' && typeof call.input?.args === 'string' ? call.input.args.split(/\s+/).filter(Boolean) : [];

/** True when one tool call names the change. */
export function callNamesChange(call, name) {
  const pattern = changePattern(name);
  return matchedStrings(call.input).some((s) => pattern.test(s)) || skillWords(call).includes(name);
}

/** True when a tool call of the main session names the change. */
export function touchesChange(events, name) {
  return events.toolCalls.some((call) => callNamesChange(call, name));
}

/** The change names in a text: [{ name, archived }]. */
function namesIn(text) {
  const names = [];
  for (const m of text.matchAll(ANY_CHANGE)) names.push({ name: m[1] ?? m[2] ?? m[3], archived: m[1] !== undefined });
  return names;
}

/**
 * The changes one tool call names, read for the profiled change: another change's archived folder names nothing,
 * the profiled change's own archived folder and a Skill call whose arguments hold its name name it.
 * @returns {Set<string>}
 */
export function namedChanges(call, name) {
  const names = new Set();
  for (const s of matchedStrings(call.input)) {
    for (const n of namesIn(s)) if (!n.archived || n.name === name) names.add(n.name);
  }
  if (skillWords(call).includes(name)) names.add(name);
  return names;
}

/** The periods of the current change of a session: [{ name, start, end, lastNamed }], `end` the next switch or
 * Infinity, `lastNamed` the latest end (result time, or start without a result) of its calls that name it inside
 * the period. */
function currentPeriods(events, name) {
  const calls = [...events.toolCalls].sort((a, b) => a.start - b.start);
  const periods = [];
  let current = null;
  for (const call of calls) {
    const names = namedChanges(call, name);
    if (names.size !== 1) continue;
    const [named] = names;
    const callEnd = Math.max(call.start, call.end ?? call.start);
    if (current && current.name === named) {
      current.lastNamed = Math.max(current.lastNamed, callEnd);
      continue;
    }
    if (current) current.end = call.start;
    current = { name: named, start: call.start, end: Infinity, lastNamed: callEnd };
    periods.push(current);
  }
  return periods;
}

/**
 * The spans of a session in which the change is the current change, sorted. A span ends at the switch to another
 * change (`endsAtCall: false`); the last span of the session, with no other change after it, ends when its last call
 * that names the change ends: the latest result time of those calls, or a call's start without a result
 * (`endsAtCall: true`).
 * @returns {Array<{ start: number, end: number, endsAtCall: boolean }>}
 */
export function changeSpans(events, name) {
  const own = currentPeriods(events, name).filter((p) => p.name === name);
  return own.map((p) => (p.end === Infinity ? { start: p.start, end: p.lastNamed, endsAtCall: true } : { start: p.start, end: p.end, endsAtCall: false }));
}

/** From the start of the first to the end of the last span of the change, or null. */
export function countedPart(events, name) {
  const spans = changeSpans(events, name);
  return spans.length ? { start: spans[0].start, end: spans[spans.length - 1].end } : null;
}

/** True when a moment belongs to one of the spans (the end of a span excluded, but for one that ends at a call). */
export function inSpans(spans, t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return false;
  return spans.some((s) => t >= s.start && (t < s.end || (t === s.end && s.endsAtCall)));
}

/** The other changes current between the start of the first and the end of the last span, with their time. */
export function otherChanges(events, name) {
  const periods = currentPeriods(events, name);
  const own = periods.filter((p) => p.name === name);
  if (!own.length) return [];
  const spans = changeSpans(events, name);
  const from = spans[0].start;
  const to = spans[spans.length - 1].end;
  const ms = new Map();
  for (const p of periods) {
    if (p.name === name) continue;
    const time = Math.min(p.end, to) - Math.max(p.start, from);
    if (time > 0) ms.set(p.name, (ms.get(p.name) ?? 0) + time);
  }
  return [...ms].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([n, t]) => ({ name: n, ms: t }));
}

function resultText(block, record) {
  const parts = [];
  const c = block.content;
  if (typeof c === 'string') parts.push(c);
  else if (Array.isArray(c)) for (const b of c) if (typeof b?.text === 'string') parts.push(b.text);
  const file = record.toolUseResult?.file;
  if (file && typeof file.content === 'string') parts.push(file.content);
  return parts.join('\n');
}

/**
 * The kit version stamped in the change: the `x-sdd-kit` value in the result of the first tool call whose input
 * names the change's `.openspec.yaml`. Only the version string is kept.
 * @param {{ records: object[] } | object[]} session
 * @param {string} name
 * @returns {string|null}
 */
export function kitVersion(session, name) {
  const records = Array.isArray(session) ? session : session?.records ?? [];
  const yaml = new RegExp(`openspec/changes/(?:archive/${DATE}-)?${escape(name)}/\\.openspec\\.yaml${END}`);
  const reads = new Set();
  for (const record of records) {
    const content = record?.message?.content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (record.type === 'assistant' && block?.type === 'tool_use') {
        if (stringsOf(block.input).some((s) => yaml.test(s))) reads.add(block.id);
      } else if (record.type === 'user' && block?.type === 'tool_result' && reads.has(block.tool_use_id)) {
        const m = /x-sdd-kit:[ \t]*["']?([0-9A-Za-z][0-9A-Za-z.+-]*)/.exec(resultText(block, record));
        if (m) return m[1];
      }
    }
  }
  return null;
}

const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit']);
const checks = (text) => (typeof text === 'string' ? (text.match(/\[[xX]\]/g) ?? []).length : 0);

/** True when an Edit or MultiEdit of tasks.md checks a task off. */
function checksOff(call) {
  const edits = call.name === 'MultiEdit' ? (Array.isArray(call.input.edits) ? call.input.edits : []) : [call.input];
  return edits.some((e) => checks(e?.new_string) > checks(e?.old_string));
}

/** The stage signs of one tool call. */
function signsOf(call, name, folder, archived) {
  const signs = [];
  const input = call.input ?? {};
  if (WRITE_TOOLS.has(call.name) && typeof input.file_path === 'string') {
    const m = folder.exec(input.file_path);
    if (m) {
      const rel = m[1];
      if (rel === 'clarifications.md' || rel === 'proposal.md') signs.push({ stage: 'questions' });
      else if (rel.startsWith('specs/')) signs.push({ stage: 'specs' });
      else if (rel === 'tasks.md') signs.push({ stage: call.name !== 'Write' && checksOff(call) ? 'apply' : 'tasks' });
    } else if (!/openspec\/changes\//.test(input.file_path)) {
      signs.push({ stage: 'apply' });
    }
  }
  const command = call.name === 'Bash' && typeof input.command === 'string' ? input.command : '';
  // only the kit's E2E runner starts the E2E stage; a Playwright run or an e2e task is an E2E run of its stage
  if (runCommands(command).some((r) => r.runner === 'e2e-run.mjs')) signs.push({ stage: 'e2e' });
  if (/\bopenspec(?:\.mjs)?\s+archive\b/.test(command)) signs.push({ stage: 'archive', weak: true });
  if (call.name === 'Skill' && typeof input.skill === 'string') {
    if (input.skill.includes('openspec-verify-change')) signs.push({ stage: 'verify' });
    if (input.skill.includes('openspec-archive-change')) signs.push({ stage: 'archive' });
  }
  if ((call.name === 'Agent' || call.name === 'Task') && input.subagent_type === 'change-verifier') {
    signs.push({ stage: 'verify', weak: true });
  }
  if (matchedStrings(input).some((s) => archived.test(s))) signs.push({ stage: 'archive', weak: true });
  return signs;
}

/**
 * The stage signs of a session and its subagents, sorted by time.
 * @returns {Array<{ stage: string, time: number, weak: boolean }>}
 */
export function stageEvents(events, name) {
  const n = escape(name);
  const folder = new RegExp(`openspec/changes/(?:archive/${DATE}-)?${n}/(.+)$`);
  const archived = new RegExp(`openspec/changes/archive/${DATE}-${n}${END}`);
  const calls = [...events.toolCalls, ...(events.subagents ?? []).flatMap((s) => s.events?.toolCalls ?? [])];
  const out = [];
  for (const call of calls) {
    for (const sign of signsOf(call, name, folder, archived)) {
      out.push({ stage: sign.stage, time: call.start, weak: Boolean(sign.weak) });
    }
  }
  return out.sort((a, b) => a.time - b.time);
}

/**
 * The stage segments of the counted parts. The stages are walked in their fixed order; a stage starts at its
 * first sign inside a part after the start of the stage before it (a strong sign before a weak one); a stage
 * without such a sign is absent and its time stays in the stage before. Each stage lasts until the next one
 * starts; the time before the first is `start`.
 * @param {object[]} eventsList the events of the covered sessions
 * @param {string} name
 * @param {Array<{ start: number, end: number }|null>} parts the counted parts (null ones are skipped)
 * @returns {Array<{ stage: string, start: number, end: number }>} sorted by start
 */
export function stages(eventsList, name, parts) {
  const real = parts.filter(Boolean);
  const inside = (t) => real.some((p) => t >= p.start && t <= p.end);
  const signs = eventsList.flatMap((e) => stageEvents(e, name)).filter((s) => inside(s.time));

  const starts = [{ stage: 'start', time: -Infinity }];
  for (const stage of STAGES.slice(1)) {
    const after = starts[starts.length - 1].time;
    const candidates = signs.filter((s) => s.stage === stage && s.time > after);
    const strong = candidates.filter((s) => !s.weak);
    const pick = (strong.length ? strong : candidates)[0];
    if (pick) starts.push({ stage, time: pick.time });
  }

  const segments = [];
  for (const part of real) {
    starts.forEach((s, i) => {
      const next = i + 1 < starts.length ? starts[i + 1].time : Infinity;
      const start = Math.max(s.time, part.start);
      const end = Math.min(next, part.end);
      if (start < end || (start === end && s.time === start && next > start)) segments.push({ stage: s.stage, start, end });
    });
  }
  return segments.sort((a, b) => a.start - b.start || STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage));
}

/** The time of each stage, summed over its segments, in stage order. */
export function stageDurations(segments) {
  const out = {};
  for (const stage of STAGES) {
    const own = segments.filter((s) => s.stage === stage);
    if (own.length) out[stage] = own.reduce((sum, s) => sum + (s.end - s.start), 0);
  }
  return out;
}

/** The stage of a moment: the last segment (by start) that holds it, ends included; null outside every segment. */
export function stageAt(segments, time) {
  let found = null;
  for (const s of segments) if (time >= s.start && time <= s.end) found = s.stage;
  return found;
}
