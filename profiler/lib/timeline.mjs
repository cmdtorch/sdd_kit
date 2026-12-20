// Kinds of time of one counted session part (design.md "Kinds of time by intervals and priority"). Every kind is a
// list of intervals taken from the main session's events (session.mjs buildEvents); a sweep over the sorted
// interval edges gives each span the first kind of KINDS that covers it, and a span no interval covers is `other`,
// so the kinds add up exactly to the part's elapsed time. Subagents count only through the main session's `Agent`
// call; their own events give no kind of time here. Every time is epoch ms.
//
//   classifyCommand(command, { testCommands })   'e2e' | 'test' | null
//   runCommand(command, { testCommands })        the run of a command: { kind, runner, words } | null
//   runCommands(command, { testCommands })       every run of a command, in command order
//   logRuns(events, options)   every test and E2E run of one log (main or subagent), background runs to their
//                              linked notification
//   timeKinds(events, options) the kinds of time of one part and the test time inside subagents, see below
//   addKinds(a, b)             the sum of two parts (two sessions at the same time add up)
//
// Background runs (spec requirement "Background runs"): a shell command started in the background is linked to the
// task notification that carries its tool-use id; a test or E2E run of it lasts from its call to that notification
// (rank of `tests`/`e2e`), without one from its call to its result. Test time inside subagents (requirement "Test
// time inside subagents"): the union of the subagents' run intervals inside the part, E2E before tests, without
// the moments the sweep gives to the `tests` or `e2e` kinds; shown beside the kinds, outside their sum.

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

/** The words of a task name, split at any non-alphanumeric sign (`be:test` gives `be`, `test`). */
const taskWords = (name) => (typeof name === 'string' ? name.split(/[^A-Za-z0-9]+/) : []);
/** True when a task name contains the word `test` or `tests` (`be:test`, `test:unit`). */
const isTestTask = (name) => taskWords(name).some((w) => w === 'test' || w === 'tests');
/** True when a task name contains the word `e2e` (`test:e2e`, `fe:e2e`). */
const isE2eTask = (name) => taskWords(name).includes('e2e');
/** The kind of run of a task name: `e2e` before `test`, otherwise null. */
const taskKind = (name) => (isE2eTask(name) ? 'e2e' : isTestTask(name) ? 'test' : null);

/** The words of a `--test-command` prefix (the first simple command of its text). */
const prefixWords = (prefix) => (typeof prefix === 'string' ? simpleCommands(prefix)[0] ?? [] : []);

/** True when `words` start with the prefix words; the first word compares by program name (`/usr/bin/make`). */
function startsWithWords(words, prefix) {
  if (!prefix.length || words.length < prefix.length) return false;
  if (programName(words[0]) !== programName(prefix[0])) return false;
  return prefix.every((w, k) => k === 0 || words[k] === w);
}

/** The run of one simple command (a word list), see runOf; `prefixes` are word lists of `--test-command` prefixes,
 * tried after the runners. */
function classifyWords(all, prefixes = []) {
  const words = withoutWrappers(all);
  if (!words.length) return null;
  const found = runOf(words);
  if (found) return found;
  const prefix = prefixes.find((p) => startsWithWords(words, p));
  return prefix ? { kind: 'test', runner: prefix.join(' '), words: words.slice(prefix.length) } : null;
}

// Shell words that may stand before a command inside a loop, a condition or a group (`for …; do <runner>; done`).
const SHELL_WORDS = new Set(['do', 'then', 'else', '{', '!']);
// Options of the `time` wrapper (`/usr/bin/time`) that take the next word as their value.
const TIME_OPTIONS_WITH_VALUE = new Set(['-f', '--format', '-o', '--output']);

