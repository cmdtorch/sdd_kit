// Test runs by scope, reruns and red runs (spec requirements "Test runs by scope", "Reruns" and "Red runs"). Pure:
// it reads the events of session.mjs and returns plain objects. Subagent runs count, each log apart.
//
//   SCOPES                                   the scopes, widest first
//   scopeOf(words)                           the scope of a run from the words of timeline.mjs runCommand
//   isTestFile(path)                         true for a test file path
//   testRunStats(eventsList, { testCommands }) counts, minutes, reruns and red runs per kind, and every run
//
// `eventsList` has the shape of waste.mjs: each entry is the events of buildEvents(session), or
// `{ sessionId, events, range }` with `range` = [start, end] (epoch ms), or `{ sessionId, events, ranges }` with
// several such spans; an entry may also hold `inRange(t)`, a test of a moment that replaces them (as in waste.mjs).
// A main-session tool call counts when its start is inside the range (or one of the spans); a subagent counts as a
// whole when it starts inside it. Without a range the whole session counts.
import { runCommand } from './timeline.mjs';

/** The scopes of a run, widest first. */
export const SCOPES = ['full suite', 'one file', 'folder', 'other'];

/** Narrowness of the comparable scopes: a larger number is narrower; `other` compares with none. */
const NARROWNESS = { 'full suite': 0, folder: 1, 'one file': 2 };

const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
const SHELL_TOOLS = new Set(['Bash', 'PowerShell']);

// Options whose next word is their value, not a path: node options with a value, then the runners' config,
// reporter, name and project options (task 5.2).
const OPTIONS_WITH_VALUE = new Set([
  '--import',
  '-r',
  '--require',
  '--loader',
  '--experimental-loader',
  '--test-name-pattern',
  '--test-skip-pattern',
  '--test-reporter',
  '--test-reporter-destination',
  '--test-concurrency',
  '--test-shard',
  '-c',
  '--config',
  '--reporter',
  '-k',
  '-m',
  '--grep',
  '-g',
  '--project',
  '-t',
]);

/** A redirection word (`>`, `2>`, `>>`, `&>`, `<`, `>out.log`, `2>&1`); `alone` when its target is the next word. */
const REDIRECTION = /^(?:\d*|&)(?:>>?|<)(&?)(.*)$/;

/** A file extension on the last path segment (starts with a letter, so `1.5` is no file). */
const EXTENSION = /\.[A-Za-z][A-Za-z0-9]*$/;

/** A path word without its test-name (`::name`) and line (`:12`, `:12:3`) suffixes. */
const withoutSuffix = (word) => word.replace(/::.*$/, '').replace(/:\d+(?::\d+)?$/, '');
const lastSegment = (path) => path.replace(/\/+$/, '').split('/').pop();

/**
 * The scope of a run from the words after its runner (`runCommand(command).words` of timeline.mjs): path words
 * (a word with `/` or a file extension, `::name` and `:line` suffixes cut) give the scope; options, their values and
 * redirections are no path words. `full suite`: no path word, or only `.` and `./...`; `one file`: one path word
 * whose last segment has a file extension; `folder`: path words without one; `other`: any other mix, a glob or a
 * `$` variable.
 * @param {string[]} words
 * @returns {'full suite'|'one file'|'folder'|'other'}
 */
