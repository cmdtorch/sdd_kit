// Hook counts, token totals, the seven kinds of waste and the two top lists of a report. Pure:
// it reads the events of session.mjs and returns plain objects. Records of subagents count everywhere here.
//
// `eventsList` holds the main sessions of a report. Each entry is either the events of buildEvents(session), or
// `{ sessionId, events, range }` where `range` = [start, end] (epoch ms) is the session's counted part. Without a
// range the whole session counts. An entry may also hold `inRange(t)`, a test of a moment that replaces the range
// (profile.mjs passes the spans of the change of change.mjs inSpans). An item of a main session counts when its
// time is inside the range: a tool call by its start, a model call, hook run or hook block by its end. A subagent
// counts as a whole when it starts inside the range.
//
// Labels hold only a tool name, a file path or a shell command (the caller masks and cuts them); never a prompt,
// an answer, a tool result or other tool input.
import { sumTokens, noTokens } from './session.mjs';
import { classifyCommand } from './timeline.mjs';

/** The fixed thresholds of the report (clarifications Q17); a change of one is a new format version. */
export const THRESHOLDS = Object.freeze({
  smallTaskOutput: 2000, // a small subagent task writes fewer output tokens than this ...
  smallTaskContext: 30000, // ... and starts with a context larger than this
  slowCallMs: 120000, // a slow model call takes longer than this ...
  slowCallOutput: 200, // ... and writes fewer output tokens than this
  contextGrowth: 20000, // large context growth after one tool result
  examples: 10, // examples per kind of waste
  top: 10, // places in each top list
});

const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
const SHELL_TOOLS = new Set(['Bash', 'PowerShell']);
const SUBAGENT_TOOLS = new Set(['Agent', 'Task']);

/** 'e2e' for an E2E run, 'test' for a common test runner, else null (the rule of "Test and E2E runs"). */
export const defaultClassify = classifyCommand;

const tokenSum = (t) => t.input + t.cacheRead + t.cacheWrite + t.output;
const pathOf = (tool) => {
  const p = tool.input?.file_path ?? tool.input?.notebook_path;
  return typeof p === 'string' ? p : null;
};
const commandOf = (tool) => (SHELL_TOOLS.has(tool.name) && typeof tool.input?.command === 'string' ? tool.input.command : null);
/** The label of a tool call: its shell command, else its file path, else its name. */
const labelOf = (tool) => commandOf(tool)?.trim() ?? pathOf(tool) ?? tool.name;
const durationOf = (tool) => (tool.end === null ? 0 : Math.max(0, tool.end - tool.start));

/**
 * The logs of a report: every main session (limited to its counted part) and every subagent that starts inside it.
 * @returns {Array<{ sessionId: string|null, agentId: string|null, events: object, inRange: (t: number|null) => boolean }>}
 */
function logsOf(eventsList) {
  const logs = [];
  for (const entry of eventsList ?? []) {
    const events = entry?.events ?? entry;
    if (!events || !Array.isArray(events.modelCalls)) continue;
    const sessionId = entry.sessionId ?? null;
    const range = Array.isArray(entry.range) ? entry.range : null;
    const inRange =
      typeof entry.inRange === 'function'
        ? (t) => t !== null && entry.inRange(t)
        : range ? (t) => t !== null && t >= range[0] && t <= range[1] : () => true;
    logs.push({ sessionId, agentId: null, subagent: null, events, inRange });
    for (const sub of events.subagents ?? []) {
      if ((range || entry.inRange) && !inRange(sub.start)) continue;
      logs.push({ sessionId, agentId: sub.id ?? null, subagent: sub, events: sub.events, inRange: () => true });
    }
  }
  return logs;
}

const toolsOf = (log) => log.events.toolCalls.filter((t) => log.inRange(t.start));
const modelCallsOf = (log) => log.events.modelCalls.filter((c) => log.inRange(c.end));

const CALL_EVENTS = new Set(['PreToolUse', 'PostToolUse']);

/**
 * The hook blocks of the counted part, one per blocked tool call: a call blocked by a `PreToolUse` or `PostToolUse`
 * hook can show both a `hook_blocking_error` attachment and an error result with the same tool-use id; it counts
 * once, with the message of the result (the attachment's when there is no result). Other blocks (Stop,
 * SubagentStop) count each.
 * @returns {Array<{ hookName: string, hookEvent: string, message: string|null }>}
 */
function blocksOf(eventsList) {
  const blocks = [];
  for (const log of logsOf(eventsList)) {
    const byCall = new Map();
    for (const block of log.events.hookBlocks ?? []) {
      if (!log.inRange(block.time)) continue;
      const key = CALL_EVENTS.has(block.hookEvent) && block.toolUseId ? block.toolUseId : null;
      const seen = key === null ? null : byCall.get(key);
      if (seen) {
        if (block.message && (!seen.message || (block.source === 'result' && seen.source !== 'result'))) {
          seen.message = block.message;
          seen.source = block.source;
        }
        continue;
      }
      const entry = { hookName: block.hookName, hookEvent: block.hookEvent, message: block.message ?? null, source: block.source };
      if (key !== null) byCall.set(key, entry);
      blocks.push(entry);
    }
  }
  return blocks;
}

