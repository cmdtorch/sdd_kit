// The two outputs of a report (design.md "Result format"): the JSON result (`profile.json`) and the Markdown report.
//
//   toResult(raw)       the JSON result (format 2) from the numbers profile.mjs gathered; every command, label,
//                       path, hook name, hook block message, subagent type and description goes through
//                       shortCommand here (masked, then cut to 120 characters), so this is the one place where
//                       text from a log reaches an output
//   toMarkdown(result)  the Markdown report, built from the JSON result only
//
// Neither output holds a prompt, an answer, a tool result or file content: the raw input carries none of them,
// only numbers, times, names, paths and commands.
import { shortCommand } from './redact.mjs';
import { KINDS } from './timeline.mjs';
import { STAGES } from './change.mjs';
import { THRESHOLDS } from './waste.mjs';
import { SCOPES } from './testruns.mjs';

/** The format version of profile.json; a change of the format or of a fixed threshold is a new version. */
export const FORMAT = 2;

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
 *   sessions: Array<{ id: string, start: number|null, end: number|null, elapsedMs: number,
 *     otherChanges: Array<{ name: string, ms: number }>, subagents: number, tokens: object }>,
 *   elapsedMs: number, time: Record<string, number>,
 *   testTime?: { subagentTestMs: number, subagentE2eMs: number, testAndE2eMs: number },
 *   stages: Array<{ stage: string, ms: number, tokens: object }>,
 *   testStages?: Array<{ stage: string, ms: number, testRuns: number, e2eRuns: number, testAndE2eMs: number }>,
 *   tokens: { main: object, subagents: object, total: object },
 *   subagents: Array<{ sessionId: string, id: string, type: string, description: string|null, stage: string|null,
 *     start: number|null, durationMs: number, firstContext: number, lastContext: number, tokens: object }>,
 *   hooks: Array<{ name: string, runs: number, ms: number, blocked: number, keptTurns: number }>,
 *   hookBlocks?: Array<{ hookName: string, message: string|null, count: number }>,
 *   tests: { test: { count: number, ms: number }, e2e: { count: number, ms: number }, runs: object[] },
 *   testRuns?: { test: object, e2e: object } (testruns.mjs testRunStats per kind, without its runs),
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
  const testTime = raw.testTime ?? {};
  const runNumbers = (k = {}) => ({
    count: k.count ?? 0,
    ms: k.ms ?? 0,
    scopes: Object.fromEntries(SCOPES.map((sc) => [sc, { count: k.scopes?.[sc]?.count ?? 0, ms: k.scopes?.[sc]?.ms ?? 0 }])),
    failed: k.failed ?? 0,
    rerunsWithoutWrite: k.rerunsWithoutWrite ?? 0,
    rerunsAfterFailure: k.rerunsAfterFailure ?? 0,
    narrowed: k.narrowed ?? 0,
    red: k.red ?? 0,
  });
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
      otherChanges: (s.otherChanges ?? []).map((o) => (typeof o === 'string' ? { name: text(o), ms: null } : { name: text(o.name), ms: o.ms ?? null })),
      subagents: s.subagents,
      tokens: tokensOf(s.tokens),
    })),
    elapsedMs: raw.elapsedMs,
    time,
    testTime: {
      subagentTestMs: testTime.subagentTestMs ?? 0,
      subagentE2eMs: testTime.subagentE2eMs ?? 0,
      testAndE2eMs: testTime.testAndE2eMs ?? (time.tests + time.e2e + (testTime.subagentTestMs ?? 0) + (testTime.subagentE2eMs ?? 0)),
    },
    stages: raw.stages.map((s) => ({ stage: s.stage, ms: s.ms, tokens: tokensOf(s.tokens) })),
    testStages: (raw.testStages ?? []).map((s) => ({ stage: s.stage, ms: s.ms, testRuns: s.testRuns, e2eRuns: s.e2eRuns, testAndE2eMs: s.testAndE2eMs })),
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
    hookBlocks: (raw.hookBlocks ?? []).map((b) => ({ hookName: text(b.hookName), message: text(b.message), count: b.count })),
    tests: {
      test: { count: raw.tests.test.count, ms: raw.tests.test.ms },
      e2e: { count: raw.tests.e2e.count, ms: raw.tests.e2e.ms },
      runs: raw.tests.runs.map((r) => ({
        kind: r.kind,
        ...place({ ...r, name: r.kind }),
        ms: r.ms,
        ...(r.scope ? { scope: r.scope } : {}),
        ...(typeof r.failed === 'boolean' ? { failed: r.failed, red: r.red === true, background: r.background === true } : {}),
      })),
    },
    testRuns: { test: runNumbers(raw.testRuns?.test), e2e: runNumbers(raw.testRuns?.e2e) },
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
  add('Beside the kinds, not in their sum: the moments a subagent\'s test or E2E run covers that the kinds do not give to test or E2E runs, each moment counted once (E2E before tests).', '');
  add(`- Tests inside subagents: ${minutes(r.testTime.subagentTestMs)}`);
  add(`- E2E inside subagents: ${minutes(r.testTime.subagentE2eMs)}`);
  add(`- Test and E2E time in all: ${minutes(r.testTime.testAndE2eMs)}, ${percent(r.testTime.testAndE2eMs, elapsed)} of the elapsed time`);
  add('');

  if (r.change !== null) {
    add('## Stages', '');
    const stages = [...r.stages].sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage));
    add(table(['Stage', 'Minutes', 'Percent', 'Tokens'], stages.map((s) => [stageName(s.stage), minutes(s.ms), percent(s.ms, elapsed), num(tokenSum(s.tokens))])));

    add('## Test time by stage', '');
    add('Runs by the stage they start in, subagent runs included; the minutes are the test and E2E time in all inside the stage.', '');
    const testStages = [...r.testStages].sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage));
    add(table(
      ['Stage', 'Test runs', 'E2E runs', 'Test and E2E time', 'Percent of the stage'],
      testStages.map((s) => [stageName(s.stage), s.testRuns, s.e2eRuns, minutes(s.testAndE2eMs), percent(s.testAndE2eMs, s.ms)]),
    ));
  }

  add('## Tokens by kind', '');
  add(table(['Kind', 'Main sessions', 'Subagents', 'Total'], TOKEN_KINDS.map(([k, name]) => [name, num(r.tokens.main[k]), num(r.tokens.subagents[k]), num(r.tokens.total[k])])));

  add('## Sessions', '');
  add(table(
    ['Session', 'Start', 'End', 'Elapsed', 'Subagents', 'Tokens', 'Other changes'],
    r.sessions.map((s) => [s.id, s.start, s.end, minutes(s.elapsedMs), s.subagents, num(tokenSum(s.tokens)), s.otherChanges.map((o) => (o.ms === null ? o.name : `${o.name} (${minutes(o.ms)})`)).join(', ')]),
  ));

  add('## Subagents', '');
  add(table(
    ['Session', 'Type', 'Description', 'Stage', 'Duration', 'First context', 'Last context', 'Fresh input', 'Cache read', 'Cache write', 'Output'],
    r.subagents.map((s) => [s.sessionId, s.type, s.description, stageName(s.stage), duration(s.durationMs), num(s.firstContext), num(s.lastContext), num(s.tokens.input), num(s.tokens.cacheRead), num(s.tokens.cacheWrite), num(s.tokens.output)]),
  ));

  add('## Hooks', '');
  add(table(['Hook', 'Runs', 'Run time', 'Blocked calls', 'Turns kept going'], r.hooks.map((h) => [h.name, h.runs, duration(h.ms), h.blocked, h.keptTurns])));

  add('## Hook blocks', '');
  add('A blocked tool call counts once, from a hook blocking attachment or an error result starting `PreToolUse:<tool> hook error` or `PostToolUse:<tool> hook error`; the message is the first line of the block.', '');
  add(table(['Hook', 'Message', 'Count'], r.hookBlocks.map((b) => [b.hookName, b.message, b.count])));

  add('## Test and E2E runs', '');
  add('Subagent runs included. An E2E run runs `e2e-run.mjs` or `playwright test`, or a task named with `e2e`; a test run runs a common test runner. A background run lasts until its task notification.', '');
  add(table(['Kind', 'Runs', 'Time'], [
    ['test runs', r.tests.test.count, minutes(r.tests.test.ms)],
    ['E2E runs', r.tests.e2e.count, minutes(r.tests.e2e.ms)],
  ]));

  add('## Test runs', '');
  add('Subagent runs included. The scope is read from the path words of the run: full suite (no path word, or only `.` or `./...`), one file (one path word with a file extension), folder (path words without one), other (any other mix, a glob or a `$` variable).', '');
  const tr = r.testRuns;
  add(table(
    ['Scope', 'Test runs', 'Test time', 'E2E runs', 'E2E time'],
    SCOPES.map((sc) => [sc, tr.test.scopes[sc].count, minutes(tr.test.scopes[sc].ms), tr.e2e.scopes[sc].count, minutes(tr.e2e.scopes[sc].ms)]),
  ));
  add('Each log apart (the main session and each subagent), per kind, in run order. A failed run has an error result, or a task notification with the status `failed`.', '');
  add(table(['Count', 'Test runs', 'E2E runs', 'Rule'], [
    ['failed runs', tr.test.failed, tr.e2e.failed, 'an error result, or a notification with the status `failed`'],
    ['reruns without a write', tr.test.rerunsWithoutWrite, tr.e2e.rerunsWithoutWrite, 'the same command again with no Write, Edit, MultiEdit or NotebookEdit call between'],
    ['reruns after a failure', tr.test.rerunsAfterFailure, tr.e2e.rerunsAfterFailure, 'a run after a failed run of the same kind, with a write between'],
    ['of these narrowed', tr.test.narrowed, tr.e2e.narrowed, 'a narrower scope than the failed run: full suite, folder, one file'],
    ['red runs', tr.test.red, tr.e2e.red, 'a failed run after writes only to test files since the run before'],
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
