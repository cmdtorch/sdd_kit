#!/usr/bin/env node
// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// test-run-guard — PreToolUse hook (Bash). Holds the two test-run rules of openspec/protocols/testing.md where the
// project's `openspec/test-commands.md` allows it, from the `Full suite` commands of that file alone:
//   - inside a `task-implementer` subagent (the input's `agent_type`, docs/openspec-facts.md K19) the full suite is
//     blocked: a task group or a fix runs only its own test files; the full suite runs only when the developer asks
//     for it, by the main agent;
//   - anywhere else a long full suite (2 minutes or more, or no duration written) is blocked when it is not started
//     with the Bash tool's background mode (`tool_input.run_in_background`, K20).
// A part of the command line (split at `;`, `&&`, `||`, `|`, `&`, newlines) matches when its words, after leading
// VAR=value, the wrappers and trailing redirections are dropped, equal the words of a full-suite command. A command
// inside a quoted string (`bash -c "…"`) is not looked at, nor is a heredoc body: the lines after `<<WORD`,
// `<<-WORD` or a quoted word, up to the line that holds only the word (after leading tabs with `<<-`; no such line
// drops the rest), are dropped before quotes are masked. The operator line and the lines after the delimiter are
// looked at; a here-string `<<<` and a `<<` inside quotes start no heredoc. The hook reads no change and no stamp,
// names no test tool and fails open: no file, `none`, no `Full suite` item or any error blocks nothing.
import { runHook, hookRoot, block } from '../lib/hook-io.mjs';
import { isMain } from '../lib/report.mjs';
import { commandParts, words } from '../lib/command-line.mjs';
import { readTestCommands, TEST_COMMANDS_FILE } from '../lib/test-commands.mjs';

export const SUBAGENT = 'task-implementer';
export const LONG_MINUTES = 2;

const QUOTE = '\u0000';
const DUP = '\u0001dup\u0001'; // a complete redirection like `2>&1`, kept as one word

/** A complete redirection word (`>out.log`, `2>/dev/null`, `2>&1`), an operator awaiting its target (`>`), or neither. */
function redirection(word) {
  if (word === DUP || /^\d*(>>?|<)\S+$/.test(word)) return 'complete';
  if (/^\d*(>>?|<)$/.test(word)) return 'operator';
  return null;
}

/** The command words of a part without its trailing redirections, or null when something else follows them. */
function commandWords(part) {
  const w = words(part);
  const k = w.findIndex((x) => redirection(x));
  if (k < 0) return w;
  for (let i = k; i < w.length; i++) {
    const r = redirection(w[i]);
    if (r === 'complete') continue;
    if (r === 'operator' && i + 1 < w.length) {
      i++;
      continue;
    }
    return null;
  }
  return w.slice(0, k);
}

// A heredoc operator at the start of the text: `<<` or `<<-`, an optional space, the word bare (`EOF`, `\EOF`) or in
// single or double quotes. The caller checks that it is not a here-string `<<<`.
const HEREDOC = /^<<(-?)[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|\\?([^\s;&|<>()'"`]+))/;

/** The heredocs a line opens, in order: [{ word, tabs }]; `<<` inside quotes and `<<<` open none. */
function heredocsOf(line, state) {
  const found = [];
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (state.quote === "'") {
      if (c === "'") state.quote = null;
      continue;
    }
    if (c === '\\') {
      i++;
      continue;
    }
    if (state.quote === '"') {
      if (c === '"') state.quote = null;
      continue;
    }
    if (c === "'" || c === '"') {
      state.quote = c;
      continue;
    }
    if (c !== '<' || line[i + 1] !== '<' || line[i - 1] === '<' || line[i + 2] === '<') continue;
    const m = HEREDOC.exec(line.slice(i));
    if (!m) continue;
    found.push({ word: m[2] ?? m[3] ?? m[4], tabs: m[1] === '-' });
    i += m[0].length - 1;
  }
  return found;
}

/** The command line without the body lines of its heredocs; the operator line and the lines after the delimiter stay. */
export function withoutHeredocBodies(command) {
  const lines = String(command).split('\n');
  const kept = [];
  const state = { quote: null };
  let pending = [];
  for (const line of lines) {
    if (pending.length) {
      const { word, tabs } = pending[0];
      if ((tabs ? line.replace(/^\t+/, '') : line) === word) pending.shift();
      continue;
    }
    kept.push(line);
    pending = heredocsOf(line, state);
  }
  return kept.join('\n');
}

/** The parts of a command line, each as its normalised words; text inside quotes never splits a part. */
export function partWords(command) {
  const quoted = [];
  const masked = withoutHeredocBodies(command)
    .replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, (q) => {
      quoted.push(q);
      return `${QUOTE}${quoted.length - 1}${QUOTE}`;
    })
    .replace(/\d*>&(\d+|-)/g, ` ${DUP} `)
    .replace(/&>/g, '>');
  const restore = (s) => s.replace(new RegExp(`${QUOTE}(\\d+)${QUOTE}`, 'g'), (_, i) => quoted[Number(i)]);
  return commandParts(masked)
    .map((p) => commandWords(restore(p)))
    .filter((w) => w && w.length);
}

/** The first `Full suite` item the command line runs: { section, command, minutes, oneFile } or null. */
export function fullSuiteRun(parsed, command) {
  if (!parsed || parsed.none) return null;
  const parts = partWords(command).map((w) => w.join(' '));
  for (const [section, items] of Object.entries(parsed.sections || {})) {
    const suite = items['Full suite'];
    if (!suite) continue;
    const target = words(suite.command).join(' ');
    if (target && parts.includes(target)) return { section, command: suite.command, minutes: suite.minutes, oneFile: items['One file']?.command || null };
  }
  return null;
}

/** The block message for a hook input, or null when the call passes. */
export function testRunReason(input, parsed) {
  if (input.tool_name !== 'Bash') return null;
  const run = fullSuiteRun(parsed, input.tool_input?.command || '');
  if (!run) return null;
  const where = `\`${run.command}\` is the project's full-suite command (${TEST_COMMANDS_FILE}${run.section ? `, section \`${run.section}\`` : ''})`;
  if (input.agent_type === SUBAGENT) {
    const oneFile = run.oneFile ? `\`${run.oneFile}\`` : "the project's one-file command";
    return [
      `sdd-kit test-run-guard: ${where}, and a ${SUBAGENT} subagent does not run it.`,
      `A task group, and every fix, runs only its own test files, each with ${oneFile}; the full suite runs only when the developer asks for it, by the main agent (\`## Tests\` of .claude/agents/task-implementer.md).`,
    ].join('\n');
  }
  const long = run.minutes === null || run.minutes >= LONG_MINUTES;
  if (long && input.tool_input?.run_in_background !== true) {
    const how = run.minutes === null ? 'has no duration written, so it counts as long' : `takes ${run.minutes} min`;
    return [
      `sdd-kit test-run-guard: ${where} and ${how}.`,
      'Start it in the background (the Bash tool with run_in_background set to true), end your step and wait for the notice that it ended, without sleep-and-check commands (openspec/protocols/testing.md).',
    ].join('\n');
  }
  return null;
}

if (isMain(import.meta.url)) {
  runHook('test-run-guard', (input) => {
    if (input.tool_name !== 'Bash') return;
    const root = hookRoot(input);
    if (!root) return;
    const reason = testRunReason(input, readTestCommands(root));
    if (reason) block(reason);
  });
}