/** The words of a simple command after its leading shell words, variable assignments and wrappers. */
function withoutWrappers(all) {
  let words = all;
  for (;;) {
    while (words.length && (SHELL_WORDS.has(words[0]) || ASSIGNMENT.test(words[0]))) words = words.slice(1);
    const program = words.length ? programName(words[0]) : '';
    if (program === 'env') {
      words = words.slice(1);
      while (words.length && (words[0].startsWith('-') || ASSIGNMENT.test(words[0]))) words = words.slice(1);
    } else if (program === 'time') {
      words = skipOptions(words.slice(1), TIME_OPTIONS_WITH_VALUE);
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
    } else if ((program === 'pnpm' || program === 'npm') && words[1] === 'exec') {
      words = skipOptions(words.slice(2), PACKAGE_OPTIONS_WITH_VALUE);
    } else break;
  }
  return words;
}

/** A run: its kind, a short name of its runner and the words after the runner (and its subcommand or task). */
const run = (kind, runner, words) => (kind ? { kind, runner, words } : null);

/** The run of a simple command without its wrappers, or null. */
function runOf(words) {
  const program = programName(words[0]);
  const args = words.slice(1);

  if (program === 'node') {
    for (let k = 0; k < args.length; k += 1) {
      const a = args[k];
      if (a === '--test') return run('test', 'node', args);
      if (NODE_OPTIONS_WITH_VALUE.has(a)) {
        if (a === '-e' || a === '--eval' || a === '-p' || a === '--print') return null; // inline code, no script
        k += 1;
        continue;
      }
      if (a.startsWith('-')) continue;
      // the script
      return /(^|\/)e2e-run\.mjs$/.test(a) ? run('e2e', 'e2e-run.mjs', args.slice(k + 1)) : null;
    }
    return null;
  }
  if (program === 'pytest' || program === 'vitest' || program === 'jest') return run('test', program, args);
  if (program === 'playwright') return args[0] === 'test' ? run('e2e', 'playwright test', args.slice(1)) : null;
  if (program === 'go' || program === 'cargo') return args[0] === 'test' ? run('test', `${program} test`, args.slice(1)) : null;
  if (program === 'npm' || program === 'pnpm' || program === 'yarn') {
    const rest = skipOptions(args, PACKAGE_OPTIONS_WITH_VALUE);
    if (rest[0] === 'test') return run('test', `${program} test`, rest.slice(1));
    if (rest[0] === 'run' || rest[0] === 'run-script') return run(taskKind(rest[1]), `${program} run ${rest[1]}`, rest.slice(2));
    if (program === 'npm' || !rest.length) return null;
    // pnpm and yarn run a script named directly (`yarn test:unit`, `yarn e2e`); yarn also a package's program
    if (/[^A-Za-z0-9]/.test(rest[0]) || isE2eTask(rest[0])) {
      const found = run(taskKind(rest[0]), `${program} ${rest[0]}`, rest.slice(1));
      if (found) return found;
    }
    return program === 'yarn' && rest[0] === 'playwright' ? runOf(rest) : null;
  }
  if (program === 'mise') {
    if (args[0] !== 'run' && args[0] !== 'r') return null;
    const rest = skipOptions(args.slice(1), MISE_OPTIONS_WITH_VALUE);
    return run(taskKind(rest[0]), `mise run ${rest[0]}`, rest.slice(1));
  }
  if (program === 'just') {
    const rest = skipOptions(args, JUST_OPTIONS_WITH_VALUE);
    return run(taskKind(rest[0]), `just ${rest[0]}`, rest.slice(1));
  }
  if (program === 'make' || program === 'gmake' || program === 'task') {
    // every target or task given; options and variable assignments are skipped; an `e2e` task wins
    const withValue = program === 'task' ? TASK_OPTIONS_WITH_VALUE : MAKE_OPTIONS_WITH_VALUE;
    const tasks = [];
    for (let k = 0; k < args.length; k += 1) {
      const a = args[k];
      if (a === '--') continue;
      if (a.startsWith('-')) {
        if (withValue.has(a)) k += 1;
        continue;
      }
      if (ASSIGNMENT.test(a)) continue;
      tasks.push(a);
    }
    const task = tasks.find(isE2eTask) ?? tasks.find(isTestTask);
    return task ? run(taskKind(task), `${program} ${task}`, []) : null;
  }
  if (/^python(?:3(?:\.\d+)?)?$/.test(program)) {
    const m = args.indexOf('-m');
    return m !== -1 && args[m + 1] === 'pytest' ? run('test', 'pytest', args.slice(m + 2)) : null;
  }
  return null;
}

