// The Hub client (openspec/tooling/lib/hub-client.mjs) against the fake Hub of tests/helpers/fake-hub.mjs, and the
// contract docs/hub-api.md. No test uses the network.
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { request } from 'node:http';
import { startFakeHub, refusedUrl, runProcess } from './helpers/fake-hub.mjs';
import {
  hubConfig,
  CLIENT_LANGUAGES,
  readClientLanguage,
  clientLanguageWarning,
  NOT_CONFIGURED,
  HUB_API_VERSION,
  HUB_ENDPOINTS,
  HubError,
  hubRequest,
  uploadChange,
  putBlob,
  getChange,
  pendingAnswers,
  changeAnswers,
  markPulled,
  markArchived,
} from '../kit/openspec/tooling/lib/hub-client.mjs';

// The developer's own Hub settings never reach a test or a process it starts.
for (const k of Object.keys(process.env)) if (k.startsWith('SDD_HUB_')) delete process.env[k];

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const TOKEN = 'tok-5ecret-81f2';
const SHA = 'a'.repeat(64);
const UPLOAD = {
  branch: 'feature/export',
  schema: 'clarify',
  kitVersion: '0.10.0',
  files: [{ path: 'clarifications.md', sha256: SHA, size: 12 }],
  questions: [],
};

/** Sends one plain request to the fake Hub (to test the helper without the client). */
function send(url, { method = 'GET', path = '/', body } = {}) {
  return new Promise((done, fail) => {
    const req = request(`${url}${path}`, { method, headers: body ? { 'content-type': 'application/json' } : {} }, (res) => {
      let text = '';
      res.setEncoding('utf8').on('data', (d) => (text += d));
      res.on('end', () => done({ status: res.statusCode, headers: res.headers, text }));
    });
    req.on('error', fail);
    req.end(body ? JSON.stringify(body) : undefined);
  });
}

/** The error a promise rejects with (fails the test when it resolves). */
async function rejection(promise) {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  assert.fail('expected the call to fail');
}

describe('fake Hub helper', () => {
  test('starts on a free port, records requests, answers per route, and stops', async () => {
    const hub = await startFakeHub();
    assert.match(hub.url, /^http:\/\/127\.0\.0\.1:\d+$/);
    hub.on('POST', '/api/v1/changes/{change}/upload', (req) => ({ json: { got: req.params.change, branch: req.json.branch } }));
    const r = await send(hub.url, { method: 'POST', path: '/api/v1/changes/add%2Dexport/upload?x=1', body: { branch: 'main' } });
    assert.equal(r.status, 200);
    assert.deepEqual(JSON.parse(r.text), { got: 'add-export', branch: 'main' });
    assert.equal(hub.requests.length, 1);
    assert.equal(hub.requests[0].method, 'POST');
    assert.equal(hub.requests[0].path, '/api/v1/changes/add%2Dexport/upload');
    assert.deepEqual(hub.requests[0].query, { x: '1' });
    assert.deepEqual(hub.requests[0].json, { branch: 'main' });

    const none = await send(hub.url, { path: '/nowhere' });
    assert.equal(none.status, 404);
    assert.deepEqual(JSON.parse(none.text), { error: 'no route' });

    hub.on('GET', '/slow', { status: 204, delayMs: 150 });
    const t0 = Date.now();
    const slow = await send(hub.url, { path: '/slow' });
    assert.equal(slow.status, 204);
    assert.ok(Date.now() - t0 >= 140, 'the answer was not delayed');

    hub.on('GET', '/cut', { destroy: true });
    await assert.rejects(send(hub.url, { path: '/cut' }));

    const url = hub.url;
    await hub.close();
    await assert.rejects(send(url, { path: '/' }), /ECONNREFUSED/);
  });

  test('refusedUrl refuses connections; runProcess runs a process while the Hub answers', async () => {
    await assert.rejects(send(await refusedUrl(), { path: '/' }), /ECONNREFUSED/);
    const hub = await startFakeHub();
    hub.on('GET', '/ping', { json: { pong: true } });
    try {
      const script = `const r = await fetch(process.argv[1] + '/ping'); console.log(r.status, await r.text());`;
      const r = await runProcess(process.execPath, ['--input-type=module', '-e', script, hub.url]);
      assert.equal(r.status, 0, r.stderr);
      assert.equal(r.stdout.trim(), '200 {"pong":true}');
    } finally {
      await hub.close();
    }
  });
});

