// Turns the records of one session (from logs.mjs) into time-ordered events. Every time is epoch ms. No prompt,
// answer, tool result or file content is kept, except the tool inputs (change matching needs them; render.mjs
// shows only masked and cut commands, paths and names).
//
// buildEvents(session) returns:
//   start, end           first and last record time (null without timed records)
//   cwd                  the first working folder (`cwd`) of the log's records (null when none has one)
//   modelCalls           [{ id, start, end, stopReason, tokens, context }] one per message.id: `start` is the time
//                        of the record before its first record (its own first record when none), `end` the time
//                        of its last record; `tokens` = { input, cacheRead, cacheWrite, output } taken once;
//                        `context` = input + cacheRead + cacheWrite
//   toolCalls            [{ id, name, input, start, end, isError, timedOut, background }] `start` is the tool_use
//                        record, `end` its tool_result record (null without a result); `timedOut` = an error result
//                        whose text contains `timed out`; `background` = the input has `run_in_background: true`
//   humanMessages        [{ time }] by the rule of design.md "Human messages"
//   taskNotifications    [{ time, toolUseId, status }] user records whose text starts with `<task-notification>`:
//                        background work (a background subagent, a background command or a monitor) ended;
//                        `toolUseId` and `status` are the `<tool-use-id>` and `<status>` tags (null without one),
//                        no other text is kept
//   assistantTurnEnds    [time] the end of every model call that did not stop for a tool call
//   hookRuns             [{ name, event, durationMs, start, end }] a hook record with `durationMs` ends at its record
//   hookBlocks           [{ hookName, hookEvent, time, toolUseId, message, source }] `source` is 'attachment' for a
//                        `hook_blocking_error` attachment (its `toolUseID`, the first line of its blocking error),
//                        'result' for an error tool result whose text starts with `PreToolUse:<tool> hook error` or
//                        `PostToolUse:<tool> hook error` (the call's id; the first line after `hook error: ` without
//                        its `[<command>]: ` part). One call can show both; waste.mjs counts it once
//   apiRetries           [{ start, retryInMs, end }] `api_error` system records
//   tokens               the sum of the model calls' tokens (this log only, subagents excluded)
//   subagents            [{ id, file, type, description, toolUseId, start, end, durationMs, firstContext,
//                        lastContext, tokens, total, unrecognised, events }] where `events` is buildEvents of the
//                        subagent log; read with readSubagents(session.file) unless `session.subagents` is given
import { readSubagents } from './logs.mjs';

const NOT_HUMAN_PREFIXES = [
  'Stop hook feedback:',
  '[Request interrupted',
  '<system-reminder>',
  '<command-name>',
  '<command-message>',
  '<task-notification>',
  '<local-command-',
];

/** Zero tokens. */
export const noTokens = () => ({ input: 0, cacheRead: 0, cacheWrite: 0, output: 0 });

/** Adds token objects into a new one. */
export function sumTokens(list) {
  const total = noTokens();
  for (const t of list) {
    total.input += t.input;
    total.cacheRead += t.cacheRead;
    total.cacheWrite += t.cacheWrite;
    total.output += t.output;
  }
  return total;
}

const num = (v) => (Number.isFinite(v) ? v : 0);
const timeOf = (record) => {
  const ms = typeof record.timestamp === 'string' ? Date.parse(record.timestamp) : NaN;
  return Number.isNaN(ms) ? null : ms;
};
const byStart = (a, b) => a.start - b.start;

const HOOK_ERROR = /^((PreToolUse|PostToolUse):[^\s]+) hook error(?::[ \t]*)?/;

/** The first line of a message without a leading `[<command>]: ` part ('' when empty). */
function firstLine(text) {
  const lines = String(text).split(/\r?\n/).map((l) => l.trim());
  for (let line of lines) {
    if (line.startsWith('[')) {
      const cut = line.indexOf(']: ');
      if (cut !== -1) line = line.slice(cut + 3).trim();
      else if (line.endsWith(']:')) line = '';
    }
    if (line) return line;
  }
  return '';
}

