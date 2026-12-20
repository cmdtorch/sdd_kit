// The comparison of two JSON results (profile.json, format 1 or 2) of the session profiler (design.md "Result format").
//
//   readResult(file, fail)  the parsed result of a file, or fail(message) naming the file
//   labelOf(result, file)   the column label: the change name with the kit version in brackets, or the file name
//   compareRows(base, next) the rows: metric, base value, new value and unit (null value: the metric is missing)
//   toComparison(...)       the Markdown output: a note when the format versions or the break thresholds differ,
//                           then the table
//
// Format 2 counts the elapsed time, the kinds of time, the test and E2E rows and the hook blocks differently from
// format 1, and adds the test and E2E rows; a format-1 result has no value for them. Two results of different
// versions are still compared, with a note.
// A row is `grown` when its new value is more than 10 % above a non-zero base value. The comparison never fails
// because a metric grew; only an unreadable result is an error.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { KINDS } from './timeline.mjs';
import { STAGES } from './change.mjs';
import { FORMAT, WASTE_KINDS } from './render.mjs';

/** The format versions the comparison reads; FORMAT is the version that report writes. */
export const KNOWN_FORMATS = [1, FORMAT];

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

const STAGE_NAMES = { start: 'start', questions: 'questions', specs: 'specs', tasks: 'tasks', apply: 'apply', e2e: 'E2E', verify: 'verify', archive: 'archive' };

const TOKEN_KINDS = [
  ['input', 'fresh input'],
  ['cacheRead', 'cache read'],
  ['cacheWrite', 'cache write'],
  ['output', 'output'],
];

const MINUS = '−';

/**
 * Reads a result file; calls `fail(message)` (which throws) when the file is missing, not valid JSON or of an
 * unknown format version.
 * @param {string} file
 * @param {(message: string) => never} fail
 */
export function readResult(file, fail) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    fail(`cannot read the result file ${file}`);
  }
  let result;
  try {
    result = JSON.parse(text);
  } catch {
    fail(`the result file ${file} is not valid JSON`);
  }
  if (result === null || typeof result !== 'object' || Array.isArray(result)) fail(`the result file ${file} is not a profiler result`);
  if (!KNOWN_FORMATS.includes(result.format)) {
    const version = result.format === undefined ? 'none' : JSON.stringify(result.format);
    fail(`the result file ${file} has format version ${version}; known: ${KNOWN_FORMATS.join(', ')}`);
  }
  return result;
}

/** The label of a value column. */
export function labelOf(result, file) {
  if (!result.change) return basename(file);
  return result.kitVersion ? `${result.change} (${result.kitVersion})` : result.change;
}

const value = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const sum = (list, key) => (Array.isArray(list) ? list.reduce((s, item) => s + (value(item?.[key]) ?? 0), 0) : null);
const stageMs = (result, stage) => value((result.stages ?? []).find((s) => s?.stage === stage)?.ms);

/**
 * The rows of the comparison, in a fixed order; a stage appears when one of the results has it.
 * @returns {Array<{ metric: string, unit: 'ms'|'count', base: number|null, next: number|null }>}
 */