describe('Hub client', () => {
  let hub;
  let cfg;
  before(async () => {
    hub = await startFakeHub();
  });
  after(async () => {
    await hub.close();
  });
  beforeEach(() => {
    hub.reset();
    cfg = hubConfig({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN });
  });

  // @scenario hub/api-contract :: Request headers
  test('an upload carries the bearer token and the API version', async () => {
    hub.on('POST', '/api/v1/changes/{change}/upload', { json: { url: 'https://hub.example.com/c/add-export', missing: [SHA] } });
    const result = await uploadChange(cfg, 'add-export', UPLOAD);
    assert.deepEqual(result, { url: 'https://hub.example.com/c/add-export', missing: [SHA] });
    assert.equal(hub.requests.length, 1);
    const req = hub.requests[0];
    assert.equal(req.method, 'POST');
    assert.equal(req.path, '/api/v1/changes/add-export/upload');
    assert.equal(req.headers.authorization, `Bearer ${TOKEN}`);
    assert.equal(req.headers['x-sdd-hub-api'], '1');
    assert.equal(HUB_API_VERSION, 1);
    assert.match(req.headers['content-type'], /^application\/json/);
    assert.deepEqual(req.json, UPLOAD);
  });

  // @scenario hub/api-contract :: Request headers
  test('every request carries the headers, a blob too', async () => {
    hub.on('PUT', '/api/v1/blobs/{sha}', { status: 204 });
    hub.on('GET', '/api/v1/answers/pending', { json: { changes: [] } });
    assert.equal(await putBlob(cfg, SHA, Buffer.from('hello world\n')), null);
    assert.deepEqual(await pendingAnswers(cfg), { changes: [] });
    for (const req of hub.requests) {
      assert.equal(req.headers.authorization, `Bearer ${TOKEN}`, `${req.method} ${req.path}`);
      assert.equal(req.headers['x-sdd-hub-api'], '1', `${req.method} ${req.path}`);
    }
    assert.equal(hub.requests[0].headers['content-type'], 'application/octet-stream');
    assert.equal(hub.requests[0].text, 'hello world\n');
  });

  // @scenario hub/api-contract :: Token kept out of messages
  test('a rejected token is reported without the token', async () => {
    hub.on('POST', '/api/v1/changes/{change}/upload', (req) => ({ status: 401, json: { error: `unknown token ${req.headers.authorization}` } }));
    const err = await rejection(uploadChange(cfg, 'add-export', UPLOAD));
    assert.ok(err instanceof HubError);
    assert.equal(err.kind, 'token');
    assert.equal(err.status, 401);
    assert.equal(err.message, 'Hub rejected the token (SDD_HUB_TOKEN)');
    assert.ok(!JSON.stringify({ ...err, message: err.message, stack: err.stack }).includes(TOKEN), 'the error holds the token');
  });

  // @scenario hub/api-contract :: Token kept out of messages
  test('no error kind puts the token into its message', async () => {
    const echo = (status) => (req) => ({ status, json: { error: `token ${req.headers.authorization}` } });
    const cases = [
      [500, 'other'],
      [404, 'not-found'],
      [413, 'too-large'],
      [426, 'too-old'],
    ];
    for (const [status, kind] of cases) {
      hub.reset();
      hub.on('GET', '/api/v1/changes/{change}', echo(status));
      const err = await rejection(getChange(cfg, 'add-export'));
      assert.equal(err.kind, kind, `status ${status}`);
      assert.ok(!err.message.includes(TOKEN), `status ${status}: ${err.message}`);
      assert.ok(!String(err.stack).includes(TOKEN), `status ${status}: stack`);
    }
    const tokenUrl = hubConfig({ SDD_HUB_URL: await refusedUrl(), SDD_HUB_TOKEN: TOKEN });
    const down = await rejection(getChange(tokenUrl, 'add-export'));
    assert.equal(down.kind, 'unreachable');
    assert.ok(!down.message.includes(TOKEN));
  });

  // @scenario hub/api-contract :: Hub requires a newer API
  test('a 426 answer reports the API version the Hub needs, without a retry', async () => {
    hub.on('POST', '/api/v1/changes/{change}/upload', { status: 426, json: { minApiVersion: 2 } });
    const err = await rejection(uploadChange(cfg, 'add-export', UPLOAD));
    assert.equal(err.kind, 'too-old');
    assert.equal(err.minApiVersion, 2);
    assert.equal(err.message, 'Hub needs a newer sdd-kit (API 2 or later); update the kit');
    assert.equal(hub.requests.length, 1);
    assert.equal(hub.requests[0].headers['x-sdd-hub-api'], '1');
  });

  test('a 426 answer without the lowest version still asks for an update', async () => {
    hub.on('POST', '/api/v1/changes/{change}/upload', { status: 426, body: 'upgrade' });
    const err = await rejection(uploadChange(cfg, 'add-export', UPLOAD));
    assert.equal(err.kind, 'too-old');
    assert.equal(err.minApiVersion, null);
    assert.equal(err.message, 'Hub needs a newer sdd-kit; update the kit');
    assert.equal(hub.requests.length, 1);
  });

  // @scenario hub/api-contract :: Contract names every call the kit makes
  test('docs/hub-api.md names every endpoint the client calls, with its method', async () => {
    const doc = readFileSync(join(REPO, 'docs/hub-api.md'), 'utf8');
    hub.on('POST', '/api/v1/changes/{change}/upload', { json: { url: 'u', missing: [] } });
    hub.on('PUT', '/api/v1/blobs/{sha}', { status: 204 });
    hub.on('GET', '/api/v1/changes/{change}', { json: { url: 'u', archived: false, links: [] } });
    hub.on('GET', '/api/v1/answers/pending', { json: { changes: [] } });
    hub.on('GET', '/api/v1/changes/{change}/answers', { json: { answers: [] } });
    hub.on('POST', '/api/v1/changes/{change}/answers/pulled', { status: 204 });
    hub.on('POST', '/api/v1/changes/{change}/archive', { status: 204 });
    await uploadChange(cfg, 'add-export', UPLOAD);
    await putBlob(cfg, SHA, Buffer.from('x'));
    await getChange(cfg, 'add-export');
    await pendingAnswers(cfg);
    await changeAnswers(cfg, 'add-export');
    await markPulled(cfg, 'add-export', [{ question: 3, answerId: 'a-1', synced: 'A (client)' }]);
    await markArchived(cfg, 'add-export');

    const called = hub.requests.map((r) => `${r.method} ${r.url.replace('/add-export', '/{change}').replace(SHA, '{sha256}')}`);
    assert.equal(new Set(called).size, 7, called.join('\n'));
    for (const call of called) assert.ok(doc.includes(`\`${call}\``), `docs/hub-api.md does not name ${call}`);

    const listed = HUB_ENDPOINTS.map((e) => `${e.method} ${e.path}`);
    assert.deepEqual([...listed].sort(), [...called].sort(), 'HUB_ENDPOINTS differs from the calls the client makes');
  });
});