/**
 * Hook counts per hook name, longest run time first: runs, run time `ms`, `blocked` (tool calls blocked by a
 * PreToolUse or PostToolUse hook, once per call) and `keptTurns` (Stop or SubagentStop blocks).
 * @returns {Array<{ name: string, runs: number, ms: number, blocked: number, keptTurns: number }>}
 */
export function hookStats(eventsList) {
  const byName = new Map();
  const get = (name) => {
    if (!byName.has(name)) byName.set(name, { name, runs: 0, ms: 0, blocked: 0, keptTurns: 0 });
    return byName.get(name);
  };
  for (const log of logsOf(eventsList)) {
    for (const run of log.events.hookRuns ?? []) {
      if (!log.inRange(run.end)) continue;
      const h = get(run.name);
      h.runs += 1;
      h.ms += run.durationMs;
    }
  }
  for (const block of blocksOf(eventsList)) {
    const h = get(block.hookName);
    if (CALL_EVENTS.has(block.hookEvent)) h.blocked += 1;
    else if (block.hookEvent === 'Stop' || block.hookEvent === 'SubagentStop') h.keptTurns += 1;
  }
  return [...byName.values()].sort((a, b) => b.ms - a.ms || a.name.localeCompare(b.name));
}

/**
 * The hook blocks by hook name and message (the first line of the block message, not masked or cut: the caller
 * masks and cuts it), most frequent first; a blocked call counts once (see hookStats).
 * @returns {Array<{ hookName: string, message: string|null, count: number }>}
 */
export function hookBlockList(eventsList) {
  const rows = new Map();
  for (const block of blocksOf(eventsList)) {
    const key = JSON.stringify([block.hookName, block.message]);
    if (!rows.has(key)) rows.set(key, { hookName: block.hookName, message: block.message, count: 0 });
    rows.get(key).count += 1;
  }
  return [...rows.values()].sort((a, b) => b.count - a.count || a.hookName.localeCompare(b.hookName));
}

/** Tokens by kind of the main sessions' model calls, of their subagents, and in total. */
export function tokenTotals(eventsList) {
  const main = [];
  const subs = [];
  for (const log of logsOf(eventsList)) {
    const tokens = modelCallsOf(log).map((c) => c.tokens);
    (log.subagent ? subs : main).push(...tokens);
  }
  const m = main.length ? sumTokens(main) : noTokens();
  const s = subs.length ? sumTokens(subs) : noTokens();
  return { main: m, subagents: s, total: sumTokens([m, s]) };
}

/**
 * Context growth after each tool call of a log: the context of the next model call (the first that starts at or
 * after the result) minus the context of the model call that made the tool call. Null without both calls.
 * Parallel tool calls of one model call share the same growth.
 */
function growthOf(log) {
  const calls = log.events.modelCalls;
  const growth = new Map();
  for (const tool of log.events.toolCalls) {
    if (tool.end === null) continue;
    let maker = calls.find((c) => c.start < tool.start && tool.start <= c.end);
    if (!maker) maker = calls.filter((c) => c.end <= tool.start).at(-1);
    const next = calls.find((c) => c.start >= tool.end && c !== maker);
    if (maker && next) growth.set(tool, next.context - maker.context);
  }
  return growth;
}

function kind(unit, threshold, items) {
  const sorted = [...items].sort((a, b) => b.cost - a.cost || a.start - b.start);
  return {
    count: items.length,
    cost: items.reduce((sum, x) => sum + x.cost, 0),
    unit,
    ...(threshold ? { threshold } : {}),
    examples: sorted.slice(0, THRESHOLDS.examples),
  };
}

const example = (log, tool, cost) => ({
  sessionId: log.sessionId,
  agentId: log.agentId,
  name: tool.name,
  label: labelOf(tool),
  start: tool.start,
  cost,
});

/**
 * The seven kinds of waste, each { count, cost, unit: 'ms'|'tokens', threshold?, examples (at most ten, largest
 * cost first: { sessionId, agentId, name, label, start, cost }) }.
 * - repeatedReads: a Read of the same path, offset and limit with no write tool call on that path between (a shell
 *   command is never a write); costs the context growth after the repeat.
 * - repeatedTests: the same trimmed test or E2E command with no write tool call between; costs the repeat's time.
 * - failedCalls: tool results marked as an error (timed-out commands too); cost their time.
 * - timedOut: shell commands whose error result says `timed out`; cost their time.
 * - smallTasks: subagents under THRESHOLDS.smallTaskOutput output tokens with a first context over
 *   THRESHOLDS.smallTaskContext; cost their total tokens.
 * - slowCalls: model calls over THRESHOLDS.slowCallMs with under THRESHOLDS.slowCallOutput output tokens; cost
 *   their time.
 * - contextGrowth: tool calls after whose result the context grows by over THRESHOLDS.contextGrowth; cost the growth.
 * @param {{ classify?: (command: string) => ('e2e'|'test'|null) }} [options]
 */
