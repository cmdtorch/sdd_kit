#!/usr/bin/env node
// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// The Hub from the command line (openspec/changes/hub-client-answers, design §1): the same actions as the tools of
// the MCP server sdd-hub, with the same results, for the hooks and for a developer in a terminal.
//   node openspec/tooling/bin/hub.mjs upload [--change <name>] [--json]
//       uploads the change (every file of its folder and its parsed questions); without --change, every active
//       change of the clarify family with clarifications.md whose files or client language changed since its last upload
//       from here; the result names the questions without a translation into SDD_HUB_CLIENT_LANGUAGE
//   node openspec/tooling/bin/hub.mjs url    --change <name> [--json]
//       the developer page address of the change in the Hub; a change the Hub does not know yet is uploaded first
//   node openspec/tooling/bin/hub.mjs status --change <name> [--json]
//       the change's links in the Hub, the questions sent and answered
//   node openspec/tooling/bin/hub.mjs pull   --change <name> [--json]
//       writes the change's unpulled client answers into clarifications.md (lib/hub-pull.mjs: ` (client)` mark,
//       three-way rule) and prints the questions written and every conflict, invalid or missing question
//   node openspec/tooling/bin/hub.mjs translate --change <name> --file <json> [--json]
//       checks and saves translations of the change's questions into SDD_HUB_CLIENT_LANGUAGE, all or nothing, and names
//       the questions still untranslated (lib/hub-translate.mjs); the file, relative to the current folder, holds the
//       list the tool hub_translate takes: [{ question, text, why, options: [{ letter, text }] }]; makes no request
//   node openspec/tooling/bin/hub.mjs settle --change <name> --question <n> --keep repository|client [--json]
//       settles one question the pull did not write, on the developer's decision
//   node openspec/tooling/bin/hub.mjs pending [--json]
//       the unpulled client answers of the changes active in this working copy
// Off unless SDD_HUB_URL and SDD_HUB_TOKEN are set. A request waits at most 60 s and is not retried. Results go to
// stdout; an error goes to stderr (with --json: `{ ok: false, error, kind }` on stdout) with exit code 1. No result
// holds a file's content or the token. `--root <dir>` names the project (default: found from the current folder).
import { readFileSync } from 'node:fs';
import { parseArgs, isMain } from '../lib/report.mjs';
import { findRoot } from '../lib/project.mjs';
import { NOT_CONFIGURED, hubConfig } from '../lib/hub-client.mjs';
import { changeAddress, changeStatus, checkChange, formatAddress, formatStatus, formatUpload, formatUploadChanged, parsedQuestions, uploadChangedToHub, uploadToHub } from '../lib/hub-sync.mjs';
import { TRANSLATIONS_SHAPE, formatTranslate, saveTranslations } from '../lib/hub-translate.mjs';
import { KEEP, formatPending, formatPull, formatSettle, pendingChanges, pullAnswers, settleAnswer } from '../lib/hub-pull.mjs';

const USAGE = [
  'Usage: hub.mjs upload [--change <name>] [--json]',
  '       hub.mjs url    --change <name> [--json]',
  '       hub.mjs status --change <name> [--json]',
  '       hub.mjs pull   --change <name> [--json]',
  '       hub.mjs translate --change <name> --file <json> [--json]',
  '       hub.mjs settle --change <name> --question <n> --keep repository|client [--json]',
  '       hub.mjs pending [--json]',
].join('\n');

/** A command error with a kind (shown as `kind` with --json). */
class CommandError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

const needChange = (args) => {
  if (typeof args.change !== 'string' || !args.change) throw new CommandError('usage', `--change <name> is required\n${USAGE}`);
  return args.change;
};