describe('the client language', () => {
  // @scenario hub/translation :: Contract describes the translation fields
  test('docs/hub-api.md describes clientLanguage and translation as optional, asked as the original, API version 1', () => {
    const doc = readFileSync(join(REPO, 'docs/hub-api.md'), 'utf8');
    const flat = doc.replace(/\s+/g, ' ');
    assert.match(doc, /^API version: \*\*1\*\*\.$/m);
    assert.match(flat, /The fields are only added, so the API version stays 1\./);
    assert.match(flat, /`SDD_HUB_CLIENT_LANGUAGE` is optional .*? It does not switch the module on or off\./);

    const start = doc.indexOf('### `POST /api/v1/changes/{change}/upload`');
    const upload = doc.slice(start, doc.indexOf('### `PUT /api/v1/blobs/{sha256}`', start));
    const uploadFlat = upload.replace(/\s+/g, ' ');
    assert.match(uploadFlat, /Both fields are optional: - `clientLanguage` .*? - `translation` /);
    assert.match(uploadFlat, /The question's own `text`, `why` and `options` always stay the original/);
    assert.match(uploadFlat, /The Hub shows the client the `translation` of a question when the latest upload holds one, else the original\. A question may be put on a link in both cases\./);
    assert.match(uploadFlat, /Each upload replaces the client language and the translations of the previous one\./);

    const examples = [...upload.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));
    const example = examples.find((e) => 'clientLanguage' in e);
    assert.ok(example, 'no example with clientLanguage');
    assert.equal(example.clientLanguage, 'az');
    const [translated, untranslated] = example.questions;
    assert.deepEqual(Object.keys(translated.translation), ['text', 'why', 'options']);
    assert.deepEqual(translated.translation.options.map((o) => o.letter), translated.options.map((o) => o.letter));
    assert.notEqual(translated.translation.text, translated.text);
    assert.match(translated.text, /\(select all that apply\)/);
    assert.doesNotMatch(translated.translation.text, /select all that apply/);
    assert.equal(untranslated.translation, null);
    const plain = examples.find((e) => !('clientLanguage' in e));
    assert.ok(plain.questions.every((q) => !('translation' in q)), 'an upload without a language shows a translation');

    assert.match(flat, /`asked` always holds the original, even when the client saw the translation/);
    assert.doesNotMatch(flat, /as the client saw them/);
  });

  test('readClientLanguage tells not set, known (lower case) and unknown (the trimmed value) apart', () => {
    const read = (value) => readClientLanguage({ SDD_HUB_CLIENT_LANGUAGE: value });
    const notSet = { clientLanguage: null, unknownLanguage: null };
    assert.deepEqual(CLIENT_LANGUAGES, ['az', 'ru', 'en']);
    assert.deepEqual(readClientLanguage({}), notSet);
    for (const value of ['', '  ', '${SDD_HUB_CLIENT_LANGUAGE:-}', '${SDD_HUB_CLIENT_LANGUAGE}']) assert.deepEqual(read(value), notSet, JSON.stringify(value));
    for (const [value, language] of [['az', 'az'], ['AZ', 'az'], [' ru ', 'ru'], ['En', 'en']]) {
      assert.deepEqual(read(value), { clientLanguage: language, unknownLanguage: null }, JSON.stringify(value));
    }
    assert.deepEqual(read('de'), { clientLanguage: null, unknownLanguage: 'de' });
    assert.deepEqual(read(' De-AT '), { clientLanguage: null, unknownLanguage: 'De-AT' });
    assert.deepEqual(read('constructor'), { clientLanguage: null, unknownLanguage: 'constructor' });
  });

  test('hubConfig carries the language, which never switches the module', () => {
    const env = { SDD_HUB_URL: 'http://h', SDD_HUB_TOKEN: TOKEN };
    const base = { url: 'http://h', token: TOKEN, timeScale: 1 };
    assert.deepEqual(hubConfig(env), { ...base, clientLanguage: null, unknownLanguage: null });
    assert.deepEqual(hubConfig({ ...env, SDD_HUB_CLIENT_LANGUAGE: 'AZ' }), { ...base, clientLanguage: 'az', unknownLanguage: null });
    assert.deepEqual(hubConfig({ ...env, SDD_HUB_CLIENT_LANGUAGE: 'de' }), { ...base, clientLanguage: null, unknownLanguage: 'de' });
    assert.equal(hubConfig({ SDD_HUB_CLIENT_LANGUAGE: 'az' }), null);
    assert.equal(hubConfig({ SDD_HUB_URL: 'http://h', SDD_HUB_CLIENT_LANGUAGE: 'az' }), null);
  });

  test('the warning is one short line that names the variable, the value and the allowed values, never the token', () => {
    assert.equal(
      clientLanguageWarning('de', TOKEN),
      'SDD_HUB_CLIENT_LANGUAGE has the unknown value "de" (allowed: az, ru, en); questions go to the Hub without translations',
    );
    const oneLine = (text) => assert.doesNotMatch(text, /[\p{Cc}\p{Zl}\p{Zp}]/u);
    const broken = clientLanguageWarning('d\r\ne\u2028f\u001b[31mg\th', TOKEN);
    oneLine(broken);
    assert.ok(broken.includes('"d e f [31mg h"'), broken);
    const long = clientLanguageWarning('x'.repeat(5000), TOKEN);
    assert.ok(long.includes(`"${'x'.repeat(40)}…"`), long);
    assert.ok(long.length < 200, `${long.length} characters`);
    // the token is replaced before the value is cut, so no part of it is left at the cut
    for (const value of [TOKEN, `a ${TOKEN} b ${TOKEN}`, `${'x'.repeat(35)}${TOKEN}`]) {
      const text = clientLanguageWarning(value, TOKEN);
      oneLine(text);
      assert.ok(!text.includes(TOKEN.slice(0, 5)), text);
      assert.ok(text.includes('***'), text);
    }
  });
});