/** The `--test-command` prefixes of the options as word lists. */
const prefixesOf = (testCommands) => (Array.isArray(testCommands) ? testCommands : []).map(prefixWords).filter((p) => p.length);

/**
 * Every run of a shell command, one per simple command that runs a test runner, in command order.
 * @param {unknown} command
 * @param {{ testCommands?: string[] }} [options]
 * @returns {Array<{ kind: 'e2e'|'test', runner: string, words: string[] }>} `runner` is a short name of the runner
 *   (`e2e-run.mjs`, `playwright test`, `node`, `pytest`, `go test`, `<package manager> test`, `mise run be:test`,
 *   the `--test-command` prefix); `words` are the words after the runner, its subcommand or task, and its
 *   wrappers (for `node`, every word after `node`, options included), with quotes resolved.
 */
export function runCommands(command, { testCommands = [] } = {}) {
  if (typeof command !== 'string' || !command) return [];
  const prefixes = prefixesOf(testCommands);
  return simpleCommands(command).map((words) => classifyWords(words, prefixes)).filter(Boolean);
}

/**
 * The run of a shell command (the input of the scope of a run): its first E2E run, otherwise its first test run,
 * otherwise null. See runCommands for the fields.
 * @param {unknown} command
 * @param {{ testCommands?: string[] }} [options]
 * @returns {{ kind: 'e2e'|'test', runner: string, words: string[] }|null}
 */
export function runCommand(command, options = {}) {
  const runs = runCommands(command, options);
  return runs.find((r) => r.kind === 'e2e') ?? runs.find((r) => r.kind === 'test') ?? null;
}

/**
 * The kind of run of a shell command (spec requirement "Test and E2E runs", design.md "Commands and written text"):
 * `e2e` when one of its simple commands is `node` running the script `e2e-run.mjs`, `playwright test`, or a
 * task-runner task named with the word `e2e` (`npm run test:e2e`, `mise run fe:e2e`, `make e2e`); otherwise `test`
 * when one runs a common test runner as its program (`pytest`, `vitest`, `jest`, `go test`, `cargo test`, the
 * package managers' `test` or `run test` after their leading options, `node --test`, `python -m pytest`), or a
 * task-runner task named with the word `test` or `tests` (`mise run be:test`, `make test`, `just test`, `task test`,
 * `npm run test:unit`, `yarn test:unit`), or starts with one of the `testCommands` prefixes (word by word,
 * `--test-command` of the CLI); otherwise null. Leading shell words (`do`, `then`, `else`, `{`, `!`), variable
 * assignments and the wrappers `env`, `time` (also `/usr/bin/time` with its options), `timeout <n>`, `npx`,
 * `pnpm exec`, `npm exec`, `uv run`, `poetry run` and `mise exec --` are skipped. A runner that is only named (an
 * argument, a file path, here-document text) is no run, so `cd backend && pytest x` is a test run and
 * `grep -rn pytest docs/` is not.
 * @param {unknown} command
 * @param {{ testCommands?: string[] }} [options]
 * @returns {'e2e'|'test'|null}
 */
export function classifyCommand(command, options = {}) {
  return runCommand(command, options)?.kind ?? null;
}

const zeroTime = () => Object.fromEntries(KINDS.map((k) => [k, 0]));

/**
 * Every test and E2E run of one log (a main session or a subagent), in call order, not clipped.
 * @param {object} events buildEvents of the log
 * @param {{ testCommands?: string[] }} [options]
 * @returns {Array<{ kind: 'test'|'e2e', command: string, toolUseId: string|null, start: number, end: number,
 *   background: boolean, failed: boolean }>} `end` is the time of the linked task notification for a background
 *   command that has one, otherwise its result (the end of the log without one); `failed` is the linked
 *   notification's status `failed`, otherwise an error result.
 */
