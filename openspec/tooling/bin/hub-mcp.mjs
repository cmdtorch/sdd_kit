#!/usr/bin/env node
// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// The local MCP server `sdd-hub` (openspec/changes/hub-client-answers, design §7): the Hub tools for the agent.
// Claude Code starts it from the project's `.mcp.json` (the installer registers it there):
//   "sdd-hub": { "command": "node", "args": ["${CLAUDE_PROJECT_DIR:-.}/openspec/tooling/bin/hub-mcp.mjs"],
//                "env": { "SDD_HUB_URL": "${SDD_HUB_URL:-}", "SDD_HUB_TOKEN": "${SDD_HUB_TOKEN:-}",
//                         "SDD_HUB_CLIENT_LANGUAGE": "${SDD_HUB_CLIENT_LANGUAGE:-}" } }
// Claude Code expands the references, so the token stays in the environment and never in the file.
//
// Protocol: newline-delimited JSON-RPC 2.0 on stdin and stdout, no npm dependency. Methods: `initialize` (answers the
// client's protocol version), `notifications/initialized` and other notifications (no answer), `ping`, `tools/list`,
// `tools/call`; any other request is the error -32601, an unreadable line -32700, an unknown tool -32602. Logs go only
// to stderr. The server ends when stdin ends.
//
// Tools (each takes `change`): hub_upload, hub_url, hub_status, hub_pull, hub_translate (also `translations`, a list of
// { question, text, why, options }; it makes no request) and hub_settle (also `question` and
// `keep: repository|client`). Each calls the same code as the command of the same name of bin/hub.mjs (COMMANDS) and
// answers the same short text, never a file's content or the token. Off unless SDD_HUB_URL and SDD_HUB_TOKEN are set:
// every call then answers "Hub is not configured: set SDD_HUB_URL and SDD_HUB_TOKEN". A request waits at most 60 s
// (TOOL_REQUEST_MS) and is not retried; a failure is a tool result with `isError`.
// The project: `--root <dir>`, else CLAUDE_PROJECT_DIR, else found from the current folder.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StringDecoder } from 'node:string_decoder';
import { parseArgs, isMain } from '../lib/report.mjs';
import { findRoot } from '../lib/project.mjs';
import { NOT_CONFIGURED, hubConfig } from '../lib/hub-client.mjs';
import { KEEP } from '../lib/hub-pull.mjs';
import { TRANSLATIONS_SHAPE } from '../lib/hub-translate.mjs';
import { COMMANDS } from './hub.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SERVER_NAME = 'sdd-hub';
/** Answered when the client names no protocol version. */
export const PROTOCOL_VERSION = '2025-06-18';

