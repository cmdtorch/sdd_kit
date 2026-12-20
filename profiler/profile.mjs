#!/usr/bin/env node
// The session profiler: a maintainers' tool of this repository, never installed into a project.
//
//   node profiler/profile.mjs report [--change <name>] [--logs <folder>] [--break-after <minutes>]
//                                    [--test-command <prefix>]... [--out <folder>] [<session.jsonl>...]
//   node profiler/profile.mjs compare <base> <new>
//
// `report` reads the Claude Code session logs of one change (or the named session files) and prints a Markdown
// report of where the time and tokens went; with `--out` it also writes `report.md` and `profile.json` there.
// `compare` reads two such `profile.json` results and prints a Markdown table of their metrics side by side.
// Exit code 0 after a report or a comparison, 1 on an error, whose message names its cause.
//
// Sub-commands are dispatched by the first argument (COMMANDS); an unknown sub-command or option exits 1 naming it.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { defaultLogsDir, listSessionFiles, mergeSessions, parseJsonl, readSession } from './lib/logs.mjs';
import { buildEvents, noTokens, sumTokens } from './lib/session.mjs';
import { changeSpans, inSpans, kitVersion, otherChanges, stageAt, stageDurations, stages, STAGES, touchesChange } from './lib/change.mjs';
import { addKinds, classifyCommand, DEFAULT_BREAK_AFTER_MS, timeKinds } from './lib/timeline.mjs';
import { findWaste, hookBlockList, hookStats, tokenTotals, topLists } from './lib/waste.mjs';
import { testRunStats } from './lib/testruns.mjs';
import { toMarkdown, toResult } from './lib/render.mjs';
import { readResult, toComparison } from './lib/compare.mjs';

const USAGE = `Usage:
  node profiler/profile.mjs report [--change <name>] [--logs <folder>] [--break-after <minutes>]
                                   [--test-command <prefix>]... [--out <folder>] [<session.jsonl>...]
  node profiler/profile.mjs compare <base> <new>

report    profile the Claude Code sessions of one change, or the named session files
  --change <name>          the change: sessions whose tool calls name it (its folder or a --change argument)
  --logs <folder>          the logs folder (default: $CLAUDE_CONFIG_DIR/projects, otherwise ~/.claude/projects)
  --break-after <minutes>  a pause longer than this is a break, not waiting for a human (default: 30)
  --test-command <prefix>  a shell command starting with these words is a test run too, such as
                           "mise run fe:integration" (repeatable)
  --out <folder>           also write report.md and profile.json into this folder (created when missing)

compare   compare two results (profile.json files written by report --out): one row per metric with both values,
          the difference, the percent and a \`grown\` mark for a growth of more than 10 %
`;

/** An error of the command line: exit code 1 with its message. */
export class ProfileError extends Error {}

const fail = (message) => {
  throw new ProfileError(message);
};

/**
 * Parses options of the form `--name value` or `--name=value`; other arguments are positional. An option whose key
 * is in `repeatable` collects its values into an array; another option keeps its last value.
 * @param {string[]} argv
 * @param {Record<string, string>} known option name -> key of the result
 * @param {string[]} [repeatable] keys of the options that may be given more than once
 * @returns {{ options: Record<string, string|string[]>, positional: string[] }}
 */
export function parseOptions(argv, known, repeatable = []) {
  const options = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (!arg.startsWith('-') || arg === '-') {
      positional.push(arg);
      continue;
    }
    const eq = arg.indexOf('=');
    const name = eq > 0 ? arg.slice(0, eq) : arg;
    const key = known[name];
    if (!key) fail(`unknown option ${name}`);
    const value = eq > 0 ? arg.slice(eq + 1) : argv[(i += 1)];
    if (value === undefined || value === '') fail(`${name} needs a value`);
    if (repeatable.includes(key)) (options[key] ??= []).push(value);
    else options[key] = value;
  }
  return { options, positional };
}

/** The break threshold in ms from `--break-after <minutes>`: a positive number. */
export function breakAfterMs(value) {
  if (value === undefined) return DEFAULT_BREAK_AFTER_MS;
  const minutes = /^\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : NaN;
  if (!(minutes > 0)) fail(`--break-after must be a positive number of minutes, got "${value}"`);
  return minutes * 60000;
}

/** Reads a named session file, or fails naming it. */
function readNamed(file) {
  const path = resolve(file);
  let session;
  try {
    if (!statSync(path).isFile()) throw new Error('not a file');
    session = readSession(path);
  } catch {
    fail(`cannot read the session file ${file}`);
  }
  return session;
}

