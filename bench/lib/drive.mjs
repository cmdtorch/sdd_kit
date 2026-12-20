// One feature of a bench run, from the project copy to the archived change or a stop (spec bench/run "A fresh
// project per feature", "Setup failure", "Agent failure", "The next message in planning", "The next message after
// planning", "The start message", "Limits").
//
//   startMessage(feature)            the first message: `/openspec-new-change <change> --schema <schema>`, for clarify
//                                    a line `Depth: <depth>. Answer mode: file.`, an empty line and the request
//   changeState(dir, change)         { active, archived, folder, openTasks, doneTasks, applyReport } read from
//                                    `openspec/changes/<change>/` or an archive folder ending in `-<change>`
//   planningDone(dir, change)        true when `openspec status --change <change> --json` succeeds and every
//                                    planning artifact is `done` or `skipped`
//   runFeature({ feature, source, kit, workDir, outDir, claude, model, limits, env })
//                                    resolves to { feature, change, projectDir, sessions, cost, startedAt, endedAt,
//                                    stopped, archived, log }: `stopped` is `setup`, `agent-error`, `cost`, `time` or
//                                    `turns`, or null when the change ended archived; `sessions` lists the session
//                                    ids in order of first use; `log` is the path of `<outDir>/run.log`
//
// The state of one feature: the stage (`planning`, `apply`, `verify`, `archive`), the session id, the turns per
// stage, the last total cost per session, the cost sum, the time of the first agent call and the commands sent.
// After each turn, in this order: a non-zero exit or no session id stops the feature as `agent-error`; an archived
// change ends it; the cost sum and the time since the first call are checked against the limits; then the next
// message is picked, and a stage whose turns already reached `--max-turns` stops the feature as `turns`. A running
// turn is never cut.
//
// The cost of a turn (spec bench/run "Turn cost"): the CLI's `total_cost_usd` is the total of the whole session so
// far, so a turn costs that total minus the total of the previous turn of the same session id (the whole total on the
// first turn of a session), never below 0. The cost sum adds the turn costs.
//
// After planning, a message that is not a slash command answers the agent's last message (spec bench/answers "The
// chat reply after planning"): the first matching `## After planning` entry (never a `## Chat` entry: those are for
// planning), else the message with ` Where a choice is open, take your recommendation.` added; the reply and its
// source go into run.log.
//
// run.log lines start with an ISO time: `send [<stage>, new session|session <id>]: <message>` (later lines of the
// message indented by two spaces), `turn [<stage> <n>]: session <id>, cost <usd> USD (session total <usd> USD),
// exit <code>, end <time>`, the answers and the chat replies with their sources (lib/answers.mjs),
// `setup: <command>` per setup step, and at the end `stop: <reason>` or `end: archived` (without a time).
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { answerQuestions, chatReply, withRecommendation } from './answers.mjs';
import { runTurn } from './agent.mjs';
import { setupProject } from './project.mjs';

export function startMessage(feature) {
  const head = [`/openspec-new-change ${feature.change} --schema ${feature.schema}`];
  if (feature.schema === 'clarify') head.push(`Depth: ${feature.depth}. Answer mode: file.`);
  return `${head.join('\n')}\n\n${feature.request}`;
}

const countOf = (text, re) => (text.match(re) ?? []).length;

export function changeState(dir, change) {
  const active = join(dir, 'openspec', 'changes', change);
  const archiveDir = join(dir, 'openspec', 'changes', 'archive');
  const archivedName = existsSync(archiveDir)
    ? readdirSync(archiveDir).filter((n) => n.endsWith(`-${change}`)).sort().pop()
    : undefined;
  const isActive = existsSync(active);
  const folder = isActive ? active : archivedName ? join(archiveDir, archivedName) : null;
  const tasksFile = folder ? join(folder, 'tasks.md') : null;
  const tasks = tasksFile && existsSync(tasksFile) ? readFileSync(tasksFile, 'utf8') : '';
  return {
    active: isActive,
    archived: !isActive && Boolean(archivedName),
    folder,
    openTasks: countOf(tasks, /^\s*- \[ \]/gm),
    doneTasks: countOf(tasks, /^\s*- \[[xX]\]/gm),
    applyReport: Boolean(folder && existsSync(join(folder, 'apply-report.md'))),
  };
}

