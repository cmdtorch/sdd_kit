// Kinds of time of one counted session part (design.md "Kinds of time by intervals and priority"). Every kind is a
// list of intervals taken from the main session's events (session.mjs buildEvents); a sweep over the sorted
// interval edges gives each span the first kind of KINDS that covers it, and a span no interval covers is `other`,
// so the kinds add up exactly to the part's elapsed time. Subagents count only through the main session's `Agent`
// call; their own events give no kind of time here. Every time is epoch ms.
//
//   classifyCommand(command, { testCommands })   'e2e' | 'test' | null
//   timeKinds(events, options) the kinds of time of one part, see below
//   addKinds(a, b)             the sum of two parts (two sessions at the same time add up)

/** The kinds of time in priority order (the first one that covers a moment wins), then `other`. */
export const KINDS = ['subagents', 'e2e', 'tests', 'hooks', 'tools', 'apiRetries', 'model', 'background', 'waiting', 'breaks', 'other'];

/** The default break threshold: a pause longer than this is a break. */
export const DEFAULT_BREAK_AFTER_MS = 30 * 60 * 1000;

const AGENT_TOOLS = new Set(['Agent', 'Task']);
/** The question tool: its call waits for the developer's answer, a human pause, not tool work. */
const QUESTION_TOOLS = new Set(['AskUserQuestion']);

// A shell command as simple commands (design.md "Commands and written text"): here-document bodies are removed,
// quotes and escapes are resolved, and the text is split at `&&`, `||`, `;`, `|`, `&`, parentheses and new lines.
// Returns one word list per simple command; redirections stay as words.
function simpleCommands(text) {
  const commands = [];
  let words = [];
  let word = '';
  let inWord = false;
  const pending = []; // here-document delimiters waiting for the next new line: { delimiter, tabs }
  const endWord = () => {
    if (inWord) words.push(word);
    word = '';
    inWord = false;
  };
  const endCommand = () => {
    endWord();
    if (words.length) commands.push(words);
    words = [];
  };
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === "'") {
      const close = text.indexOf("'", i + 1);
      const to = close === -1 ? n : close;
      word += text.slice(i + 1, to);
      inWord = true;
      i = to + 1;
    } else if (c === '"') {
      i += 1;
      while (i < n && text[i] !== '"') {
        if (text[i] === '\\' && i + 1 < n) i += 1;
        word += text[i];
        i += 1;
      }
      inWord = true;
      i += 1;
    } else if (c === '\\') {
      if (text[i + 1] === '\n') i += 2; // a line continuation
      else {
        if (i + 1 < n) word += text[i + 1];
        inWord = true;
        i += 2;
      }
    } else if (c === '<' && text[i + 1] === '<' && text[i + 2] !== '<') {
      // a here-document: `<<EOF`, `<<-EOF`, `<<'EOF'`, `<<"EOF"`
      endWord();
      const m = /^<<(-?)[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|\\?([^\s;&|()<>]+))/.exec(text.slice(i));
      if (m) {
        pending.push({ delimiter: m[2] ?? m[3] ?? m[4], tabs: m[1] === '-' });
        i += m[0].length;
      } else i += 2;
    } else if (c === '\n') {
      endCommand();
      i += 1;
      while (pending.length) {
        const { delimiter, tabs } = pending.shift();
        while (i < n) {
          let lineEnd = text.indexOf('\n', i);
          if (lineEnd === -1) lineEnd = n;
          const line = text.slice(i, lineEnd);
          i = lineEnd + 1;
          if ((tabs ? line.replace(/^\t+/, '') : line) === delimiter) break;
        }
      }
    } else if (c === ';' || c === '|' || c === '(' || c === ')') {
      endCommand();
      i += 1;
    } else if (c === '&') {
      if (text[i - 1] === '>' || text[i - 1] === '<' || text[i + 1] === '>') {
        word += c; // `2>&1`, `&>file`
        inWord = true;
      } else endCommand();
      i += 1;
    } else if (c === ' ' || c === '\t' || c === '\r') {
      endWord();
      i += 1;
    } else {
      word += c;
      inWord = true;
      i += 1;
    }
  }
  endCommand();
  return commands;
}