function kitVersion() {
  try {
    return JSON.parse(readFileSync(join(HERE, '..', 'kit.json'), 'utf8')).kitVersion ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

const CHANGE = { type: 'string', description: 'The name of an active change (a folder of openspec/changes/).' };

/** The tools: name → { command of hub.mjs, description, inputSchema }. */
export const TOOLS = {
  hub_upload: {
    command: 'upload',
    description: 'Upload a change to the Hub: every file of its folder and its parsed questions. Answers a confirmation and the change\'s Hub address.',
    inputSchema: { type: 'object', properties: { change: CHANGE }, required: ['change'] },
  },
  hub_url: {
    command: 'url',
    description: 'The developer page address of a change in the Hub; a change the Hub does not know yet is uploaded first. Use it when the developer asks for the Hub link.',
    inputSchema: { type: 'object', properties: { change: CHANGE }, required: ['change'] },
  },
  hub_status: {
    command: 'status',
    description: 'The links of a change in the Hub, open or closed, with the questions sent and answered.',
    inputSchema: { type: 'object', properties: { change: CHANGE }, required: ['change'] },
  },
  hub_pull: {
    command: 'pull',
    description: 'Write the unpulled client answers of a change into clarifications.md (marked " (client)", three-way conflict rule). Answers the questions written and every conflict, invalid or missing question; follow openspec/protocols/hub.md.',
    inputSchema: { type: 'object', properties: { change: CHANGE }, required: ['change'] },
  },
  hub_translate: {
    command: 'translate',
    description: 'Save translations of questions, not answers, of a change into the client\'s language (SDD_HUB_CLIENT_LANGUAGE), by question number. Saves all of them or, on any error, none; answers the questions saved and those still untranslated. clarifications.md is not changed and no request is made: the upload at the end of the turn sends the translations.',
    inputSchema: {
      type: 'object',
      properties: {
        change: CHANGE,
        translations: {
          type: 'array',
          minItems: 1,
          description: 'One item per question; the saved translations of other questions are kept.',
          items: {
            type: 'object',
            properties: {
              question: { type: 'integer', minimum: 1, description: 'The question number (Q<n>), each one once.' },
              text: { type: 'string', description: 'The translated question, without the mark "(select all that apply)".' },
              why: { type: ['string', 'null'], description: 'The translated "Why this is asked:" text; required when the question has one.' },
              options: {
                type: 'array',
                description: 'Every option of the question with its own letter, X included; left out when the question has no options.',
                items: {
                  type: 'object',
                  properties: {
                    letter: { type: 'string', description: 'The letter of the original option, for example A.' },
                    text: { type: 'string', description: 'The translated option text, without the letter.' },
                  },
                  required: ['letter', 'text'],
                },
              },
            },
            required: ['question', 'text'],
          },
        },
      },
      required: ['change', 'translations'],
    },
  },
  hub_settle: {
    command: 'settle',
    description: 'Settle one question the pull did not write, only on the developer\'s decision: keep the repository answer or take the client\'s.',
    inputSchema: {
      type: 'object',
      properties: {
        change: CHANGE,
        question: { type: 'integer', minimum: 1, description: 'The question number (Q<n>).' },
        keep: { type: 'string', enum: [...KEEP], description: 'repository: keep the answer in the file; client: write the client answer.' },
      },
      required: ['change', 'question', 'keep'],
    },
  },
};

const log = (...parts) => process.stderr.write(`sdd-hub: ${parts.join(' ')}\n`);
const toolText = (text, isError = false) => ({ content: [{ type: 'text', text }], ...(isError ? { isError: true } : {}) });

class RpcError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** Checks the arguments of a tool before any request; returns an error text or null. */
function badArguments(name, args) {
  if (typeof args.change !== 'string' || !args.change.trim()) return `${name} needs \`change\`: the name of an active change`;
  if (name === 'hub_translate' && (!Array.isArray(args.translations) || !args.translations.length)) {
    return `hub_translate needs \`translations\`: ${TRANSLATIONS_SHAPE}`;
  }
  if (name === 'hub_settle') {
    const q = Number(args.question);
    if (!Number.isInteger(q) || q <= 0) return 'hub_settle needs `question`: the question number';
    if (!KEEP.includes(args.keep)) return 'hub_settle needs `keep`: repository or client';
  }
  return null;
}

/** Runs one tool → an MCP tool result. */
export async function callTool(name, args = {}, { env = process.env, root } = {}) {
  const tool = Object.hasOwn(TOOLS, name) ? TOOLS[name] : null;
  if (!tool) throw new RpcError(-32602, `Unknown tool: ${name}`);
  const cfg = hubConfig(env);
  if (!cfg) return toolText(NOT_CONFIGURED, true);
  const bad = badArguments(name, args ?? {});
  if (bad) return toolText(bad, true);
  if (!root) return toolText('No openspec/ directory found: start the server inside the project (CLAUDE_PROJECT_DIR)', true);
  const cliArgs = { _: [tool.command], change: args.change.trim() };
  if (name === 'hub_settle') Object.assign(cliArgs, { question: String(args.question), keep: args.keep });
  if (name === 'hub_translate') cliArgs.translations = args.translations;
  try {
    const { text, failed } = await COMMANDS[tool.command](cfg, root, cliArgs);
    return toolText(text, Boolean(failed));
  } catch (err) {
    if (err?.kind && typeof err.message === 'string') return toolText(err.message, true);
    log(`${name} failed:`, err?.stack ?? String(err));
    return toolText(`${name} failed: ${err?.message ?? String(err)}`, true);
  }
}

/** Answers one JSON-RPC message; resolves with the response object, or null for a notification. */
export async function handleMessage(msg, ctx) {
  const isRequest = msg && typeof msg === 'object' && !Array.isArray(msg) && Object.hasOwn(msg, 'id') && msg.id !== null;
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.method !== 'string') {
    return isRequest || !msg || typeof msg !== 'object' ? { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid request' } } : null;
  }
  const respond = (result) => (isRequest ? { jsonrpc: '2.0', id: msg.id, result } : null);
  const fail = (code, message) => (isRequest ? { jsonrpc: '2.0', id: msg.id, error: { code, message } } : null);
  const params = msg.params && typeof msg.params === 'object' ? msg.params : {};
  try {
    switch (msg.method) {
      case 'initialize':
        return respond({
          protocolVersion: typeof params.protocolVersion === 'string' && params.protocolVersion ? params.protocolVersion : PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: SERVER_NAME, version: kitVersion() },
          instructions: 'Hub tools of sdd-kit: upload a change, its Hub address and status, pull client answers, save translations of the questions for the client and settle what a pull did not write. Follow openspec/protocols/hub.md.',
        });
      case 'ping':
        return respond({});
      case 'tools/list':
        return respond({ tools: Object.entries(TOOLS).map(([name, t]) => ({ name, description: t.description, inputSchema: t.inputSchema })) });
      case 'tools/call':
        return respond(await callTool(params.name, params.arguments ?? {}, ctx));
      default:
        if (!isRequest) return null; // notifications/initialized, notifications/cancelled, …
        return fail(-32601, `Method not found: ${msg.method}`);
    }
  } catch (err) {
    if (err instanceof RpcError) return fail(err.code, err.message);
    log(`${msg.method} failed:`, err?.stack ?? String(err));
    return fail(-32603, `Internal error: ${err?.message ?? String(err)}`);
  }
}

/** Serves JSON-RPC on `input` / `output` until the input ends. */
export function serve({ input = process.stdin, output = process.stdout, env = process.env, root } = {}) {
  const ctx = { env, root };
  const write = (response) => {
    if (response) output.write(`${JSON.stringify(response)}\n`);
  };
  const pending = new Set();
  const onLine = (line) => {
    if (!line.trim()) return;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      return;
    }
    const job = handleMessage(msg, ctx).then(write, (err) => log('unexpected failure:', err?.stack ?? String(err)));
    pending.add(job);
    job.finally(() => pending.delete(job));
  };
  // Lines end at \n only. Not node:readline: since Node 24 it also ends a line at U+2028 and U+2029, which JSON allows
  // inside a text, for example of a translation.
  const decoder = new StringDecoder('utf8');
  let rest = '';
  input.on('data', (chunk) => {
    const lines = (rest + (typeof chunk === 'string' ? chunk : decoder.write(chunk))).split('\n');
    rest = lines.pop();
    lines.forEach(onLine);
  });
  return new Promise((done) => {
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      onLine(rest + decoder.end()); // a last line without \n
      Promise.allSettled([...pending]).then(() => done());
    };
    input.on('end', end);
    input.on('close', end);
  });
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2), []);
  const start = typeof args.root === 'string' ? args.root : process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const root = findRoot(start);
  if (!root) log(`no openspec/ directory found from ${start}; every tool call answers with an error`);
  await serve({ root });
}