/** The list of translations in the JSON file `--file` names. */
function readTranslationList(file) {
  if (typeof file !== 'string' || !file) throw new CommandError('usage', `--file <json> is required\n${USAGE}`);
  const fail = (why) => new CommandError('file', `${file} ${why}; no translation saved`);
  let content;
  try {
    content = readFileSync(file, 'utf8');
  } catch (err) {
    throw fail(`cannot be read (${err?.code ?? 'error'})`);
  }
  let list;
  try {
    list = JSON.parse(content.replace(/^\uFEFF/, ''));
  } catch {
    throw fail('is not valid JSON'); // the parser's own message quotes the file
  }
  if (!Array.isArray(list) || !list.length) throw fail(`must hold ${TRANSLATIONS_SHAPE}`);
  return list;
}

/** Each command: (cfg, root, args) → { json, text }. */
export const COMMANDS = {
  async upload(cfg, root, args) {
    if (args.change !== undefined) {
      const result = await uploadToHub(cfg, root, needChange(args));
      return { json: result, text: formatUpload(result) };
    }
    const out = await uploadChangedToHub(cfg, root);
    const json = { ...out, errors: out.errors.map(({ change, error }) => ({ change, error: error.message, kind: error.kind ?? 'other' })) };
    return { json, text: formatUploadChanged(out), failed: out.errors.length > 0 };
  },
  async url(cfg, root, args) {
    const result = await changeAddress(cfg, root, needChange(args));
    return { json: { change: result.change, url: result.url, uploaded: result.uploaded }, text: formatAddress(result) };
  },
  async status(cfg, root, args) {
    const result = await changeStatus(cfg, root, needChange(args));
    return { json: result, text: formatStatus(result) };
  },
  async pull(cfg, root, args) {
    const result = await pullAnswers(cfg, root, needChange(args));
    return { json: result, text: formatPull(result) };
  },
  async translate(cfg, root, args) {
    const change = needChange(args);
    // the tool passes the list itself, the command line a file
    const list = Array.isArray(args.translations) ? args.translations : readTranslationList(args.file);
    checkChange(root, change);
    const result = saveTranslations(cfg, root, change, parsedQuestions(root, change), list);
    return { json: result, text: formatTranslate(result) };
  },
  async settle(cfg, root, args) {
    const change = needChange(args);
    const question = Number(args.question);
    if (!Number.isInteger(question) || question <= 0) throw new CommandError('usage', `--question <n> is required\n${USAGE}`);
    if (!KEEP.includes(args.keep)) throw new CommandError('usage', `--keep repository|client is required\n${USAGE}`);
    const result = await settleAnswer(cfg, root, change, { question, keep: args.keep });
    return { json: result, text: formatSettle(result) };
  },
  async pending(cfg, root) {
    const result = await pendingChanges(cfg, root);
    return { json: result, text: formatPending(result) };
  },
};

/** Runs hub.mjs with `argv`; returns the exit code. */
export async function main(argv = process.argv.slice(2), env = process.env) {
  const args = parseArgs(argv, ['json', 'help']);
  const name = args._[0];
  const fail = (kind, message) => {
    if (args.json) console.log(JSON.stringify({ ok: false, error: message, kind }, null, 2));
    else console.error(message);
    return 1;
  };
  if (args.help) {
    console.log(USAGE);
    return 0;
  }
  const command = Object.hasOwn(COMMANDS, name ?? '') ? COMMANDS[name] : null;
  if (!command) return fail('usage', USAGE);
  const cfg = hubConfig(env);
  if (!cfg) return fail('not-configured', NOT_CONFIGURED);
  const root = typeof args.root === 'string' ? args.root : findRoot();
  if (!root) return fail('usage', 'no openspec/ directory found (run inside the project or pass --root)');
  try {
    const { json, text, failed } = await command(cfg, root, args);
    console.log(args.json ? JSON.stringify(json, null, 2) : text);
    return failed ? 1 : 0;
  } catch (err) {
    if (err?.kind && typeof err.message === 'string') return fail(err.kind, err.message);
    throw err;
  }
}

if (isMain(import.meta.url)) {
  process.exitCode = await main();
}