const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
const NODE_OPTIONS_WITH_VALUE = new Set(['--import', '-r', '--require', '--loader', '--experimental-loader', '-e', '--eval', '-p', '--print']);
const programName = (w) => w.slice(w.lastIndexOf('/') + 1);
// Options of `npm`/`pnpm`/`yarn` before the subcommand that take the next word as their value (`npm --prefix web test`).
const PACKAGE_OPTIONS_WITH_VALUE = new Set(['--prefix', '-C', '--dir', '--cwd', '-w', '--workspace', '--filter', '-F', '--userconfig']);
// Options of `uv run` and `poetry run` that take the next word as their value.
const RUN_OPTIONS_WITH_VALUE = new Set(['--with', '--python', '-p', '--project', '--directory', '--package', '--extra', '--group', '--env-file', '-C']);
/** The words after the leading options; an option of `withValue` (without `=`) also skips its value. */
function skipOptions(words, withValue) {
  let k = 0;
  while (k < words.length && words[k].startsWith('-') && words[k] !== '--') k += withValue.has(words[k]) ? 2 : 1;
  if (words[k] === '--') k += 1;
  return words.slice(k);
}

// Options of the task runners `make`, `just`, `task` and `mise run` that take the next word as their value, so the
// task name after them is found (`make -C backend test`, `mise run be:test`).
const MAKE_OPTIONS_WITH_VALUE = new Set(['-C', '-f', '--file', '--makefile', '-I', '--include-dir', '-o', '-W', '--directory']);
const JUST_OPTIONS_WITH_VALUE = new Set(['-f', '--justfile', '-d', '--working-directory', '--set', '--shell', '--dotenv-filename', '--dotenv-path']);
const TASK_OPTIONS_WITH_VALUE = new Set(['-d', '--dir', '-t', '--taskfile', '-o', '--output', '-c', '--concurrency']);
const MISE_OPTIONS_WITH_VALUE = new Set(['-C', '--cd', '-E', '--env', '-j', '--jobs', '-o', '--output', '-t', '--tool']);

/** True when a task name contains the word `test` or `tests`, split at any non-alphanumeric sign (`be:test`, `test:unit`). */
const isTestTask = (name) => typeof name === 'string' && name.split(/[^A-Za-z0-9]+/).some((w) => w === 'test' || w === 'tests');

/** The words of a `--test-command` prefix (the first simple command of its text). */
const prefixWords = (prefix) => (typeof prefix === 'string' ? simpleCommands(prefix)[0] ?? [] : []);

/** True when `words` start with the prefix words; the first word compares by program name (`/usr/bin/make`). */
function startsWithWords(words, prefix) {
  if (!prefix.length || words.length < prefix.length) return false;
  if (programName(words[0]) !== programName(prefix[0])) return false;
  return prefix.every((w, k) => k === 0 || words[k] === w);
}

/** The kind of run of one simple command (a word list); `prefixes` are word lists of `--test-command` prefixes,
 * tried after the runners. */
function classifyWords(all, prefixes = []) {
  const words = withoutWrappers(all);
  if (!words.length) return null;
  return runOf(words) ?? (prefixes.some((p) => startsWithWords(words, p)) ? 'test' : null);
}

/** The words of a simple command after its leading variable assignments and wrappers. */
function withoutWrappers(all) {
  let words = all;
  // leading variable assignments and wrappers
  for (;;) {
    while (words.length && ASSIGNMENT.test(words[0])) words = words.slice(1);
    const program = words.length ? programName(words[0]) : '';
    if (program === 'env') {
      words = words.slice(1);
      while (words.length && (words[0].startsWith('-') || ASSIGNMENT.test(words[0]))) words = words.slice(1);
    } else if (program === 'timeout') {
      words = words.slice(1);
      while (words.length && words[0].startsWith('-')) {
        const option = words[0];
        words = words.slice(1);
        if ((option === '-s' || option === '-k' || option === '--signal' || option === '--kill-after') && words.length) words = words.slice(1);
      }
      words = words.slice(1); // the duration
    } else if (program === 'npx') {
      words = words.slice(1);
      while (words.length && words[0].startsWith('-')) words = words.slice(1);
    } else if ((program === 'uv' || program === 'poetry') && words[1] === 'run') {
      words = skipOptions(words.slice(2), RUN_OPTIONS_WITH_VALUE);
    } else if (program === 'mise' && (words[1] === 'exec' || words[1] === 'x')) {
      const end = words.indexOf('--');
      words = end === -1 ? [] : words.slice(end + 1);
    } else break;
  }
  return words;
}