/** The sessions to read: the named files, or the main session files of the logs folder. Files with the same
 * session id are one session (logs.mjs mergeSessions). With a change, a session is read when one of its files holds
 * the change name. */
function findSessions({ change, logs, files }) {
  if (files.length) return { sessions: mergeSessions(files.map(readNamed)), where: `the named files (${files.join(', ')})` };
  const dir = resolve(logs ?? defaultLogsDir());
  if (!existsSync(dir) || !statSync(dir).isDirectory()) fail(`the logs folder ${dir} does not exist`);
  // a quick filter before parsing: keep only whether each file holds the change name, not its text, so a large
  // logs folder is never held in memory at once
  const found = [];
  for (const file of listSessionFiles(dir)) {
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue; // a file that vanished or cannot be read is not a session of the change
    }
    found.push({ file, id: basename(file, '.jsonl'), hit: !change || text.includes(change) });
  }
  // the ids of which one file holds the change name; every copy of such an id is read again and parsed
  const wanted = new Set(found.filter((f) => f.hit).map((f) => f.id));
  const sessions = [];
  for (const { file, id } of found) {
    if (!wanted.has(id)) continue;
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue; // a file that vanished or cannot be read the second time is skipped as well
    }
    sessions.push({ id, file, ...parseJsonl(text) });
  }
  return { sessions: mergeSessions(sessions), where: `the logs folder ${dir}` };
}

