// One agent turn of the bench (spec bench/run "The agent command", "Agent failure").
//
//   agentArgs({ message, sessionId, model })   the arguments after the command:
//                                              -p <message> --output-format stream-json --verbose --model <model>
//                                              --dangerously-skip-permissions [--resume <session id>]
//   runTurn({ command, message, sessionId, model, cwd, env })
//                                              runs `<command> <agentArgs>` in `cwd` (the command is split on spaces,
//                                              so tests pass `node <stub>`) and resolves, when it exits, to
//                                              { sessionId, cost, isError, exitCode, result, output }
//   parseStream(text)                          { sessionId, cost, isError, result } of a stream-json output
//
// The stream-json output holds one JSON object per line; only `session_id`, `total_cost_usd`, `is_error` and the
// `result` text of the `result` line are read, other lines are kept in `output` only. `cost` is that
// `total_cost_usd`: with `--resume`, the total of the whole session so far, not of the turn (lib/drive.mjs takes
// the difference). No timeout cuts a turn: the bench checks its limits between turns. `output` is standard output
// and standard error as they came.
import { spawn } from 'node:child_process';

export function agentArgs({ message, sessionId = null, model }) {
  const args = ['-p', message, '--output-format', 'stream-json', '--verbose', '--model', model, '--dangerously-skip-permissions'];
  if (sessionId) args.push('--resume', sessionId);
  return args;
}

export function parseStream(text) {
  const out = { sessionId: null, cost: 0, isError: false, result: '' };
  for (const line of text.split('\n')) {
    if (!line.trim().startsWith('{')) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    if (typeof obj.session_id === 'string' && obj.session_id) out.sessionId = obj.session_id;
    if (obj.type === 'result') {
      if (typeof obj.total_cost_usd === 'number') out.cost = obj.total_cost_usd;
      out.isError = obj.is_error === true;
      if (typeof obj.result === 'string') out.result = obj.result;
    }
  }
  return out;
}

export function runTurn({ command, message, sessionId = null, model, cwd, env = process.env }) {
  const [bin, ...pre] = command.trim().split(/\s+/);
  // a bench started from inside a Claude Code session must still be able to start the agent
  const childEnv = { ...env };
  delete childEnv.CLAUDECODE;
  return new Promise((resolvePromise) => {
    let stdout = '';
    let output = '';
    const child = spawn(bin, [...pre, ...agentArgs({ message, sessionId, model })], { cwd, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => {
      stdout += d;
      output += d;
    });
    child.stderr.on('data', (d) => {
      output += d;
    });
    const done = (exitCode, extra = '') => {
      const parsed = parseStream(stdout);
      resolvePromise({ ...parsed, exitCode, output: output + extra });
    };
    child.on('error', (e) => done(127, `${e.message}\n`));
    child.on('close', (code, signal) => done(code ?? 1, signal ? `killed by ${signal}\n` : ''));
  });
}