/** The kind of run of a simple command without its wrappers. */
function runOf(words) {
  const program = programName(words[0]);
  const args = words.slice(1);

  if (program === 'node') {
    for (let k = 0; k < args.length; k += 1) {
      const a = args[k];
      if (a === '--test') return 'test';
      if (NODE_OPTIONS_WITH_VALUE.has(a)) {
        if (a === '-e' || a === '--eval' || a === '-p' || a === '--print') return null; // inline code, no script
        k += 1;
        continue;
      }
      if (a.startsWith('-')) continue;
      return /(^|\/)e2e-run\.mjs$/.test(a) ? 'e2e' : null; // the script
    }
    return null;
  }
  if (program === 'pytest' || program === 'vitest' || program === 'jest') return 'test';
  if (program === 'playwright' || program === 'go' || program === 'cargo') return args[0] === 'test' ? 'test' : null;
  if (program === 'npm' || program === 'pnpm' || program === 'yarn') {
    const rest = skipOptions(args, PACKAGE_OPTIONS_WITH_VALUE);
    if (rest[0] === 'test') return 'test';
    if (rest[0] === 'run' || rest[0] === 'run-script') return isTestTask(rest[1]) ? 'test' : null;
    // pnpm and yarn run a script named directly (`yarn test:unit`); npm does not
    return program !== 'npm' && /[^A-Za-z0-9]/.test(rest[0] ?? '') && isTestTask(rest[0]) ? 'test' : null;
  }
  if (program === 'mise') {
    if (args[0] !== 'run' && args[0] !== 'r') return null;
    return isTestTask(skipOptions(args.slice(1), MISE_OPTIONS_WITH_VALUE)[0]) ? 'test' : null;
  }
  if (program === 'just') return isTestTask(skipOptions(args, JUST_OPTIONS_WITH_VALUE)[0]) ? 'test' : null;
  if (program === 'make' || program === 'gmake' || program === 'task') {
    // every target or task given; options and variable assignments are skipped
    const withValue = program === 'task' ? TASK_OPTIONS_WITH_VALUE : MAKE_OPTIONS_WITH_VALUE;
    for (let k = 0; k < args.length; k += 1) {
      const a = args[k];
      if (a === '--') continue;
      if (a.startsWith('-')) {
        if (withValue.has(a)) k += 1;
        continue;
      }
      if (ASSIGNMENT.test(a)) continue;
      if (isTestTask(a)) return 'test';
    }
    return null;
  }
  if (/^python(?:3(?:\.\d+)?)?$/.test(program)) {
    const m = args.indexOf('-m');
    return m !== -1 && args[m + 1] === 'pytest' ? 'test' : null;
  }
  return null;
}

/**
 * The kind of run of a shell command (spec requirement "Test and E2E runs", design.md "Commands and written text"):
 * `e2e` when one of its simple commands is `node` running the script `e2e-run.mjs`, otherwise `test` when one runs
 * a common test runner as its program (`pytest`, `vitest`, `jest`, `playwright test`, `go test`, `cargo test`,
 * `npm`/`pnpm`/`yarn` `test` or `run test` after their leading options, `node --test`, `python -m pytest`), after
 * leading variable assignments and the wrappers `env`, `timeout <n>`, `npx`, `uv run`, `poetry run` and
 * `mise exec --`; also `test` when it runs a task-runner task named with the word `test` or `tests` (`mise run
 * be:test`, `make test`, `just test`, `task test`, `npm run test:unit`, `yarn test:unit`), or starts with one of
 * the `testCommands` prefixes (word by word, `--test-command` of the CLI); otherwise null. A runner that is only
 * named (an argument, a file path, here-document text) is no run, so `cd backend && pytest x` is a test run and
 * `grep -rn pytest docs/` is not.
 * @param {unknown} command
 * @param {{ testCommands?: string[] }} [options]
 * @returns {'e2e'|'test'|null}
 */