export function logRuns(events, { testCommands = [] } = {}) {
  const runs = [];
  const notifications = events.taskNotifications ?? [];
  for (const tool of events.toolCalls ?? []) {
    if (AGENT_TOOLS.has(tool.name) || QUESTION_TOOLS.has(tool.name)) continue;
    const command = typeof tool.input?.command === 'string' ? tool.input.command : null;
    const kind = classifyCommand(command, { testCommands });
    if (!kind) continue;
    const linked = tool.background && tool.id ? notifications.find((n) => n.toolUseId === tool.id && n.time >= tool.start) : null;
    runs.push({
      kind,
      command,
      toolUseId: tool.id ?? null,
      start: tool.start,
      end: linked ? linked.time : tool.end ?? events.end,
      background: tool.background === true,
      failed: linked ? linked.status === 'failed' : tool.isError === true,
    });
  }
  return runs;
}

/** The union of intervals `{ from, to }` as a sorted list of disjoint intervals. */
function union(list) {
  const sorted = list.filter((x) => x.to > x.from).sort((a, b) => a.from - b.from);
  const out = [];
  for (const { from, to } of sorted) {
    const last = out[out.length - 1];
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else out.push({ from, to });
  }
  return out;
}

/** The moments of the sorted disjoint intervals `a` that no interval of `b` covers. */
function subtract(a, b) {
  const cut = union(b);
  const out = [];
  for (const x of a) {
    let from = x.from;
    for (const y of cut) {
      if (y.to <= from || y.from >= x.to) continue;
      if (y.from > from) out.push({ from, to: y.from });
      from = Math.max(from, y.to);
    }
    if (from < x.to) out.push({ from, to: x.to });
  }
  return out;
}

const lengthOf = (list) => list.reduce((sum, x) => sum + (x.to - x.from), 0);
const emptyIntervals = () => ({ tests: [], e2e: [], subagentTests: [], subagentE2e: [] });

/**
 * The kinds of time of the main session part [start, end], and beside them the test time inside subagents.
 * @param {object} events buildEvents of the main session
 * @param {{ start?: number, end?: number, breakAfterMs?: number, testCommands?: string[], subagents?: object[] }}
 *   [options] the part (default: the whole session), the break threshold (a pause equal to it is still waiting),
 *   the `--test-command` prefixes for classifyCommand, and the subagents whose runs count (default:
 *   `events.subagents`; each needs `events`, buildEvents of its log, and may have `id`)
 * @returns {{ start: number|null, end: number|null, elapsed: number, breakAfterMs: number,
 *   time: Record<string, number>, testRuns: number, e2eRuns: number, testRunMs: number, e2eRunMs: number,
 *   runs: Array<{ kind: 'test'|'e2e', command: string, toolUseId: string|null, background: boolean,
 *     failed: boolean, start: number, end: number, durationMs: number }>,
 *   subagentRuns: Array<{ ...same, agentId: string|null }>,
 *   subagentTestMs: number, subagentE2eMs: number, testAndE2eMs: number,
 *   testIntervals: { tests: Interval[], e2e: Interval[], subagentTests: Interval[], subagentE2e: Interval[] } }}
 *   `time` holds ms per kind of KINDS and adds up to `elapsed`; `runs` are the main session's test and E2E runs
 *   that overlap the part (logRuns), with their time clipped to it; `testRunMs`/`e2eRunMs` are the sums of their
 *   `durationMs`. `subagentRuns` are the subagents' runs clipped to the part (counted in no field above).
 *   `testIntervals` (Interval = { from, to }, sorted, disjoint, all four lists apart from each other): the moments
 *   the sweep gives to the `tests` and `e2e` kinds, and the E2E and test moments inside subagents;
 *   `subagentE2eMs`/`subagentTestMs` are the lengths of the last two, `testAndE2eMs` the length of all four
 *   (`time.tests + time.e2e + subagentTestMs + subagentE2eMs`). A stage clips `testIntervals` to its time.
 */
