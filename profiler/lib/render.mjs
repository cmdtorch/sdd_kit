// The two outputs of a report (design.md "Result format"): the JSON result (`profile.json`) and the Markdown report.
//
//   toResult(raw)       the JSON result from the numbers profile.mjs gathered; every command, label, path, hook
//                       name, subagent type and description goes through shortCommand here (masked, then cut to
//                       120 characters), so this is the one place where text from a log reaches an output
//   toMarkdown(result)  the Markdown report, built from the JSON result only
//
// Neither output holds a prompt, an answer, a tool result or file content: the raw input carries none of them,
// only numbers, times, names, paths and commands.
import { shortCommand } from './redact.mjs';
import { KINDS } from './timeline.mjs';
import { STAGES } from './change.mjs';
import { THRESHOLDS } from './waste.mjs';

/** The format version of profile.json; a change of the format or of a fixed threshold is a new version. */
export const FORMAT = 1;

/** The longest command or label in an output. */
export const COMMAND_CHARS = 120;

const KIND_NAMES = {
  subagents: 'subagents',
  e2e: 'E2E runs',
  tests: 'test runs',
  hooks: 'hooks',
  tools: 'tools',
  apiRetries: 'API retries',
  model: 'model',
  background: 'background work',
  waiting: 'waiting for a human',
  breaks: 'breaks',
  other: 'other',
};

const STAGE_NAMES = {
  start: 'start',
  questions: 'questions',
  specs: 'specs',
  tasks: 'tasks',
  apply: 'apply',
  e2e: 'E2E',
  verify: 'verify',
  archive: 'archive',
};

/** The kinds of waste in report order, with their title and the rule that names each threshold. */
export const WASTE_KINDS = [
  ['repeatedReads', 'Repeated reads of an unchanged file', 'a Read of the same path, offset and limit with no Write, Edit, MultiEdit or NotebookEdit call on that path between'],
  ['repeatedTests', 'Repeated test runs without a write between', 'the same test or E2E command with no Write, Edit, MultiEdit or NotebookEdit call between'],
  ['failedCalls', 'Failed tool calls', 'a tool result marked as an error'],
  ['timedOut', 'Commands cut by the 10-minute limit', 'a shell command whose error result contains `timed out`'],
  ['smallTasks', 'Small subagent tasks with a large context', null],
  ['slowCalls', 'Slow model calls with little output', null],
  ['contextGrowth', 'Large context growth from one tool result', null],
];

const TOKEN_KINDS = [
  ['input', 'fresh input'],
  ['cacheRead', 'cache read'],
  ['cacheWrite', 'cache write'],
  ['output', 'output'],
];

const text = (value) => (value === null || value === undefined ? null : shortCommand(String(value), COMMAND_CHARS));
const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);
const tokensOf = (t = {}) => ({ input: t.input ?? 0, cacheRead: t.cacheRead ?? 0, cacheWrite: t.cacheWrite ?? 0, output: t.output ?? 0 });
const tokenSum = (t) => t.input + t.cacheRead + t.cacheWrite + t.output;

/**
 * The JSON result.
 * @param {{ change: string|null, kitVersion: string|null, breakAfterMs: number, testCommands?: string[],
 *   sessions: Array<{ id: string, start: number|null, end: number|null, elapsedMs: number, otherChanges: string[],
 *     subagents: number, tokens: object }>,
 *   elapsedMs: number, time: Record<string, number>, stages: Array<{ stage: string, ms: number, tokens: object }>,
 *   tokens: { main: object, subagents: object, total: object },
 *   subagents: Array<{ sessionId: string, id: string, type: string, description: string|null, stage: string|null,
 *     start: number|null, durationMs: number, firstContext: number, lastContext: number, tokens: object }>,
 *   hooks: Array<{ name: string, runs: number, ms: number, blocked: number, keptTurns: number }>,
 *   tests: { test: { count: number, ms: number }, e2e: { count: number, ms: number }, runs: object[] },
 *   waste: Record<string, { count: number, cost: number, unit: string, threshold?: string, examples: object[] }>,
 *   top: { byTime: object[], byTokens: object[] },
 *   unrecognised: { count: number, total: number } }} raw
 */
