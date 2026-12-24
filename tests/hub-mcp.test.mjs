// The local MCP server sdd-hub (openspec/tooling/bin/hub-mcp.mjs, change hub-client-answers design §7): started as a
// child process in a temporary project and spoken to as Claude Code does, newline-delimited JSON-RPC 2.0 over stdin
// and stdout, against the fake Hub of tests/helpers/fake-hub.mjs. No network.
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { startFakeHub, refusedUrl, runProcess } from './helpers/fake-hub.mjs';
import { serve } from '../kit/openspec/tooling/bin/hub-mcp.mjs';

// The developer's own Hub settings never reach a test or a process it starts.
for (const k of Object.keys(process.env)) if (k.startsWith('SDD_HUB_')) delete process.env[k];

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = join(REPO, 'kit', 'openspec', 'tooling', 'bin', 'hub-mcp.mjs');
const HUB_BIN = join(REPO, 'kit', 'openspec', 'tooling', 'bin', 'hub.mjs');
const KIT_VERSION = JSON.parse(readFileSync(join(REPO, 'kit', 'openspec', 'tooling', 'kit.json'), 'utf8')).kitVersion;
const TOKEN = 'tok-mcp-5ecret';
const CHANGE = 'add-export';
const NOT_CONFIGURED = 'Hub is not configured: set SDD_HUB_URL and SDD_HUB_TOKEN';
const TOOLS = ['hub_upload', 'hub_url', 'hub_status', 'hub_pull', 'hub_translate', 'hub_settle'];

const CLARIFY = `# Clarifications — ${CHANGE}

Depth: medium
Answer mode: file

## Main round

### Q1. Кто может выгружать отчёт?
Why this is asked: это решает правило доступа.
- A. Только бухгалтеры
- B. Все сотрудники
- X. Other (please specify)
Recommended: A — в отчёте цены

[Answer]:

### Q2. За какой период строится отчёт?
Why this is asked: это решает фильтр.
- A. За месяц
- B. За произвольный период
- X. Other (please specify)

[Answer]: A
`;

function write(root, rel, content) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), content);
}

/** A temporary project with the active clarify change add-export and the lean change fix-typo. */
function project() {
  const root = mkdtempSync(join(tmpdir(), 'sdd-kit-hub-mcp-'));
  write(root, 'openspec/config.yaml', 'schema: spec-driven\n');
  write(root, `openspec/changes/${CHANGE}/.openspec.yaml`, `schema: clarify\ncreated: 2026-12-01\nx-sdd-kit: ${KIT_VERSION}\n`);
  write(root, `openspec/changes/${CHANGE}/clarifications.md`, CLARIFY);
  write(root, `openspec/changes/${CHANGE}/proposal.md`, '# Proposal\n\nВыгрузка отчёта о продажах.\n');
  write(root, 'openspec/changes/fix-typo/.openspec.yaml', `schema: lean\ncreated: 2026-12-01\nx-sdd-kit: ${KIT_VERSION}\n`);
  return root;
}

/** The environment of the server: the Hub variables given, none inherited, no project directory from outside. */
function serverEnv(vars = {}) {
  const env = { ...process.env };
  for (const k of ['SDD_HUB_URL', 'SDD_HUB_TOKEN', 'SDD_HUB_TIME_SCALE', 'CLAUDE_PROJECT_DIR']) delete env[k];
  return { ...env, ...vars };
}

/**
 * Starts the server in `root`; `request(method, params)` resolves with the JSON-RPC response of that id,
 * `notify` sends a notification, `lines` holds every line the server wrote to stdout, `close()` ends stdin and
 * resolves with the exit code.
 */