/** The hook block that an error result's text shows, or null: { hookName, hookEvent, message }. */
export function hookErrorOf(text) {
  const t = String(text ?? '').trimStart();
  const m = HOOK_ERROR.exec(t);
  if (!m) return null;
  return { hookName: m[1], hookEvent: m[2], message: firstLine(t.slice(m[0].length)) || null };
}

/** The text of one tag of a task notification, or null. */
function tagOf(text, tag) {
  const m = new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(text);
  return m ? m[1].trim() || null : null;
}

function tokensOf(usage) {
  const u = usage && typeof usage === 'object' ? usage : {};
  return {
    input: num(u.input_tokens),
    cacheRead: num(u.cache_read_input_tokens),
    cacheWrite: num(u.cache_creation_input_tokens),
    output: num(u.output_tokens),
  };
}

function resultText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((b) => (typeof b?.text === 'string' ? b.text : '')).join('\n');
  return '';
}

/** The text of a user record's message: its string content or its first text block ('' when none). */
function userText(record) {
  const content = record.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.find((b) => b?.type === 'text')?.text ?? '';
  return '';
}

/** True when a user record tells the agent that background work ended. */
export function isTaskNotification(record) {
  if (record.type !== 'user') return false;
  const content = record.message?.content;
  if (Array.isArray(content) && content.some((b) => b?.type === 'tool_result')) return false;
  return userText(record).trimStart().startsWith('<task-notification>');
}

/** True when a user record is a message typed by a human (design.md "Human messages"). */
export function isHumanMessage(record) {
  if (record.type !== 'user' || record.isMeta || record.isCompactSummary) return false;
  const content = record.message?.content;
  let text;
  if (typeof content === 'string') text = content;
  else if (Array.isArray(content)) {
    if (content.length === 0 || content.some((b) => b?.type === 'tool_result')) return false;
    text = content.find((b) => b?.type === 'text')?.text ?? '';
  } else return false;
  const trimmed = text.trimStart();
  return !NOT_HUMAN_PREFIXES.some((p) => trimmed.startsWith(p));
}

/**
 * The events of one session log (main or subagent).
 * @param {{ file?: string, records: object[], subagents?: object[] }} session from readSession or readSubagents
 * @param {{ withSubagents?: boolean }} [options] `withSubagents: false` skips the subagents (used for subagents)
 */