const KIT_VERSION = /^x-sdd-kit:[ \t]*["']?([0-9A-Za-z][0-9A-Za-z.+-]*)/m;
const ARCHIVED = /^\d{4}-\d{2}-\d{2}-(.+)$/;

/** The `x-sdd-kit` value of a `.openspec.yaml` file, or null when the file is missing or has none. */
function versionInFile(file) {
  try {
    return KIT_VERSION.exec(readFileSync(file, 'utf8'))?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * The kit version stamped in the change on disk (spec requirement "Kit version from the change folder"): under each
 * working folder in turn, `openspec/changes/<name>/.openspec.yaml`, otherwise the latest archived folder
 * `openspec/changes/archive/<date>-<name>/.openspec.yaml`; null when none holds `x-sdd-kit`.
 * @param {string[]} folders the working folders of the covered sessions, in session order
 * @param {string} name
 */
export function kitVersionOnDisk(folders, name) {
  for (const folder of new Set(folders.filter((f) => typeof f === 'string' && f))) {
    const changes = join(folder, 'openspec', 'changes');
    const active = versionInFile(join(changes, name, '.openspec.yaml'));
    if (active) return active;
    let archived = [];
    try {
      archived = readdirSync(join(changes, 'archive')).filter((d) => ARCHIVED.exec(d)?.[1] === name).sort().reverse();
    } catch {
      // no archive folder
    }
    for (const dir of archived) {
      const version = versionInFile(join(changes, 'archive', dir, '.openspec.yaml'));
      if (version) return version;
    }
  }
  return null;
}

/** The union of intervals `{ from, to }`: sorted and disjoint. */
function union(list) {
  const out = [];
  for (const { from, to } of [...list].filter((x) => x.to > x.from).sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else out.push({ from, to });
  }
  return out;
}

/** The time two lists of intervals share (each list sorted and disjoint). */
function overlap(a, b) {
  let ms = 0;
  for (const x of a) for (const y of b) ms += Math.max(0, Math.min(x.to, y.to) - Math.max(x.from, y.from));
  return ms;
}

/**
 * Gathers the numbers of a report (the input of render.mjs toResult).
 * @param {{ change: string|null, logs?: string, files: string[], breakAfterMs: number, testCommands?: string[] }} options
 *   `testCommands`: the `--test-command` prefixes, passed to every classification of a shell command
 */
export function gather({ change = null, logs, files = [], breakAfterMs: breakMs = DEFAULT_BREAK_AFTER_MS, testCommands = [] }) {
  if (!change && !files.length) fail('a change name (--change <name>) or session files are needed');
  const { sessions: read, where } = findSessions({ change, logs, files });

  // the counted part of a session: with a change, its spans in which the change is current (change.mjs); without
  // one, the whole session as one span
  const covered = [];
  for (const session of read) {
    const events = buildEvents(session);
    if (change && !touchesChange(events, change)) continue;
    let spans;
    if (change) spans = changeSpans(events, change);
    else spans = events.start === null ? [] : [{ start: events.start, end: events.end, endsAtCall: true }];
    const part = spans.length ? { start: spans[0].start, end: spans[spans.length - 1].end } : null;
    covered.push({ session, events, spans, part });
  }
  if (change && !covered.length) fail(`no session touches the change ${change} in ${where}`);

  // the entries of waste.mjs: with a change, each session counts only its spans and the subagents starting in them;
  // `range` is the window from the first to the last span, `inRange` the spans themselves
  const entries = covered.map(({ session, events, spans, part }) => ({
    sessionId: session.id,
    events,
    ...(change ? { range: part ? [part.start, part.end] : [Infinity, -Infinity], inRange: (t) => inSpans(spans, t) } : {}),
  }));
  const inEntry = (entry, t) => !entry.inRange || entry.inRange(t);
  const subagentsOf = (entry) => entry.events.subagents.filter((s) => inEntry(entry, s.start));

  // stages, only with a change: the spans of all sessions are the parts
  const segments = change ? stages(covered.map((c) => c.events), change, covered.flatMap((c) => c.spans)) : [];
  const stageOf = (t) => {
    if (!change || !segments.length || !Number.isFinite(t)) return null;
    const at = stageAt(segments, t);
    if (at) return at;
    const before = segments.filter((s) => s.start <= t);
    return (before.length ? before[before.length - 1] : segments[0]).stage;
  };

  // kinds of time: main sessions only, summed over the spans; beside them the test time inside the subagents that
  // start in the spans. The test and E2E time in all of each span is clipped to the stages inside that span.
  let kinds = { breakAfterMs: breakMs, time: {}, runs: [] };
  const stageTestMs = new Map();
  covered.forEach(({ events, spans }, i) => {
    const subagents = subagentsOf(entries[i]);
    for (const span of spans) {
      const part = timeKinds(events, { start: span.start, end: span.end, breakAfterMs: breakMs, testCommands, subagents });
      kinds = addKinds(kinds, part);
      const moments = Object.values(part.testIntervals ?? {}).flat();
      for (const stage of new Set(segments.map((s) => s.stage))) {
        const inStage = union(
          segments
            .filter((s) => s.stage === stage)
            .map((s) => ({ from: Math.max(s.start, span.start), to: Math.min(s.end, span.end) })),
        );
        stageTestMs.set(stage, (stageTestMs.get(stage) ?? 0) + overlap(moments, inStage));
      }
    }
  });

  // tokens per stage, by the time of each model call (a subagent's calls outside the parts go to its start's stage)
  const stageTokens = new Map();
  if (change) {
    const addTo = (stage, tokens) => {
      if (!stage) return;
      stageTokens.set(stage, sumTokens([stageTokens.get(stage) ?? noTokens(), tokens]));
    };
    for (const entry of entries) {
      for (const call of entry.events.modelCalls) if (inEntry(entry, call.end)) addTo(stageOf(call.end), call.tokens);
      for (const sub of subagentsOf(entry)) {
        const fallback = stageOf(sub.start);
        for (const call of sub.events.modelCalls) addTo(stageAt(segments, call.end) ?? fallback, call.tokens);
      }
    }
  }
  const durations = stageDurations(segments);
  const stageRows = STAGES.filter((s) => s in durations).map((stage) => ({ stage, ms: durations[stage], tokens: stageTokens.get(stage) ?? noTokens() }));

  // the sessions
  let total = 0;
  let unrecognised = 0;
  const sessionRows = covered.map(({ session, events, spans, part }, i) => {
    const entry = entries[i];
    const subs = subagentsOf(entry);
    total += session.total;
    unrecognised += session.unrecognised;
    for (const sub of subs) {
      total += sub.total;
      unrecognised += sub.unrecognised;
    }
    return {
      id: session.id,
      start: part?.start ?? null,
      end: part?.end ?? null,
      elapsedMs: spans.reduce((sum, span) => sum + (span.end - span.start), 0),
      otherChanges: change ? otherChanges(events, change) : [],
      subagents: subs.length,
      tokens: tokenTotals([entry]).total,
    };
  });

  const subagentRows = entries.flatMap((entry) =>
    subagentsOf(entry).map((sub) => ({
      sessionId: entry.sessionId,
      id: sub.id,
      type: sub.type,
      description: sub.description,
      stage: stageOf(sub.start),
      start: sub.start,
      durationMs: sub.durationMs,
      firstContext: sub.firstContext,
      lastContext: sub.lastContext,
      tokens: sub.tokens,
    })),
  );

  const withStage = (item) => ({ ...item, stage: stageOf(item.start) });
  const classify = (command) => classifyCommand(command, { testCommands });
  const runs = testRunStats(entries, { testCommands });
  const runsByStage = new Map();
  for (const run of runs.runs) {
    const stage = stageOf(run.start);
    if (!runsByStage.has(stage)) runsByStage.set(stage, { test: 0, e2e: 0 });
    runsByStage.get(stage)[run.kind] += 1;
  }
  const testStages = stageRows.map(({ stage, ms }) => ({
    stage,
    ms,
    testRuns: runsByStage.get(stage)?.test ?? 0,
    e2eRuns: runsByStage.get(stage)?.e2e ?? 0,
    testAndE2eMs: stageTestMs.get(stage) ?? 0,
  }));
  const runNumbers = ({ count, ms, scopes, failed, rerunsWithoutWrite, rerunsAfterFailure, narrowed, red }) => ({
    count, ms, scopes, failed, rerunsWithoutWrite, rerunsAfterFailure, narrowed, red,
  });
  const waste = findWaste(entries, { classify });
  for (const w of Object.values(waste)) w.examples = w.examples.map(withStage);
  const top = topLists(entries);

  let version = null;
  if (change) {
    for (const { session } of covered) {
      version = kitVersion(session, change);
      if (version) break;
    }
    version ??= kitVersionOnDisk(covered.map((c) => c.events.cwd), change);
  }

  return {
    change: change ?? null,
    kitVersion: version,
    breakAfterMs: breakMs,
    testCommands: [...testCommands],
    sessions: sessionRows,
    elapsedMs: kinds.elapsed ?? 0,
    time: kinds.time,
    testTime: { subagentTestMs: kinds.subagentTestMs ?? 0, subagentE2eMs: kinds.subagentE2eMs ?? 0, testAndE2eMs: kinds.testAndE2eMs ?? 0 },
    stages: stageRows,
    testStages,
    tokens: tokenTotals(entries),
    subagents: subagentRows,
    hooks: hookStats(entries),
    hookBlocks: hookBlockList(entries),
    tests: { test: { count: runs.test.count, ms: runs.test.ms }, e2e: { count: runs.e2e.count, ms: runs.e2e.ms }, runs: runs.runs.map(withStage) },
    testRuns: { test: runNumbers(runs.test), e2e: runNumbers(runs.e2e) },
    waste,
    top: { byTime: top.byTime.map(withStage), byTokens: top.byTokens.map(withStage) },
    unrecognised: { count: unrecognised, total },
  };
}

/** The `report` sub-command. */
export function report(argv, { stdout = process.stdout } = {}) {
  const { options, positional } = parseOptions(argv, {
    '--change': 'change',
    '--logs': 'logs',
    '--break-after': 'breakAfter',
    '--test-command': 'testCommands',
    '--out': 'out',
  }, ['testCommands']);
  const result = toResult(
    gather({
      change: options.change ?? null,
      logs: options.logs,
      files: positional,
      breakAfterMs: breakAfterMs(options.breakAfter),
      testCommands: options.testCommands ?? [],
    }),
  );
  const markdown = toMarkdown(result);
  if (options.out) {
    const out = resolve(options.out);
    try {
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, 'report.md'), markdown);
      writeFileSync(join(out, 'profile.json'), `${JSON.stringify(result, null, 2)}\n`);
    } catch (error) {
      fail(`cannot write into the output folder ${options.out}: ${error.message}`);
    }
  }
  stdout.write(markdown);
  return 0;
}

/** The `compare` sub-command: exactly two result files, base first. */
export function compare(argv, { stdout = process.stdout } = {}) {
  const { positional } = parseOptions(argv, {});
  if (positional.length !== 2) fail(`two result files are needed: compare <base> <new> (got ${positional.length})`);
  const [baseFile, nextFile] = positional;
  const base = readResult(baseFile, fail);
  const next = readResult(nextFile, fail);
  stdout.write(toComparison({ base, baseFile, next, nextFile }));
  return 0;
}

/** The sub-commands by name. */
export const COMMANDS = { report, compare };

/** Runs the command line and returns the exit code. */
export function main(argv = process.argv.slice(2), { stdout = process.stdout, stderr = process.stderr } = {}) {
  const [command, ...rest] = argv;
  if (command === undefined || command === '--help' || command === '-h' || command === 'help') {
    (command === undefined ? stderr : stdout).write(USAGE);
    return command === undefined ? 1 : 0;
  }
  try {
    const run = Object.hasOwn(COMMANDS, command) ? COMMANDS[command] : null;
    if (!run) fail(`unknown sub-command ${command} (known: ${Object.keys(COMMANDS).join(', ')})`);
    return run(rest, { stdout });
  } catch (error) {
    stderr.write(`profile: ${error instanceof ProfileError ? error.message : `unexpected error: ${error?.stack ?? error}`}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main();
}