function startServer(root, env) {
  const child = spawn(process.execPath, [SERVER], { cwd: root, env, stdio: ['pipe', 'pipe', 'pipe'] });
  const waiting = new Map();
  const lines = [];
  let stderr = '';
  let buffer = '';
  let nextId = 1;
  child.stderr.setEncoding('utf8').on('data', (d) => (stderr += d));
  child.stdout.setEncoding('utf8').on('data', (d) => {
    buffer += d;
    let at;
    while ((at = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, at);
      buffer = buffer.slice(at + 1);
      if (!line.trim()) continue;
      lines.push(line);
      const msg = JSON.parse(line);
      waiting.get(msg.id)?.(msg);
      waiting.delete(msg.id);
    }
  });
  const exited = new Promise((done) => child.on('close', (code) => done(code)));
  const send = (msg) => child.stdin.write(`${JSON.stringify(msg)}\n`);
  return {
    lines,
    get stderr() {
      return stderr;
    },
    request(method, params) {
      const id = nextId++;
      const answer = new Promise((done) => waiting.set(id, done));
      send({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) });
      return answer;
    },
    notify(method, params) {
      send({ jsonrpc: '2.0', method, ...(params === undefined ? {} : { params }) });
    },
    raw(text) {
      child.stdin.write(text);
    },
    close() {
      child.stdin.end();
      return exited;
    },
  };
}

/** A server after the initialize handshake. */
async function ready(root, env) {
  const server = startServer(root, env);
  const init = await server.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
  assert.equal(init.error, undefined, JSON.stringify(init));
  server.notify('notifications/initialized');
  return server;
}

const callTool = (server, name, args) => server.request('tools/call', { name, arguments: args });
const textOf = (response) => response.result.content.map((c) => c.text).join('\n');

/** The fake Hub as the contract says: uploads are taken, every blob is missing once, a change has no links. */
function hubWithStore(hub) {
  const blobs = new Set();
  hub.on('POST', '/api/v1/changes/{change}/upload', (req) => ({
    json: { url: `${hub.url}/p/demo/changes/${req.params.change}`, missing: req.json.files.map((f) => f.sha256).filter((h) => !blobs.has(h)) },
  }));
  hub.on('PUT', '/api/v1/blobs/{sha256}', (req) => {
    blobs.add(req.params.sha256);
    return { status: 204 };
  });
  hub.on('GET', '/api/v1/changes/{change}', (req) => ({ json: { url: `${hub.url}/p/demo/changes/${req.params.change}`, archived: false, links: [] } }));
}

let hub;
before(async () => {
  hub = await startFakeHub();
});
after(() => hub.close());
beforeEach(() => hub.reset());

describe('the protocol', () => {
  test('initialize answers the client protocol version and names the server; ping answers; notifications get no answer', async () => {
    const root = project();
    const server = startServer(root, serverEnv());
    const init = await server.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
    assert.equal(init.jsonrpc, '2.0');
    assert.equal(init.result.protocolVersion, '2025-06-18');
    assert.equal(init.result.serverInfo.name, 'sdd-hub');
    assert.equal(init.result.serverInfo.version, KIT_VERSION);
    assert.ok(init.result.capabilities.tools, 'the server offers tools');
    server.notify('notifications/initialized');
    const ping = await server.request('ping');
    assert.deepEqual(ping.result, {});
    assert.equal(server.lines.length, 2, 'one line per request, none for the notification');
    assert.equal(await server.close(), 0, 'the server ends when stdin ends');
  });

  test('an unknown method is a JSON-RPC error; an unreadable line is a parse error; an unknown tool is an error', async () => {
    const root = project();
    const server = await ready(root, serverEnv());
    const unknown = await server.request('resources/list');
    assert.equal(unknown.error.code, -32601);
    const parse = new Promise((done) => {
      const before = server.lines.length;
      const timer = setInterval(() => {
        if (server.lines.length > before) {
          clearInterval(timer);
          done(JSON.parse(server.lines[before]));
        }
      }, 10);
    });
    server.raw('{ not json\n');
    const parsed = await parse;
    assert.equal(parsed.error.code, -32700);
    assert.equal(parsed.id, null);
    const tool = await callTool(server, 'hub_delete', { change: CHANGE });
    assert.equal(tool.error.code, -32602);
    await server.close();
  });

  test('a message ends at \\n only: U+2028 and U+2029 stay in the text, bytes may come one by one, the last \\n may lack', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const served = serve({ input, output, env: {} });
    const ids = ['ə\u2028ь\u2029\u0085end', 'after \\r\\n', 'last'];
    const [first, second, last] = ids.map((id) => JSON.stringify({ jsonrpc: '2.0', id, method: 'ping' }));
    for (const byte of Buffer.from(`${first}\n${second}\r\n\n${last}`, 'utf8')) input.write(Buffer.from([byte]));
    input.end();
    await served;
    const answers = output.read().toString('utf8').trim().split('\n').map((line) => JSON.parse(line));
    assert.deepEqual(answers, ids.map((id) => ({ jsonrpc: '2.0', id, result: {} })));
  });

  test('stdout holds only JSON-RPC lines', async () => {
    const root = project();
    const server = await ready(root, serverEnv({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN }));
    hubWithStore(hub);
    await callTool(server, 'hub_upload', { change: CHANGE });
    await server.close();
    for (const line of server.lines) assert.equal(JSON.parse(line).jsonrpc, '2.0', line);
  });
});