export function timeKinds(events, { start = events.start, end = events.end, breakAfterMs = DEFAULT_BREAK_AFTER_MS, testCommands = [], subagents = events.subagents ?? [] } = {}) {
  const result = {
    start, end, elapsed: 0, breakAfterMs, time: zeroTime(), testRuns: 0, e2eRuns: 0, testRunMs: 0, e2eRunMs: 0, runs: [],
    subagentRuns: [], subagentTestMs: 0, subagentE2eMs: 0, testAndE2eMs: 0, testIntervals: emptyIntervals(),
  };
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

  // the runs of the calls with an id (background runs end at their linked notification); a call without an id is
  // classified alone
  const runByCall = new Map(logRuns(events, { testCommands }).filter((r) => r.toolUseId).map((r) => [r.toolUseId, r]));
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
    const found = tool.id ? runByCall.get(tool.id) : null;
    const command = typeof tool.input?.command === 'string' ? tool.input.command : null;
    const run = found?.kind ?? (tool.id ? null : classifyCommand(command, { testCommands }));
    if (!run) {
      add('tools', tool.start, to);
      continue;
    }
    const runEnd = found ? found.end : to; // a background run lasts to its linked notification
    const durationMs = add(run === 'e2e' ? 'e2e' : 'tests', tool.start, runEnd);
    if (durationMs > 0) {
      result.runs.push({
        kind: run,
        command,
        toolUseId: tool.id ?? null,
        background: tool.background === true,
        failed: found ? found.failed : tool.isError === true,
        start: Math.max(tool.start, start),
        end: Math.min(runEnd, end),
        durationMs,
      });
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
    const kind = owner === -1 ? 'other' : KINDS[owner];
    result.time[kind] += next - at;
    if ((kind === 'tests' || kind === 'e2e') && next > at) result.testIntervals[kind].push({ from: at, to: next });
    at = next;
  }
  result.testIntervals.tests = union(result.testIntervals.tests);
  result.testIntervals.e2e = union(result.testIntervals.e2e);

  // the test time inside subagents: their runs clipped to the part, E2E before tests, without the kinds' run time
  const subE2e = [];
  const subTests = [];
  for (const sub of subagents ?? []) {
    for (const r of sub.events ? logRuns(sub.events, { testCommands }) : []) {
      const from = Math.max(r.start, start);
      const to = Math.min(r.end, end);
      if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) continue;
      result.subagentRuns.push({ ...r, agentId: sub.id ?? null, start: from, end: to, durationMs: to - from });
      (r.kind === 'e2e' ? subE2e : subTests).push({ from, to });
    }
  }
  const mainRunTime = [...result.testIntervals.tests, ...result.testIntervals.e2e];
  const e2eUnion = union(subE2e);
  result.testIntervals.subagentE2e = subtract(e2eUnion, mainRunTime);
  result.testIntervals.subagentTests = subtract(union(subTests), [...mainRunTime, ...e2eUnion]);
  result.subagentE2eMs = lengthOf(result.testIntervals.subagentE2e);
  result.subagentTestMs = lengthOf(result.testIntervals.subagentTests);
  result.testAndE2eMs = result.time.tests + result.time.e2e + result.subagentE2eMs + result.subagentTestMs;
  result.subagentRuns.sort((x, y) => x.start - y.start);
  return result;
}

/**
 * The sum of two parts' kinds of time, e.g. of two sessions at the same time: elapsed times, kinds, run counts and
 * run times, and the test time inside subagents and in all add up; the runs, the subagent runs and each list of
 * `testIntervals` are joined (sorted by start; intervals of two sessions may overlap, each counts for its own part). `start`/`end` become the earliest start and the latest end;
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
    subagentRuns: [...(a.subagentRuns ?? []), ...(b.subagentRuns ?? [])].sort((x, y) => x.start - y.start),
    subagentTestMs: (a.subagentTestMs ?? 0) + (b.subagentTestMs ?? 0),
    subagentE2eMs: (a.subagentE2eMs ?? 0) + (b.subagentE2eMs ?? 0),
    testAndE2eMs: (a.testAndE2eMs ?? 0) + (b.testAndE2eMs ?? 0),
    testIntervals: Object.fromEntries(
      Object.keys(emptyIntervals()).map((k) => [k, [...(a.testIntervals?.[k] ?? []), ...(b.testIntervals?.[k] ?? [])].sort((x, y) => x.from - y.from)]),
    ),
  };
}