export function planningDone(dir, change, env = process.env) {
  const r = spawnSync('openspec', ['status', '--change', change, '--json'], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...env, OPENSPEC_TELEMETRY: '0', DO_NOT_TRACK: '1' },
  });
  if (r.status !== 0 || !r.stdout) return false;
  let status;
  try {
    status = JSON.parse(r.stdout.slice(r.stdout.search(/[[{]/)));
  } catch {
    return false;
  }
  const artifacts = status.artifacts ?? [];
  const planning = status.actionContext?.planningArtifacts;
  const wanted = Array.isArray(planning) ? artifacts.filter((a) => planning.includes(a.id)) : artifacts;
  return wanted.length > 0 && wanted.every((a) => a.status === 'done' || a.status === 'skipped');
}

/** A run.log writer for `file`. */
function logger(file) {
  const stamp = () => new Date().toISOString();
  return {
    line: (text) => appendFileSync(file, `${stamp()} ${String(text).replace(/\n/g, '\n  ')}\n`),
    raw: (text) => appendFileSync(file, text.endsWith('\n') ? text : `${text}\n`),
  };
}

/**
 * The next message after a planning turn, or null for none. Writes the answers into clarifications.md first.
 * Returns { message, stage, newSession }.
 */
function nextInPlanning({ dir, feature, result, log, env }) {
  const clarFile = join(dir, 'openspec', 'changes', feature.change, 'clarifications.md');
  if (existsSync(clarFile)) {
    const { text, log: answers } = answerQuestions(readFileSync(clarFile, 'utf8'), feature.answers.questions);
    if (answers.length) {
      writeFileSync(clarFile, text);
      for (const a of answers) log.line(a);
      return { message: 'The answers are in clarifications.md. Go on.', stage: 'planning', newSession: false };
    }
  }
  const state = changeState(dir, feature.change);
  if (!state.active || !planningDone(dir, feature.change, env)) {
    const reply = chatReply(result ?? '', feature.answers.chat);
    log.line(reply.log);
    return { message: reply.reply, stage: 'planning', newSession: false };
  }
  return { message: `/openspec-apply-change ${feature.change}`, stage: 'apply', newSession: true };
}

/** The bench's own message after a turn of apply, verify or archive. */
function plainAfterPlanning({ dir, feature, stage, sent }) {
  const c = feature.change;
  const state = changeState(dir, c);
  if (state.openTasks > 0) return { message: `Go on with the open tasks of ${c}.`, stage };
  if (!state.applyReport) return { message: `Finish the apply of ${c}.`, stage };
  if (!sent.has('verify')) return { message: `/openspec-verify-change ${c}`, stage: 'verify', command: 'verify' };
  if (!sent.has('archive')) return { message: `/openspec-archive-change ${c}`, stage: 'archive', command: 'archive' };
  return { message: `Fix what blocks the archive of ${c}, then archive it.`, stage };
}

/** The next message after a turn of apply, verify or archive: a plain message answers the agent's last message. */
function nextAfterPlanning({ dir, feature, stage, sent, result, log }) {
  const next = plainAfterPlanning({ dir, feature, stage, sent });
  if (next.command) return next;
  const reply = chatReply(result ?? '', feature.answers.afterPlanning, withRecommendation(next.message));
  log.line(reply.log);
  return { ...next, message: reply.reply };
}

/** USD rounded to a millionth, so a difference of two totals prints without float noise. */
const usd = (n) => Math.round(n * 1e6) / 1e6;

export async function runFeature({ feature, source, kit, workDir, outDir, claude, model, limits, env = process.env }) {
  mkdirSync(outDir, { recursive: true });
  const logFile = join(outDir, 'run.log');
  writeFileSync(logFile, '');
  const log = logger(logFile);
  const startedAt = new Date().toISOString();
  const result = {
    feature: feature.id,
    change: feature.change,
    projectDir: null,
    sessions: [],
    cost: 0,
    startedAt,
    endedAt: null,
    stopped: null,
    archived: false,
    log: logFile,
  };
  const finish = (stopped) => {
    result.stopped = stopped;
    result.endedAt = new Date().toISOString();
    log.raw(stopped ? `stop: ${stopped}` : 'end: archived');
    return result;
  };

  log.line(`feature ${feature.id}: change ${feature.change}, schema ${feature.schema}, kit ${kit.label}, model ${model}`);
  const setup = setupProject({ source, workDir, id: feature.id, kitDir: kit.dir, env });
  result.projectDir = setup.dir;
  log.line(`project: ${setup.dir}`);
  for (const s of setup.steps) {
    if (s.status === 0) log.line(`setup: ${s.command}\n${s.output.trimEnd()}`);
    else log.line(`setup failed: ${s.command} (exit ${s.status})\n${s.output.trimEnd()}`);
  }
  if (!setup.ok) return finish('setup');

  const dir = setup.dir;
  const turns = { planning: 0, apply: 0, verify: 0, archive: 0 };
  const sent = new Set();
  let stage = 'planning';
  let sessionId = null;
  let message = startMessage(feature);
  let firstCall = null;
  const sessionTotals = new Map();

  for (;;) {
    turns[stage] += 1;
    log.line(`send [${stage}, ${sessionId ? `session ${sessionId}` : 'new session'}]: ${message}`);
    if (firstCall === null) firstCall = Date.now();
    const turn = await runTurn({ command: claude, message, sessionId, model, cwd: dir, env });
    const before = turn.sessionId ? (sessionTotals.get(turn.sessionId) ?? 0) : 0;
    const turnCost = usd(Math.max(0, turn.cost - before));
    if (turn.sessionId) sessionTotals.set(turn.sessionId, turn.cost);
    result.cost = usd(result.cost + turnCost);
    log.line(
      `turn [${stage} ${turns[stage]}]: session ${turn.sessionId ?? 'none'}, cost ${turnCost} USD (session total ${turn.cost} USD), exit ${turn.exitCode}, end ${new Date().toISOString()}`,
    );
    if (turn.exitCode !== 0 || !turn.sessionId) {
      log.line(`agent error: ${turn.exitCode !== 0 ? `exit code ${turn.exitCode}` : 'no session id'}\n${turn.output.trimEnd()}`);
      return finish('agent-error');
    }
    sessionId = turn.sessionId;
    if (!result.sessions.includes(sessionId)) result.sessions.push(sessionId);
    if (changeState(dir, feature.change).archived) {
      result.archived = true;
      return finish(null);
    }
    if (result.cost >= limits.maxCost) return finish('cost');
    if (Date.now() - firstCall >= limits.maxMinutes * 60_000) return finish('time');

    const next =
      stage === 'planning'
        ? nextInPlanning({ dir, feature, result: turn.result, log, env })
        : nextAfterPlanning({ dir, feature, stage, sent, result: turn.result, log });
    if (turns[next.stage] >= limits.maxTurns) return finish('turns');
    if (next.command) sent.add(next.command);
    if (next.newSession) sessionId = null;
    stage = next.stage;
    message = next.message;
  }
}