export function buildEvents(session, { withSubagents = true } = {}) {
  const calls = new Map(); // message.id -> model call
  const toolCalls = [];
  const toolById = new Map();
  const humanMessages = [];
  const taskNotifications = [];
  const hookRuns = [];
  const hookBlocks = [];
  const apiRetries = [];
  let start = null;
  let end = null;
  let cwd = null;
  let previous = null; // time of the last timed record before the current one

  for (const record of session.records) {
    const time = timeOf(record);
    if (time === null) continue;
    if (start === null || time < start) start = time;
    if (end === null || time > end) end = time;
    if (cwd === null && typeof record.cwd === 'string' && record.cwd) cwd = record.cwd;

    if (record.type === 'assistant' && record.message && typeof record.message === 'object') {
      const message = record.message;
      const id = message.id ?? record.uuid;
      let call = calls.get(id);
      if (!call) {
        const tokens = tokensOf(message.usage);
        call = {
          id,
          start: previous ?? time,
          end: time,
          stopReason: null,
          tokens,
          context: tokens.input + tokens.cacheRead + tokens.cacheWrite,
        };
        calls.set(id, call);
      }
      call.end = Math.max(call.end, time);
      if (message.stop_reason) call.stopReason = message.stop_reason;
      for (const block of Array.isArray(message.content) ? message.content : []) {
        if (block?.type !== 'tool_use' || !block.id || toolById.has(block.id)) continue;
        const tool = {
          id: block.id,
          name: typeof block.name === 'string' ? block.name : 'unknown',
          input: block.input && typeof block.input === 'object' ? block.input : {},
          start: time,
          end: null,
          isError: false,
          timedOut: false,
          background: block.input?.run_in_background === true,
        };
        toolCalls.push(tool);
        toolById.set(block.id, tool);
      }
    } else if (record.type === 'user') {
      const content = record.message?.content;
      if (Array.isArray(content) && content.some((b) => b?.type === 'tool_result')) {
        for (const block of content) {
          const tool = block?.type === 'tool_result' ? toolById.get(block.tool_use_id) : null;
          if (!tool || tool.end !== null) continue;
          tool.end = time;
          tool.isError = block.is_error === true;
          if (!tool.isError) continue;
          const text = resultText(block.content);
          tool.timedOut = /timed out/i.test(text);
          const hook = hookErrorOf(text);
          if (hook) hookBlocks.push({ hookName: hook.hookName, hookEvent: hook.hookEvent, time, toolUseId: tool.id, message: hook.message, source: 'result' });
        }
      } else if (isHumanMessage(record)) {
        humanMessages.push({ time });
      } else if (isTaskNotification(record)) {
        const text = userText(record);
        taskNotifications.push({ time, toolUseId: tagOf(text, 'tool-use-id'), status: tagOf(text, 'status') });
      }
    } else if (record.type === 'attachment' && record.attachment && typeof record.attachment === 'object') {
      const a = record.attachment;
      if (a.type === 'hook_blocking_error') {
        const raw = a.blockingError && typeof a.blockingError === 'object' ? a.blockingError.blockingError : a.blockingError;
        hookBlocks.push({
          hookName: a.hookName ?? 'unknown',
          hookEvent: a.hookEvent ?? 'unknown',
          time,
          toolUseId: typeof a.toolUseID === 'string' ? a.toolUseID : null,
          message: typeof raw === 'string' ? firstLine(raw) || null : null,
          source: 'attachment',
        });
      } else if (typeof a.hookName === 'string' && Number.isFinite(a.durationMs)) {
        hookRuns.push({
          name: a.hookName,
          event: a.hookEvent ?? a.hookName.split(':')[0],
          durationMs: a.durationMs,
          start: time - a.durationMs,
          end: time,
        });
      }
    } else if (record.type === 'system' && record.subtype === 'api_error') {
      const retryInMs = num(record.retryInMs);
      apiRetries.push({ start: time, retryInMs, end: time + retryInMs });
    }
    previous = time;
  }

  const modelCalls = [...calls.values()].sort(byStart);
  const events = {
    start,
    end,
    cwd,
    modelCalls,
    toolCalls: toolCalls.sort(byStart),
    humanMessages: humanMessages.sort((a, b) => a.time - b.time),
    taskNotifications: taskNotifications.sort((a, b) => a.time - b.time),
    assistantTurnEnds: modelCalls
      .filter((c) => c.stopReason !== 'tool_use')
      .map((c) => c.end)
      .sort((a, b) => a - b),
    hookRuns: hookRuns.sort((a, b) => a.end - b.end),
    hookBlocks: hookBlocks.sort((a, b) => a.time - b.time),
    apiRetries: apiRetries.sort(byStart),
    tokens: sumTokens(modelCalls.map((c) => c.tokens)),
    subagents: [],
  };

  if (withSubagents) {
    const raw = session.subagents ?? (session.file ? readSubagents(session.file) : []);
    events.subagents = raw.map(subagentOf).sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  }
  return events;
}

function subagentOf(raw) {
  const events = buildEvents(raw, { withSubagents: false });
  const calls = events.modelCalls;
  return {
    id: raw.id,
    file: raw.file ?? null,
    type: raw.type ?? 'unknown',
    description: raw.description ?? null,
    toolUseId: raw.toolUseId ?? null,
    start: events.start,
    end: events.end,
    durationMs: events.start === null ? 0 : events.end - events.start,
    firstContext: calls.length ? calls[0].context : 0,
    lastContext: calls.length ? calls[calls.length - 1].context : 0,
    tokens: events.tokens,
    total: raw.total ?? 0,
    unrecognised: raw.unrecognised ?? 0,
    events,
  };
}