export function compareRows(base, next) {
  const rows = [];
  const add = (metric, unit, of) => rows.push({ metric, unit, base: of(base), next: of(next) });

  add('elapsed time', 'ms', (r) => value(r.elapsedMs));
  // a kind added after a result was written (`background`) is 0 in that result
  const kindMs = (r, k) => value(r.time?.[k]) ?? (k === 'background' && r.time && typeof r.time === 'object' ? 0 : null);
  for (const k of KINDS) add(`time: ${KIND_NAMES[k] ?? k}`, 'ms', (r) => kindMs(r, k));
  // the test and E2E rows: a format-1 result has no value for them
  const v2 = (of) => (r) => (r.format === 1 ? null : value(of(r)));
  add('time: tests inside subagents', 'ms', v2((r) => r.testTime?.subagentTestMs));
  add('time: E2E inside subagents', 'ms', v2((r) => r.testTime?.subagentE2eMs));
  add('time: test and E2E in all', 'ms', v2((r) => r.testTime?.testAndE2eMs));
  const stagesOf = (r) => (Array.isArray(r.stages) ? r.stages.map((s) => s?.stage) : []);
  const present = new Set([...stagesOf(base), ...stagesOf(next)]);
  const ordered = [...STAGES.filter((s) => present.has(s)), ...[...present].filter((s) => s && !STAGES.includes(s))];
  for (const s of ordered) add(`stage: ${STAGE_NAMES[s] ?? s}`, 'ms', (r) => stageMs(r, s));
  for (const [k, name] of TOKEN_KINDS) add(`tokens: ${name}`, 'count', (r) => value(r.tokens?.total?.[k]));
  add('subagents', 'count', (r) => (Array.isArray(r.subagents) ? r.subagents.length : null));
  add('test runs', 'count', v2((r) => r.testRuns?.test?.count));
  add('E2E runs', 'count', v2((r) => r.testRuns?.e2e?.count));
  const both = (r, key) => (r.testRuns ? (value(r.testRuns.test?.[key]) ?? 0) + (value(r.testRuns.e2e?.[key]) ?? 0) : null);
  add('reruns after a failure', 'count', v2((r) => both(r, 'rerunsAfterFailure')));
  add('red runs', 'count', v2((r) => both(r, 'red')));
  for (const [key, title] of WASTE_KINDS) {
    add(`waste count: ${title}`, 'count', (r) => value(r.waste?.[key]?.count));
    const unit = (base.waste?.[key]?.unit ?? next.waste?.[key]?.unit) === 'tokens' ? 'count' : 'ms';
    add(`waste cost: ${title}`, unit, (r) => value(r.waste?.[key]?.cost));
  }
  add('hook blocks', 'count', (r) => sum(r.hooks, 'blocked'));
  add('kept turns', 'count', (r) => sum(r.hooks, 'keptTurns'));
  return rows;
}

/** A number with a space between thousands: 1 150 000. */
const num = (v) => Math.round(v).toLocaleString('en-US').replace(/,/g, ' ');
const show = (unit, v) => (unit === 'ms' ? `${(v / 60000).toFixed(1)} min` : num(v));

/** A signed difference with a real minus sign; zero has no sign. */
function signed(text) {
  if (/^-?0(\.0+)?( |$)/.test(text)) return text.replace(/^-/, '');
  return text.startsWith('-') ? `${MINUS}${text.slice(1)}` : `+${text}`;
}

/** The cells of a row: base value, new value, difference, percent and mark. */
export function rowCells({ unit, base, next }) {
  const missing = '—';
  const baseCell = base === null ? missing : show(unit, base);
  const nextCell = next === null ? missing : show(unit, next);
  if (base === null || next === null) return [baseCell, nextCell, missing, missing, ''];
  const difference = signed(show(unit, next - base));
  const percent = base > 0 ? signed(`${Math.round(((next - base) / base) * 100)} %`) : missing;
  const grown = base > 0 && next * 10 > base * 11; // more than 10 % above the base, exact for whole numbers
  return [baseCell, nextCell, difference, percent, grown ? 'grown' : ''];
}

const cell = (v) => String(v).replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ');

/**
 * The Markdown comparison of two results.
 * @param {{ base: object, baseFile: string, next: object, nextFile: string }} input
 */
export function toComparison({ base, baseFile, next, nextFile }) {
  const out = ['# Profile comparison', ''];
  if (base.format !== next.format) {
    out.push(
      `Note: the results have different format versions (base: ${base.format}, new: ${next.format}), so the elapsed time, the kinds of time, the test and E2E rows and the hook blocks are counted differently.`,
      '',
    );
  }
  const baseBreak = value(base.thresholds?.breakAfterMs);
  const nextBreak = value(next.thresholds?.breakAfterMs);
  if (baseBreak !== nextBreak) {
    const minutes = (ms) => (ms === null ? 'unknown' : `${num(ms / 60000)} min`);
    out.push(
      `Note: the results use different break thresholds (base: ${minutes(baseBreak)}, new: ${minutes(nextBreak)}), so the waiting and break rows use different thresholds.`,
      '',
    );
  }
  const head = ['metric', `base: ${labelOf(base, baseFile)}`, `new: ${labelOf(next, nextFile)}`, 'difference', 'percent', 'mark'];
  out.push(`| ${head.map(cell).join(' | ')} |`, `|${head.map(() => '---').join('|')}|`);
  for (const row of compareRows(base, next)) out.push(`| ${[row.metric, ...rowCells(row)].map(cell).join(' | ')} |`);
  return `${out.join('\n')}\n`;
}
