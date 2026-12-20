#!/usr/bin/env node
// A stand-in for `claude` in the bench tests (bench/bench.mjs run --claude "node <this file>"). It never calls a model.
//
// BENCH_STUB_SCRIPT names a JSON file:
//   { "calls": "<file>", "turns": [turn, ...] }
// Each call plays the next turn; after the last one, the last turn repeats. The turn count is kept in
// `<script>.count`, so one script spans every feature of a run. A turn:
//   { "session": "<id>",          session id to report (default: the --resume id, else `stub-<call number>`)
//     "noSession": true,          report no session id at all
//     "cost": 1.5,                total_cost_usd of the result line (default 0)
//     "exit": 0,                  exit code (default 0)
//     "sleepMs": 0,               wait before the turn ends
//     "write": { "<path>": "<text>" },   files to write, relative to the working folder (folders are created)
//     "delete": ["<path>"],              files or folders to delete
//     "rename": [["<from>", "<to>"]],    files or folders to move (the target's folder is created)
//     "result": "<text>",         the agent's last message (default "done")
//     "stderr": "<text>",         text written to standard error
//     "list": true }              record the files of the working folder (see below)
// Every call appends one JSON line `{ "argv": [...], "cwd": "<folder>", "message": "<-p value>", "turn": <n> }` to
// the calls file before it plays the turn; with `list`, the line also holds `files`: the paths of every file under
// the working folder, relative to it and sorted, without `node_modules/` and `.git/`. Output: a `system`/`init` stream-json line and a `result` line.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const scriptFile = process.env.BENCH_STUB_SCRIPT;
if (!scriptFile) {
  process.stderr.write('bench-stub-claude: BENCH_STUB_SCRIPT is not set\n');
  process.exit(2);
}
const script = JSON.parse(readFileSync(scriptFile, 'utf8'));
const argv = process.argv.slice(2);
const valueOf = (flag) => {
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : undefined;
};

const countFile = `${scriptFile}.count`;
const n = existsSync(countFile) ? Number(readFileSync(countFile, 'utf8')) : 0;
writeFileSync(countFile, String(n + 1));
const turns = script.turns ?? [];
const turn = turns.length ? turns[Math.min(n, turns.length - 1)] : {};

const cwd = process.cwd();
/** The files under `dir`, relative to the working folder, without node_modules/ and .git/. */
const filesUnder = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === 'node_modules' || e.name === '.git') return [];
    const path = join(dir, e.name);
    return e.isDirectory() ? filesUnder(path) : [relative(cwd, path)];
  });

if (script.calls) {
  const call = { argv, cwd, message: valueOf('-p'), turn: n + 1 };
  if (turn.list) call.files = filesUnder(cwd).sort();
  appendFileSync(script.calls, `${JSON.stringify(call)}\n`);
}

for (const [path, text] of Object.entries(turn.write ?? {})) {
  mkdirSync(dirname(join(cwd, path)), { recursive: true });
  writeFileSync(join(cwd, path), text);
}
for (const path of turn.delete ?? []) rmSync(join(cwd, path), { recursive: true, force: true });
for (const [from, to] of turn.rename ?? []) {
  mkdirSync(dirname(join(cwd, to)), { recursive: true });
  renameSync(join(cwd, from), join(cwd, to));
}
if (turn.sleepMs) await new Promise((r) => setTimeout(r, turn.sleepMs));

const sessionId = turn.noSession ? undefined : (turn.session ?? valueOf('--resume') ?? `stub-${n + 1}`);
const exit = turn.exit ?? 0;
const line = (obj) => process.stdout.write(`${JSON.stringify(obj)}\n`);
if (sessionId) line({ type: 'system', subtype: 'init', session_id: sessionId });
const result = { type: 'result', subtype: exit ? 'error' : 'success', is_error: exit !== 0, total_cost_usd: turn.cost ?? 0, result: turn.result ?? 'done' };
if (sessionId) result.session_id = sessionId;
line(result);
if (turn.stderr) process.stderr.write(`${turn.stderr}\n`);
process.exit(exit);