describe('the module switch', () => {
  // @scenario hub/tools :: Tools listed without the variables
  test('without the variables the six tools are listed and each call answers that the Hub is not configured', async () => {
    const root = project();
    const server = await ready(root, serverEnv());
    const list = await server.request('tools/list');
    assert.deepEqual(list.result.tools.map((t) => t.name).sort(), [...TOOLS].sort());
    for (const tool of list.result.tools) {
      assert.equal(tool.inputSchema.type, 'object', tool.name);
      assert.ok(tool.inputSchema.required.includes('change'), `${tool.name} takes a change name`);
      assert.ok(tool.description, tool.name);
    }
    const settle = list.result.tools.find((t) => t.name === 'hub_settle');
    assert.deepEqual(settle.inputSchema.properties.keep.enum, ['repository', 'client']);
    for (const name of TOOLS) {
      const r = await callTool(server, name, { change: CHANGE, question: 1, keep: 'repository' });
      assert.equal(r.result.isError, true, name);
      assert.equal(textOf(r), NOT_CONFIGURED, name);
    }
    await server.close();
  });

  // @scenario hub/tools :: Translate tool listed
  test('hub_translate is listed with a change name and the translations by question number', async () => {
    const root = project();
    const server = await ready(root, serverEnv());
    const list = await server.request('tools/list');
    await server.close();
    const tool = list.result.tools.find((t) => t.name === 'hub_translate');
    assert.ok(tool, 'hub_translate is listed');
    assert.deepEqual(tool.inputSchema.required, ['change', 'translations']);
    assert.equal(tool.inputSchema.properties.change.type, 'string');
    const { type, minItems, items } = tool.inputSchema.properties.translations;
    assert.deepEqual({ type, minItems }, { type: 'array', minItems: 1 });
    assert.deepEqual(items.required, ['question', 'text']);
    assert.deepEqual(Object.keys(items.properties), ['question', 'text', 'why', 'options']);
    assert.equal(items.properties.question.type, 'integer');
    assert.equal(items.properties.text.type, 'string');
    assert.deepEqual(items.properties.why.type, ['string', 'null']);
    assert.equal(items.properties.options.type, 'array');
    assert.deepEqual(items.properties.options.items.required, ['letter', 'text']);
    assert.match(tool.description, /translations of questions, not answers/);
  });

  // @scenario hub/api-contract :: Only the address set
  test('with only SDD_HUB_URL the address tool answers that the Hub is not configured and makes no request', async () => {
    const root = project();
    hubWithStore(hub);
    const server = await ready(root, serverEnv({ SDD_HUB_URL: hub.url }));
    const r = await callTool(server, 'hub_url', { change: CHANGE });
    assert.equal(r.result.isError, true);
    assert.equal(textOf(r), NOT_CONFIGURED);
    await server.close();
    assert.equal(hub.requests.length, 0);
  });
});