export function classifyCommand(command, { testCommands = [] } = {}) {
  if (typeof command !== 'string' || !command) return null;
  const prefixes = (Array.isArray(testCommands) ? testCommands : []).map(prefixWords).filter((p) => p.length);
  const kinds = simpleCommands(command).map((words) => classifyWords(words, prefixes));
  if (kinds.includes('e2e')) return 'e2e';
  return kinds.includes('test') ? 'test' : null;
}

const zeroTime = () => Object.fromEntries(KINDS.map((k) => [k, 0]));

/**
 * The kinds of time of the main session part [start, end].
 * @param {object} events buildEvents of the main session
 * @param {{ start?: number, end?: number, breakAfterMs?: number, testCommands?: string[] }} [options] the part
 *   (default: the whole session), the break threshold (a pause equal to it is still waiting) and the
 *   `--test-command` prefixes for classifyCommand
 * @returns {{ start: number|null, end: number|null, elapsed: number, breakAfterMs: number,
 *   time: Record<string, number>, testRuns: number, e2eRuns: number, testRunMs: number, e2eRunMs: number,
 *   runs: Array<{ kind: 'test'|'e2e', command: string, start: number, end: number, durationMs: number }> }}
 *   `time` holds ms per kind of KINDS and adds up to `elapsed`; `runs` are the test and E2E runs that overlap the
 *   part, with their time clipped to it; `testRunMs`/`e2eRunMs` are the sums of their `durationMs`.
 */