export function findWaste(eventsList, { classify = defaultClassify } = {}) {
  const found = {
    repeatedReads: [],
    repeatedTests: [],
    failedCalls: [],
    timedOut: [],
    smallTasks: [],
    slowCalls: [],
    contextGrowth: [],
  };
  for (const log of logsOf(eventsList)) {
    const growth = growthOf(log);
    const reads = new Map(); // key -> path
    const tests = new Set();
    for (const tool of toolsOf(log)) {
      const path = pathOf(tool);
      if (WRITE_TOOLS.has(tool.name)) {
        tests.clear();
        for (const [key, p] of reads) if (p === path) reads.delete(key);
      } else if (tool.name === 'Read' && path !== null) {
        const key = JSON.stringify([path, tool.input.offset ?? null, tool.input.limit ?? null]);
        if (reads.has(key)) found.repeatedReads.push(example(log, tool, Math.max(0, growth.get(tool) ?? 0)));
        else reads.set(key, path);
      }
      const command = commandOf(tool);
      if (command !== null) {
        const k = classify(command);
        if (k === 'test' || k === 'e2e') {
          const key = command.trim();
          if (tests.has(key)) found.repeatedTests.push(example(log, tool, durationOf(tool)));
          else tests.add(key);
        }
        if (tool.timedOut) found.timedOut.push(example(log, tool, durationOf(tool)));
      }
      if (tool.isError) found.failedCalls.push(example(log, tool, durationOf(tool)));
      const g = growth.get(tool);
      if (g !== undefined && g > THRESHOLDS.contextGrowth) found.contextGrowth.push(example(log, tool, g));
    }
    for (const call of modelCallsOf(log)) {
      const ms = call.end - call.start;
      if (ms > THRESHOLDS.slowCallMs && call.tokens.output < THRESHOLDS.slowCallOutput) {
        found.slowCalls.push({ sessionId: log.sessionId, agentId: log.agentId, name: 'model', label: 'model call', start: call.start, cost: ms });
      }
    }
    const sub = log.subagent;
    if (sub && sub.tokens.output < THRESHOLDS.smallTaskOutput && sub.firstContext > THRESHOLDS.smallTaskContext) {
      found.smallTasks.push({
        sessionId: log.sessionId,
        agentId: log.agentId,
        name: sub.type,
        label: sub.description ?? sub.type,
        start: sub.start,
        cost: tokenSum(sub.tokens),
      });
    }
  }
  const n = (v) => v.toLocaleString('en-US').replace(/,/g, ' ');
  return {
    repeatedReads: kind('tokens', null, found.repeatedReads),
    repeatedTests: kind('ms', null, found.repeatedTests),
    failedCalls: kind('ms', null, found.failedCalls),
    timedOut: kind('ms', null, found.timedOut),
    smallTasks: kind(
      'tokens',
      `under ${n(THRESHOLDS.smallTaskOutput)} output tokens and a starting context over ${n(THRESHOLDS.smallTaskContext)} tokens`,
      found.smallTasks,
    ),
    slowCalls: kind(
      'ms',
      `over ${THRESHOLDS.slowCallMs / 60000} min and under ${n(THRESHOLDS.slowCallOutput)} output tokens`,
      found.slowCalls,
    ),
    contextGrowth: kind('tokens', `over ${n(THRESHOLDS.contextGrowth)} tokens from one tool result`, found.contextGrowth),
  };
}

/**
 * The most expensive places: `byTime` = the ten longest tool calls or subagents (an Agent/Task call is shown as its
 * subagent, not as a tool call), `byTokens` = the ten subagents (total tokens) or tool calls (context growth, when
 * positive) with the most tokens. Items: { kind: 'tool'|'subagent', name, label, sessionId, agentId, start, ms }
 * or { ..., tokens }; the caller adds the stage from `start`.
 */
export function topLists(eventsList) {
  const byTime = [];
  const byTokens = [];
  for (const log of logsOf(eventsList)) {
    const growth = growthOf(log);
    for (const tool of toolsOf(log)) {
      const base = { kind: 'tool', name: tool.name, label: labelOf(tool), sessionId: log.sessionId, agentId: log.agentId, start: tool.start };
      if (!SUBAGENT_TOOLS.has(tool.name)) byTime.push({ ...base, ms: durationOf(tool) });
      const g = growth.get(tool);
      if (g !== undefined && g > 0) byTokens.push({ ...base, tokens: g });
    }
    const sub = log.subagent;
    if (sub) {
      const base = { kind: 'subagent', name: sub.type, label: sub.description ?? sub.type, sessionId: log.sessionId, agentId: log.agentId, start: sub.start };
      byTime.push({ ...base, ms: sub.durationMs });
      byTokens.push({ ...base, tokens: tokenSum(sub.tokens) });
    }
  }
  const top = (list, field) =>
    list.sort((a, b) => b[field] - a[field] || (a.start ?? 0) - (b.start ?? 0)).slice(0, THRESHOLDS.top);
  return { byTime: top(byTime, 'ms'), byTokens: top(byTokens, 'tokens') };
}