export function toResult(raw) {
  const place = (item) => ({
    sessionId: text(item.sessionId),
    agentId: text(item.agentId ?? null),
    stage: item.stage ?? null,
    name: text(item.name),
    label: text(item.label),
    start: iso(item.start),
  });
  const waste = {};
  for (const [key, , rule] of WASTE_KINDS) {
    const w = raw.waste?.[key] ?? { count: 0, cost: 0, unit: 'ms', examples: [] };
    waste[key] = {
      count: w.count,
      cost: w.cost,
      unit: w.unit,
      threshold: w.threshold ?? rule,
      examples: (w.examples ?? []).map((e) => ({ ...place(e), cost: e.cost })),
    };
  }
  const time = {};
  for (const k of KINDS) time[k] = raw.time?.[k] ?? 0;
  const total = raw.unrecognised?.total ?? 0;
  const count = raw.unrecognised?.count ?? 0;
  return {
    format: FORMAT,
    change: raw.change ?? null,
    kitVersion: raw.kitVersion ?? null,
    thresholds: {
      breakAfterMs: raw.breakAfterMs,
      breakAfterMinutes: raw.breakAfterMs / 60000,
      testCommands: (raw.testCommands ?? []).map(text),
      smallTaskOutput: THRESHOLDS.smallTaskOutput,
      smallTaskContext: THRESHOLDS.smallTaskContext,
      slowCallMs: THRESHOLDS.slowCallMs,
      slowCallOutput: THRESHOLDS.slowCallOutput,
      contextGrowth: THRESHOLDS.contextGrowth,
      examples: THRESHOLDS.examples,
      top: THRESHOLDS.top,
      commandChars: COMMAND_CHARS,
    },
    sessions: raw.sessions.map((s) => ({
      id: text(s.id),
      start: iso(s.start),
      end: iso(s.end),
      elapsedMs: s.elapsedMs,
      otherChanges: s.otherChanges.map(text),
      subagents: s.subagents,
      tokens: tokensOf(s.tokens),
    })),
    elapsedMs: raw.elapsedMs,
    time,
    stages: raw.stages.map((s) => ({ stage: s.stage, ms: s.ms, tokens: tokensOf(s.tokens) })),
    tokens: { main: tokensOf(raw.tokens.main), subagents: tokensOf(raw.tokens.subagents), total: tokensOf(raw.tokens.total) },
    subagents: raw.subagents.map((s) => ({
      sessionId: text(s.sessionId),
      id: text(s.id),
      type: text(s.type) ?? 'unknown',
      description: text(s.description),
      stage: s.stage ?? null,
      start: iso(s.start),
      durationMs: s.durationMs,
      firstContext: s.firstContext,
      lastContext: s.lastContext,
      tokens: tokensOf(s.tokens),
    })),
    hooks: raw.hooks.map((h) => ({ name: text(h.name), runs: h.runs, ms: h.ms, blocked: h.blocked, keptTurns: h.keptTurns })),
    tests: {
      test: { count: raw.tests.test.count, ms: raw.tests.test.ms },
      e2e: { count: raw.tests.e2e.count, ms: raw.tests.e2e.ms },
      runs: raw.tests.runs.map((r) => ({ kind: r.kind, ...place({ ...r, name: r.kind }), ms: r.ms })),
    },
    waste,
    top: {
      byTime: raw.top.byTime.map((t) => ({ kind: t.kind, ...place(t), ms: t.ms })),
      byTokens: raw.top.byTokens.map((t) => ({ kind: t.kind, ...place(t), tokens: t.tokens })),
    },
    unrecognised: { count, total, share: total ? count / total : 0 },
  };
}

// --- Markdown ----------------------------------------------------------------------------------------------------

/** A number with a space between thousands: 21 000. */
export const num = (v) => Math.round(v ?? 0).toLocaleString('en-US').replace(/,/g, ' ');
/** Minutes with one decimal. */
export const minutes = (ms) => `${((ms ?? 0) / 60000).toFixed(1)} min`;
/** A duration: seconds with one decimal under a minute, minutes otherwise. */
const duration = (ms) => ((ms ?? 0) < 60000 ? `${((ms ?? 0) / 1000).toFixed(1)} s` : minutes(ms));
const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)} %` : '0 %');
const cell = (v) => (v === null || v === undefined || v === '' ? '—' : String(v).replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' '));
const stageName = (s) => (s ? STAGE_NAMES[s] ?? s : '—');
const cost = (unit, value) => (unit === 'tokens' ? `${num(value)} tokens` : duration(value));

function table(head, rows) {
  if (!rows.length) return '_None._\n';
  const lines = [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`];
  for (const row of rows) lines.push(`| ${row.map(cell).join(' | ')} |`);
  return `${lines.join('\n')}\n`;
}