export function timeKinds(events, { start = events.start, end = events.end, breakAfterMs = DEFAULT_BREAK_AFTER_MS, testCommands = [] } = {}) {
  const result = { start, end, elapsed: 0, breakAfterMs, time: zeroTime(), testRuns: 0, e2eRuns: 0, testRunMs: 0, e2eRunMs: 0, runs: [] };
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return result;
  result.elapsed = end - start;

  const intervals = []; // { kind, from, to } clipped to the part
  const add = (kind, from, to) => {
    const a = Math.max(from, start);
    const b = Math.min(to, end);
    if (Number.isFinite(a) && Number.isFinite(b) && b > a) {
      intervals.push({ kind, from: a, to: b });
      return b - a;
    }
    return 0;
  };

  for (const tool of events.toolCalls ?? []) {
    const to = tool.end ?? events.end; // a call without a result runs to the end of its log
    if (AGENT_TOOLS.has(tool.name)) {
      add('subagents', tool.start, to);
      continue;
    }
    if (QUESTION_TOOLS.has(tool.name)) {
      // the wait for the answer is judged as a whole, like a pause before a human message
      add(to - tool.start <= breakAfterMs ? 'waiting' : 'breaks', tool.start, to);
      continue;
    }
    const command = typeof tool.input?.command === 'string' ? tool.input.command : null;
    const run = classifyCommand(command, { testCommands });
    if (!run) {
      add('tools', tool.start, to);
      continue;
    }
    const durationMs = add(run === 'e2e' ? 'e2e' : 'tests', tool.start, to);
    if (durationMs > 0) {
      result.runs.push({ kind: run, command, start: Math.max(tool.start, start), end: Math.min(to, end), durationMs });
      if (run === 'e2e') {
        result.e2eRuns += 1;
        result.e2eRunMs += durationMs;
      } else {
        result.testRuns += 1;
        result.testRunMs += durationMs;
      }
    }
  }
  for (const hook of events.hookRuns ?? []) add('hooks', hook.start, hook.end);
  for (const retry of events.apiRetries ?? []) add('apiRetries', retry.start, retry.end);
  for (const call of events.modelCalls ?? []) add('model', call.start, call.end);

  // A pause runs from the last end of an agent turn before a human message to that message, when no other human
  // message lies between them; it is waiting up to the threshold and a break as a whole above it.
  const turnEnds = events.assistantTurnEnds ?? [];
  let previousHuman = -Infinity;
  let i = 0;
  let lastTurnEnd = null;
  for (const { time } of events.humanMessages ?? []) {
    while (i < turnEnds.length && turnEnds[i] <= time) lastTurnEnd = turnEnds[i++];
    if (lastTurnEnd !== null && lastTurnEnd > previousHuman && lastTurnEnd < time) {
      add(time - lastTurnEnd <= breakAfterMs ? 'waiting' : 'breaks', lastTurnEnd, time);
    }
    previousHuman = time;
  }

  // Background work: a pause runs from the last end of an agent turn before a task notification to that
  // notification, when no human message and no other task notification lies between them.
  const notifications = events.taskNotifications ?? [];
  const humans = (events.humanMessages ?? []).map((m) => m.time);
  let previousNotification = -Infinity;
  let h = 0;
  let lastHuman = -Infinity;
  i = 0;
  lastTurnEnd = null;
  for (const { time } of notifications) {
    while (i < turnEnds.length && turnEnds[i] <= time) lastTurnEnd = turnEnds[i++];
    while (h < humans.length && humans[h] <= time) lastHuman = humans[h++];
    if (lastTurnEnd !== null && lastTurnEnd > lastHuman && lastTurnEnd > previousNotification && lastTurnEnd < time) {
      add('background', lastTurnEnd, time);
    }
    previousNotification = time;
  }

  // The sweep: at each edge, the first kind with an open interval owns the span up to the next edge.
  const rank = Object.fromEntries(KINDS.map((k, n) => [k, n]));
  const edges = [];
  for (const { kind, from, to } of intervals) edges.push([from, rank[kind], 1], [to, rank[kind], -1]);
  edges.sort((a, b) => a[0] - b[0]);
  const open = new Array(KINDS.length).fill(0);
  let at = start;
  let n = 0;
  while (at < end) {
    while (n < edges.length && edges[n][0] <= at) {
      open[edges[n][1]] += edges[n][2];
      n += 1;
    }
    const next = n < edges.length ? edges[n][0] : end;
    const owner = open.findIndex((c, k) => c > 0 && k < KINDS.length - 1);
    result.time[owner === -1 ? 'other' : KINDS[owner]] += next - at;
    at = next;
  }
  return result;
}

/**
 * The sum of two parts' kinds of time, e.g. of two sessions at the same time: elapsed times, kinds, run counts and
 * run times add up, and the runs are joined. `start`/`end` become the earliest start and the latest end;
 * `breakAfterMs` is taken from `a`.
 */
export function addKinds(a, b) {
  const time = zeroTime();
  for (const k of KINDS) time[k] = (a.time?.[k] ?? 0) + (b.time?.[k] ?? 0);
  const earliest = [a.start, b.start].filter(Number.isFinite);
  const latest = [a.end, b.end].filter(Number.isFinite);
  return {
    start: earliest.length ? Math.min(...earliest) : null,
    end: latest.length ? Math.max(...latest) : null,
    elapsed: (a.elapsed ?? 0) + (b.elapsed ?? 0),
    breakAfterMs: a.breakAfterMs ?? b.breakAfterMs ?? DEFAULT_BREAK_AFTER_MS,
    time,
    testRuns: (a.testRuns ?? 0) + (b.testRuns ?? 0),
    e2eRuns: (a.e2eRuns ?? 0) + (b.e2eRuns ?? 0),
    testRunMs: (a.testRunMs ?? 0) + (b.testRunMs ?? 0),
    e2eRunMs: (a.e2eRunMs ?? 0) + (b.e2eRunMs ?? 0),
    runs: [...(a.runs ?? []), ...(b.runs ?? [])].sort((x, y) => x.start - y.start),
  };
}