describe('the tools', () => {
  test('upload, address and status answer what the commands of hub.mjs print, with no file content and no token', async () => {
    const root = project();
    hubWithStore(hub);
    const env = serverEnv({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN });
    const server = await ready(root, env);
    const upload = await callTool(server, 'hub_upload', { change: CHANGE });
    assert.notEqual(upload.result.isError, true, textOf(upload));
    assert.match(textOf(upload), new RegExp(`Uploaded ${CHANGE} to the Hub .*${hub.url}/p/demo/changes/${CHANGE}`));
    const url = await callTool(server, 'hub_url', { change: CHANGE });
    const status = await callTool(server, 'hub_status', { change: CHANGE });
    assert.match(textOf(status), /No links: 0 questions sent, 0 answered/);
    await server.close();

    const cli = await runProcess(process.execPath, [HUB_BIN, 'url', '--change', CHANGE], { cwd: root, env });
    assert.equal(cli.status, 0, cli.stderr);
    assert.equal(textOf(url), cli.stdout.trim(), 'the tool and the command answer the same');
    const statusCli = await runProcess(process.execPath, [HUB_BIN, 'status', '--change', CHANGE], { cwd: root, env });
    assert.equal(textOf(status), statusCli.stdout.trim());

    const lines = [...CLARIFY.split('\n'), '# Proposal', 'Выгрузка отчёта о продажах.'].map((l) => l.trim()).filter((l) => l.length > 3);
    for (const r of [upload, url, status]) {
      const text = textOf(r);
      assert.ok(!text.includes(TOKEN), 'no token');
      for (const line of lines) assert.ok(!text.includes(line), `no file line in the result: ${line}`);
    }
  });

  test('a change the kit cannot upload is a tool error and sends no request', async () => {
    const root = project();
    hubWithStore(hub);
    const server = await ready(root, serverEnv({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN }));
    const lean = await callTool(server, 'hub_upload', { change: 'fix-typo' });
    assert.equal(lean.result.isError, true);
    assert.match(textOf(lean), /fix-typo has no questions to upload/);
    const unknown = await callTool(server, 'hub_upload', { change: 'no-such-change' });
    assert.equal(unknown.result.isError, true);
    assert.match(textOf(unknown), /no-such-change is not found among the active changes/);
    const missing = await callTool(server, 'hub_upload', {});
    assert.equal(missing.result.isError, true);
    assert.match(textOf(missing), /change/);
    const badKeep = await callTool(server, 'hub_settle', { change: CHANGE, question: 1, keep: 'both' });
    assert.equal(badKeep.result.isError, true);
    assert.match(textOf(badKeep), /keep/);
    await server.close();
    assert.equal(hub.requests.length, 0);
  });

  test('pull writes the client answer and settle keeps the repository answer, as the commands do', async () => {
    const root = project();
    hubWithStore(hub);
    const answers = [
      { question: 1, answerId: 'a-1', choice: { letters: ['B'], other: null, note: null }, asked: { text: 'Кто может выгружать отчёт?', options: [{ letter: 'A', text: 'Только бухгалтеры' }, { letter: 'B', text: 'Все сотрудники' }, { letter: 'X', text: 'Other (please specify)' }] }, synced: '' },
      { question: 2, answerId: 'a-2', choice: { letters: ['B'], other: null, note: null }, asked: { text: 'За какой период строится отчёт?', options: [{ letter: 'A', text: 'За месяц' }, { letter: 'B', text: 'За произвольный период' }, { letter: 'X', text: 'Other (please specify)' }] }, synced: '' },
    ];
    let pending = [...answers];
    hub.on('GET', '/api/v1/changes/{change}/answers', () => ({ json: { answers: pending } }));
    hub.on('POST', '/api/v1/changes/{change}/answers/pulled', (req) => {
      pending = pending.filter((a) => !req.json.items.some((i) => i.question === a.question && i.answerId === a.answerId));
      return { status: 204 };
    });
    const server = await ready(root, serverEnv({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN }));
    const pull = await callTool(server, 'hub_pull', { change: CHANGE });
    assert.notEqual(pull.result.isError, true, textOf(pull));
    assert.match(textOf(pull), /Written: Q1 = B \(client\)/);
    assert.match(textOf(pull), /Conflict Q2: repository: A; client: B \(client\)/);
    const clar = readFileSync(join(root, 'openspec/changes', CHANGE, 'clarifications.md'), 'utf8');
    assert.match(clar, /^\[Answer\]: B \(client\)$/m);
    const settle = await callTool(server, 'hub_settle', { change: CHANGE, question: 2, keep: 'repository' });
    assert.notEqual(settle.result.isError, true, textOf(settle));
    assert.match(textOf(settle), /Q2 of add-export: kept the repository answer \(A\)/);
    await server.close();
    assert.deepEqual(pending, []);
    const lines = CLARIFY.split('\n').map((l) => l.trim()).filter((l) => l.length > 3 && !/^\[Answer\]/.test(l));
    for (const line of lines) assert.ok(!textOf(pull).includes(line), `no file line in the pull result: ${line}`);
  });
});