export function scopeOf(words) {
  const paths = [];
  let other = false;
  const list = Array.isArray(words) ? words : [];
  for (let k = 0; k < list.length; k += 1) {
    const word = list[k];
    if (typeof word !== 'string' || !word || word === '--') continue;
    const redirect = REDIRECTION.exec(word);
    if (redirect && /[<>]/.test(word)) {
      if (!redirect[1] && !redirect[2]) k += 1; // the target is the next word
      continue;
    }
    if (word.startsWith('-')) {
      if (!word.includes('=') && OPTIONS_WITH_VALUE.has(word)) k += 1;
      continue;
    }
    if (word.includes('$') || /[*?[]/.test(word)) {
      other = true;
      continue;
    }
    const path = withoutSuffix(word);
    if (path === '.' || path === './...') {
      paths.push({ suite: true });
      continue;
    }
    if (path.includes('/') || EXTENSION.test(path)) paths.push({ file: EXTENSION.test(lastSegment(path)) });
  }
  if (other) return 'other';
  const real = paths.filter((p) => !p.suite);
  if (!real.length) return 'full suite';
  if (real.length !== paths.length) return 'other';
  if (real.length === 1 && real[0].file) return 'one file';
  if (real.every((p) => !p.file)) return 'folder';
  return 'other';
}

const TEST_SEGMENTS = new Set(['test', 'tests', 'spec', '__tests__', 'e2e']);

/**
 * True for a test file: a folder segment `test`, `tests`, `spec`, `__tests__` or `e2e`, or a file name with the word
 * `test` or `spec` (`a.test.mjs`, `test_a.py`, `a_test.go`, `a.spec.ts`).
 * @param {unknown} path
 */
export function isTestFile(path) {
  if (typeof path !== 'string' || !path) return false;
  const segments = path.toLowerCase().split(/[\\/]+/).filter(Boolean);
  const name = segments.pop() ?? '';
  if (segments.some((s) => TEST_SEGMENTS.has(s))) return true;
  return name.split(/[^a-z0-9]+/).some((w) => w === 'test' || w === 'spec');
}

const pathOf = (tool) => {
  const p = tool.input?.file_path ?? tool.input?.notebook_path;
  return typeof p === 'string' ? p : null;
};
const commandOf = (tool) => (SHELL_TOOLS.has(tool.name) && typeof tool.input?.command === 'string' ? tool.input.command : null);

/** The spans of an entry as a test of a time, or null when the whole session counts. */
function inRangeOf(entry) {
  if (typeof entry.inRange === 'function') return (t) => t !== null && t !== undefined && entry.inRange(t);
  const spans = Array.isArray(entry.ranges) ? entry.ranges : Array.isArray(entry.range) ? [entry.range] : null;
  if (!spans) return () => true;
  return (t) => t !== null && t !== undefined && spans.some((s) => Array.isArray(s) && t >= s[0] && t <= s[1]);
}

/** The logs of a report: every main session (its counted part) and every subagent that starts inside it. */
function logsOf(eventsList) {
  const logs = [];
  for (const entry of eventsList ?? []) {
    const events = entry?.events ?? entry;
    if (!events || !Array.isArray(events.toolCalls)) continue;
    const sessionId = entry.sessionId ?? null;
    const inRange = inRangeOf(entry);
    logs.push({ sessionId, agentId: null, events, inRange });
    for (const sub of events.subagents ?? []) {
      if (!inRange(sub.start)) continue;
      logs.push({ sessionId, agentId: sub.id ?? null, events: sub.events, inRange: () => true });
    }
  }
  return logs;
}

const emptyKind = () => ({
  count: 0,
  ms: 0,
  scopes: Object.fromEntries(SCOPES.map((s) => [s, { count: 0, ms: 0 }])),
  failed: 0,
  rerunsWithoutWrite: 0,
  rerunsAfterFailure: 0,
  narrowed: 0,
  red: 0,
});

/**
 * The test and E2E runs of the counted part, subagent runs included, with their scope, and per kind the counts and
 * minutes by scope, the failed runs, the reruns and the red runs. In each log apart (the main session and each
 * subagent), per kind, in run order:
 * - a rerun without a write: the same command (trimmed) as an earlier run of the log with no write since (the rule
 *   of the waste kind of repeated test runs);
 * - a rerun after a failure: a run after a failed run of the same kind, with a write between; narrowed when its
 *   scope is narrower than the failed run's (full suite, folder, one file; `other` compares with none);
 * - a red run: a failed run after at least one write since the run of the same kind before (or the log's start),
 *   every one of them to a test file (isTestFile).
 * A failed run has an error result, or (a background run) a linked task notification with the status `failed`. A
 * run lasts from its call to its result; a background run to its linked notification (by tool-use id), otherwise to
 * its result. Writes are `Write`, `Edit`, `MultiEdit` and `NotebookEdit` calls.
 * @param {Array<object>} eventsList
 * @param {{ testCommands?: string[] }} [options] the `--test-command` prefixes of the CLI
 * @returns {{ test: object, e2e: object, runs: Array<{ kind: 'test'|'e2e', scope: string, label: string,
 *   sessionId: string|null, agentId: string|null, start: number, ms: number, background: boolean, failed: boolean,
 *   red: boolean }> }} `test` and `e2e`: `{ count, ms, scopes: { [scope]: { count, ms } }, failed,
 *   rerunsWithoutWrite, rerunsAfterFailure, narrowed, red }`
 */
export function testRunStats(eventsList, { testCommands = [] } = {}) {
  const result = { test: emptyKind(), e2e: emptyKind(), runs: [] };
  for (const log of logsOf(eventsList)) {
    const notifications = new Map();
    for (const n of log.events.taskNotifications ?? []) {
      if (n.toolUseId && !notifications.has(n.toolUseId)) notifications.set(n.toolUseId, n);
    }
    // per kind: the commands run since the last write, the last run, and the writes since the last run
    const state = { test: null, e2e: null };
    const stateOf = (kind) => {
      if (!state[kind]) state[kind] = { commands: new Set(), last: null, writtenSinceLast: false, writes: [] };
      return state[kind];
    };
    for (const tool of log.events.toolCalls.filter((t) => log.inRange(t.start))) {
      if (WRITE_TOOLS.has(tool.name)) {
        const path = pathOf(tool);
        for (const kind of ['test', 'e2e']) {
          const s = stateOf(kind);
          s.commands.clear();
          s.writtenSinceLast = true;
          s.writes.push(path);
        }
        continue;
      }
      const command = commandOf(tool);
      if (command === null) continue;
      const found = runCommand(command, { testCommands });
      if (!found) continue;
      const kind = found.kind;
      const scope = scopeOf(found.words);
      const notification = tool.background ? notifications.get(tool.id) : null;
      const end = notification ? notification.time : tool.end;
      const ms = end === null || end === undefined ? 0 : Math.max(0, end - tool.start);
      const failed = tool.isError === true || notification?.status === 'failed';
      const s = stateOf(kind);
      const k = result[kind];
      const key = command.trim();
      if (s.commands.has(key)) k.rerunsWithoutWrite += 1;
      s.commands.add(key);
      if (s.last?.failed && s.writtenSinceLast) {
        k.rerunsAfterFailure += 1;
        const from = NARROWNESS[s.last.scope];
        const to = NARROWNESS[scope];
        if (from !== undefined && to !== undefined && to > from) k.narrowed += 1;
      }
      const red = failed && s.writes.length > 0 && s.writes.every(isTestFile);
      k.count += 1;
      k.ms += ms;
      k.scopes[scope].count += 1;
      k.scopes[scope].ms += ms;
      if (failed) k.failed += 1;
      if (red) k.red += 1;
      s.last = { scope, failed };
      s.writtenSinceLast = false;
      s.writes = [];
      result.runs.push({
        kind,
        scope,
        label: key,
        sessionId: log.sessionId,
        agentId: log.agentId,
        start: tool.start,
        ms,
        background: tool.background === true,
        failed,
        red,
      });
    }
  }
  return result;
}