describe('Hub client configuration and errors', () => {
  test('hubConfig is null unless both variables are set', () => {
    assert.equal(hubConfig({}), null);
    assert.equal(hubConfig({ SDD_HUB_URL: 'https://hub.example.com' }), null);
    assert.equal(hubConfig({ SDD_HUB_TOKEN: TOKEN }), null);
    assert.equal(hubConfig({ SDD_HUB_URL: '  ', SDD_HUB_TOKEN: TOKEN }), null);
    assert.equal(hubConfig({ SDD_HUB_URL: 'https://hub.example.com', SDD_HUB_TOKEN: '${SDD_HUB_TOKEN}' }), null);
    assert.equal(hubConfig({ SDD_HUB_URL: '${SDD_HUB_URL:-}', SDD_HUB_TOKEN: TOKEN }), null);
    const cfg = hubConfig({ SDD_HUB_URL: ' https://hub.example.com/ ', SDD_HUB_TOKEN: ` ${TOKEN} ` });
    assert.equal(cfg.url, 'https://hub.example.com');
    assert.equal(cfg.token, TOKEN);
    assert.equal(cfg.timeScale, 1);
    assert.equal(NOT_CONFIGURED, 'Hub is not configured: set SDD_HUB_URL and SDD_HUB_TOKEN');
  });

  test('SDD_HUB_TIME_SCALE scales timeouts; an invalid value counts as 1', () => {
    const env = { SDD_HUB_URL: 'http://h', SDD_HUB_TOKEN: TOKEN };
    assert.equal(hubConfig({ ...env, SDD_HUB_TIME_SCALE: '0.01' }).timeScale, 0.01);
    assert.equal(hubConfig({ ...env, SDD_HUB_TIME_SCALE: 'fast' }).timeScale, 1);
    assert.equal(hubConfig({ ...env, SDD_HUB_TIME_SCALE: '-2' }).timeScale, 1);
  });

  test('the Hub base path is kept and change names are encoded', async () => {
    const hub = await startFakeHub();
    try {
      hub.on('GET', '/hub/api/v1/changes/{change}', (req) => ({ json: { name: req.params.change } }));
      const cfg = hubConfig({ SDD_HUB_URL: `${hub.url}/hub/`, SDD_HUB_TOKEN: TOKEN });
      assert.deepEqual(await getChange(cfg, 'a b/c'), { name: 'a b/c' });
      assert.equal(hub.requests[0].path, '/hub/api/v1/changes/a%20b%2Fc');
    } finally {
      await hub.close();
    }
  });

  test('error kinds: not found, too large, other, unreadable answer, refused, timeout', async () => {
    const hub = await startFakeHub();
    try {
      const cfg = hubConfig({ SDD_HUB_URL: hub.url, SDD_HUB_TOKEN: TOKEN, SDD_HUB_TIME_SCALE: '0.01' });
      hub.on('GET', '/api/v1/changes/{change}', { status: 404, json: { error: 'unknown change' } });
      let err = await rejection(getChange(cfg, 'add-export'));
      assert.deepEqual([err.kind, err.status], ['not-found', 404]);
      assert.equal(err.message, 'Hub does not know GET /api/v1/changes/add-export (404)');

      hub.on('PUT', '/api/v1/blobs/{sha}', { status: 413 });
      err = await rejection(putBlob(cfg, SHA, Buffer.from('x')));
      assert.deepEqual([err.kind, err.status], ['too-large', 413]);
      assert.equal(err.message, 'Hub refused the file as too large (413)');

      hub.on('GET', '/api/v1/answers/pending', { status: 503, body: 'down for maintenance' });
      err = await rejection(pendingAnswers(cfg));
      assert.deepEqual([err.kind, err.status], ['other', 503]);
      assert.equal(err.message, 'Hub error: status 503 on GET /api/v1/answers/pending');

      hub.on('GET', '/api/v1/answers/pending', { status: 200, body: '<html>', headers: { 'content-type': 'text/html' } });
      err = await rejection(pendingAnswers(cfg));
      assert.equal(err.kind, 'other');
      assert.equal(err.message, 'Hub error: unreadable answer to GET /api/v1/answers/pending');

      hub.on('GET', '/api/v1/answers/pending', { destroy: true });
      err = await rejection(pendingAnswers(cfg));
      assert.equal(err.kind, 'unreachable');
      assert.match(err.message, /^Hub could not be reached at http:\/\/127\.0\.0\.1:\d+/);

      // 3 s scaled by 0.01 = 30 ms; the Hub answers after 2 s
      hub.on('GET', '/api/v1/answers/pending', { json: { changes: [] }, delayMs: 2000 });
      const t0 = Date.now();
      err = await rejection(pendingAnswers(cfg, { timeoutMs: 3000 }));
      assert.ok(Date.now() - t0 < 1000, `waited ${Date.now() - t0} ms`);
      assert.equal(err.kind, 'unreachable');
      assert.match(err.message, /no answer within 3 s/);
      assert.equal(hub.calls('GET', '/api/v1/answers/pending').length, 4, 'a request was retried');
    } finally {
      await hub.close();
    }
  });

  test('a refused connection is unreachable, sent once', async () => {
    const url = await refusedUrl();
    const err = await rejection(hubRequest(hubConfig({ SDD_HUB_URL: url, SDD_HUB_TOKEN: TOKEN }), { method: 'GET', path: '/api/v1/answers/pending' }));
    assert.equal(err.kind, 'unreachable');
    assert.equal(err.message, `Hub could not be reached at ${url}: connection refused`);
  });
});