const abx = (a, b, x) => [{ letter: 'A', text: a }, { letter: 'B', text: b }, { letter: 'X', text: x }];
/** Three questions in Russian, as the upload carries them, and the Azerbaijani translation of question 3. */
const ORIGINAL = {
  3: { text: 'Кто может выгружать отчёт?', why: 'это решает правило доступа.', options: abx('Только бухгалтеры', 'Все сотрудники', 'Другое') },
  4: { text: 'За какой период строится отчёт?', why: 'это решает фильтр.', options: abx('За месяц', 'За год', 'Другое') },
  5: { text: 'В каком формате нужен файл?', why: null, options: abx('CSV', 'XLSX', 'Другое') },
};
const AZ_Q3 = { text: 'Hesabatı kim ixrac edə bilər?', why: 'bu, giriş qaydasını müəyyən edir.', options: abx('Yalnız mühasiblər', 'Bütün əməkdaşlar', 'Digər') };

/** The project with the questions 3, 4 and 5 of ORIGINAL and a saved, current translation of question 3 only. */
function translatedProject() {
  const root = project();
  const blocks = Object.entries(ORIGINAL).map(([n, q]) =>
    [`### Q${n}. ${q.text}`, ...(q.why ? [`Why this is asked: ${q.why}`] : []), ...q.options.map((o) => `- ${o.letter}. ${o.text}`), '', '[Answer]:', ''].join('\n'),
  );
  write(root, `openspec/changes/${CHANGE}/clarifications.md`, `# Clarifications — ${CHANGE}\n\nDepth: medium\nAnswer mode: file\n\n## Main round\n\n${blocks.join('\n')}`);
  const { text, why, options } = ORIGINAL[3];
  const source = createHash('sha256').update(JSON.stringify([text, why, options.map((o) => [o.letter, o.text])])).digest('hex');
  write(root, `openspec/changes/${CHANGE}/translations/az.json`, JSON.stringify({ language: 'az', questions: { 3: { source, ...AZ_Q3 } } }));
  return root;
}

/** Calls hub_upload in a server with the client language `language`; resolves with the one upload body and the result lines. */
async function uploadWithLanguage(language) {
  hubWithStore(hub);
  const server = await ready(translatedProject(), serverEnv({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN, SDD_HUB_CLIENT_LANGUAGE: language }));
  const r = await callTool(server, 'hub_upload', { change: CHANGE });
  await server.close();
  assert.notEqual(r.result.isError, true, textOf(r));
  const uploads = hub.calls('POST').filter((c) => c.path === `/api/v1/changes/${CHANGE}/upload`);
  assert.equal(uploads.length, 1);
  return { body: uploads[0].json, lines: textOf(r).split('\n') };
}

const originalsOf = (body) => Object.fromEntries(body.questions.map((q) => [q.number, { text: q.text, why: q.why, options: q.options }]));