/** The Markdown report of a JSON result. */
export function toMarkdown(result) {
  const r = result;
  const out = [];
  const add = (...lines) => out.push(...lines);
  const elapsed = r.elapsedMs;
  const breakMin = r.thresholds.breakAfterMinutes;

  add(`# Session profile: ${r.change ?? 'named session files'}`, '');
  add('## Summary', '');
  add(`- Change: ${r.change ?? '— (named session files, whole files counted)'}`);
  add(`- Kit version: ${r.kitVersion ?? 'not found'}`);
  add(`- Sessions: ${r.sessions.length}`);
  add(`- Elapsed time: ${minutes(elapsed)} (the sum of the counted parts of the sessions)`);
  add(`- Break threshold: ${num(breakMin)} min (a pause of up to ${num(breakMin)} min is waiting for a human, a longer one is a break)`);
  const own = r.thresholds.testCommands ?? [];
  if (own.length) add(`- Test commands (--test-command): ${own.map((c) => `\`${c}\``).join(', ')}`);
  add(`- Subagents: ${r.subagents.length}`);
  add(`- Total tokens: ${num(tokenSum(r.tokens.total))}`);
  add(`- Unrecognised records: ${num(r.unrecognised.count)} of ${num(r.unrecognised.total)}`);
  add('');

  add('## Kinds of time', '');
  add(table(['Kind', 'Minutes', 'Percent'], KINDS.map((k) => [KIND_NAMES[k], minutes(r.time[k]), percent(r.time[k], elapsed)])));

  if (r.change !== null) {
    add('## Stages', '');
    const stages = [...r.stages].sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage));
    add(table(['Stage', 'Minutes', 'Percent', 'Tokens'], stages.map((s) => [stageName(s.stage), minutes(s.ms), percent(s.ms, elapsed), num(tokenSum(s.tokens))])));
  }

  add('## Tokens by kind', '');
  add(table(['Kind', 'Main sessions', 'Subagents', 'Total'], TOKEN_KINDS.map(([k, name]) => [name, num(r.tokens.main[k]), num(r.tokens.subagents[k]), num(r.tokens.total[k])])));

  add('## Sessions', '');
  add(table(
    ['Session', 'Start', 'End', 'Elapsed', 'Subagents', 'Tokens', 'Other changes'],
    r.sessions.map((s) => [s.id, s.start, s.end, minutes(s.elapsedMs), s.subagents, num(tokenSum(s.tokens)), s.otherChanges.join(', ')]),
  ));

  add('## Subagents', '');
  add(table(
    ['Session', 'Type', 'Description', 'Stage', 'Duration', 'First context', 'Last context', 'Fresh input', 'Cache read', 'Cache write', 'Output'],
    r.subagents.map((s) => [s.sessionId, s.type, s.description, stageName(s.stage), duration(s.durationMs), num(s.firstContext), num(s.lastContext), num(s.tokens.input), num(s.tokens.cacheRead), num(s.tokens.cacheWrite), num(s.tokens.output)]),
  ));

  add('## Hooks', '');
  add(table(['Hook', 'Runs', 'Run time', 'Blocked calls', 'Turns kept going'], r.hooks.map((h) => [h.name, h.runs, duration(h.ms), h.blocked, h.keptTurns])));

  add('## Test and E2E runs', '');
  add('Subagent runs included. A test run is a shell command with a common test runner; an E2E run runs `e2e-run.mjs`.', '');
  add(table(['Kind', 'Runs', 'Time'], [
    ['test runs', r.tests.test.count, minutes(r.tests.test.ms)],
    ['E2E runs', r.tests.e2e.count, minutes(r.tests.e2e.ms)],
  ]));

  add('## Waste', '');
  add(`Up to ${r.thresholds.examples} examples per kind, largest cost first.`, '');
  for (const [key, title] of WASTE_KINDS) {
    const w = r.waste[key];
    add(`### ${title}`, '');
    add(`- Threshold: ${w.threshold}`);
    add(`- Count: ${w.count}`);
    add(`- Cost: ${cost(w.unit, w.cost)}`, '');
    if (w.examples.length) {
      add(table(['Session', 'Stage', 'Tool', 'Command, path or description', 'Cost'], w.examples.map((e) => [e.sessionId, stageName(e.stage), e.name, e.label, cost(w.unit, e.cost)])));
    }
  }

  add(`## Top ${r.thresholds.top} by time`, '');
  add(table(['#', 'Kind', 'Session', 'Stage', 'Tool or type', 'Command, path or description', 'Time'], r.top.byTime.map((t, i) => [i + 1, t.kind, t.sessionId, stageName(t.stage), t.name, t.label, duration(t.ms)])));
  add(`## Top ${r.thresholds.top} by tokens`, '');
  add('A subagent counts its total tokens; a tool call the context growth after its result.', '');
  add(table(['#', 'Kind', 'Session', 'Stage', 'Tool or type', 'Command, path or description', 'Tokens'], r.top.byTokens.map((t, i) => [i + 1, t.kind, t.sessionId, stageName(t.stage), t.name, t.label, num(t.tokens)])));

  add('## Unrecognised records', '');
  const u = r.unrecognised;
  add(`${num(u.count)} of ${num(u.total)} records ${u.count === 1 ? 'was' : 'were'} not recognised (${(u.share * 100).toFixed(1)} %), in the main session logs and the subagent logs counted. They are skipped.`);
  return `${out.join('\n')}\n`;
}