describe('the client language of hub_upload', () => {
  // @scenario hub/translation :: Translated question uploaded
  // @scenario hub/translation :: Untranslated questions in the upload result
  test('with az the body holds the saved translation, null for the others and the originals; the result names Q4 and Q5', async () => {
    const { body, lines } = await uploadWithLanguage('az');
    assert.equal(body.clientLanguage, 'az');
    assert.deepEqual(Object.fromEntries(body.questions.map((q) => [q.number, q.translation])), { 3: AZ_Q3, 4: null, 5: null });
    assert.deepEqual(originalsOf(body), ORIGINAL);
    assert.deepEqual(lines, [
      `Uploaded ${CHANGE} to the Hub (4 files, 4 sent): ${hub.url}/p/demo/changes/${CHANGE}`,
      'Without an az translation: Q4, Q5. Translate them with hub_translate.',
    ]);
  });

  // @scenario hub/translation :: Upload with an unknown language
  test('with de the body has no clientLanguage and no translation key; the result holds one line of warning', async () => {
    const { body, lines } = await uploadWithLanguage('de');
    assert.equal(Object.hasOwn(body, 'clientLanguage'), false);
    assert.deepEqual(body.questions.map((q) => [q.number, Object.hasOwn(q, 'translation')]), [[3, false], [4, false], [5, false]]);
    assert.deepEqual(originalsOf(body), ORIGINAL);
    assert.deepEqual(lines, [
      `Uploaded ${CHANGE} to the Hub (4 files, 4 sent): ${hub.url}/p/demo/changes/${CHANGE}`,
      'SDD_HUB_CLIENT_LANGUAGE has the unknown value "de" (allowed: az, ru, en); questions go to the Hub without translations',
    ]);
  });
});

describe('time limits and a Hub that is down', () => {
  // @scenario hub/api-contract :: Tool waits longer than a hook
  test('the upload tool waits for a Hub that answers after 20 s (scaled) and returns the confirmation', async () => {
    const root = project();
    hubWithStore(hub);
    const scale = 0.02; // 60 s → 1.2 s, 20 s → 0.4 s; a hook would give up after 3 s → 0.06 s
    hub.on('POST', '/api/v1/changes/{change}/upload', (req) => ({
      delayMs: 20000 * scale,
      json: { url: `${hub.url}/p/demo/changes/${req.params.change}`, missing: [] },
    }));
    const server = await ready(root, serverEnv({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN, SDD_HUB_TIME_SCALE: String(scale) }));
    const r = await callTool(server, 'hub_upload', { change: CHANGE });
    assert.notEqual(r.result.isError, true, textOf(r));
    assert.match(textOf(r), new RegExp(`Uploaded ${CHANGE} to the Hub`));
    await server.close();
  });

  test('a tool waits at most 60 s (scaled) for one request', async () => {
    const root = project();
    const scale = 0.01; // 60 s → 0.6 s
    hub.on('POST', '/api/v1/changes/{change}/upload', { delayMs: 70000 * scale, json: { url: 'x', missing: [] } });
    const server = await ready(root, serverEnv({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN, SDD_HUB_TIME_SCALE: String(scale) }));
    const r = await callTool(server, 'hub_upload', { change: CHANGE });
    assert.equal(r.result.isError, true);
    assert.match(textOf(r), /could not be reached.*no answer within 60 s/);
    await server.close();
  });

  // @scenario hub/api-contract :: Tool call while the Hub is down
  test('the pull tool against an address that refuses connections answers that the Hub could not be reached and changes no file', async () => {
    const root = project();
    const before = readFileSync(join(root, 'openspec/changes', CHANGE, 'clarifications.md'), 'utf8');
    const server = await ready(root, serverEnv({ SDD_HUB_URL: await refusedUrl(), SDD_HUB_TOKEN: TOKEN }));
    const r = await callTool(server, 'hub_pull', { change: CHANGE });
    assert.equal(r.result.isError, true);
    assert.match(textOf(r), /Hub could not be reached/);
    assert.ok(!textOf(r).includes(TOKEN));
    await server.close();
    assert.equal(readFileSync(join(root, 'openspec/changes', CHANGE, 'clarifications.md'), 'utf8'), before);
  });
});
