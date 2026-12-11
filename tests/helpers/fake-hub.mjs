// A fake Hub for the tests: a `node:http` server on a free port of 127.0.0.1 that records every request and answers
// what each test tells it to (docs/hub-api.md is the contract it stands in for). No test uses the network.
//
//   const hub = await startFakeHub();
//   hub.on('POST', '/api/v1/changes/{change}/upload', (req) => ({ json: { url: `${hub.url}/c/${req.params.change}`, missing: [] } }));
//   hub.on('GET', '/api/v1/answers/pending', { json: { changes: [] } });
//   ... run the kit with env SDD_HUB_URL=hub.url, SDD_HUB_TOKEN=... ...
//   hub.requests  -> [{ method, path, query, url, headers, body: Buffer, text, json, params }]
//   await hub.close();
//
// A route is a method and a path pattern (`{name}` matches one path segment, given decoded in `req.params`) or a
// RegExp (its groups in `req.params`); the query string is not part of the match. The latest matching route wins,
// so a test can override a route it set before. An answer (a value or a function of the request, sync or async):
//   { status = 200, json, body, headers, delayMs, destroy }
//   - `json` is sent as application/json; `body` (string or Buffer) as is; with neither the answer is empty.
//   - `delayMs` waits before answering (also `hub.delayMs` for every request).
//   - `destroy: true` closes the connection without an answer.
// A request without a route gets 404 `{ "error": "no route" }`.
//
// A process that talks to the fake Hub must run asynchronously (`runProcess` below, or `spawn`): `spawnSync` blocks
// the test's event loop, and with it the fake Hub. `refusedUrl()` gives an address that refuses connections.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';

export async function startFakeHub({ delayMs = 0 } = {}) {
  const routes = [];
  const requests = [];
  const timers = new Set();
  const server = createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      handle(req, res, Buffer.concat(chunks)).catch((err) => {
        if (!res.headersSent) {
          res.writeHead(500, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: String(err?.message ?? err) }));
        }
      });
    });
  });

  const hub = {
    url: '',
    port: 0,
    requests,
    delayMs,
    /** Sets the answer of a route; returns the hub, so calls chain. */
    on(method, pattern, answer) {
      routes.push({ method: method.toUpperCase(), match: matcher(pattern), answer });
      return hub;
    },
    /** Removes every route and recorded request. */
    reset() {
      routes.length = 0;
      requests.length = 0;
      hub.delayMs = 0;
      return hub;
    },
    /** The recorded requests of one method and path (query string ignored). */
    calls(method, path) {
      return requests.filter((r) => r.method === method.toUpperCase() && (path === undefined || r.path === path));
    },
    /** Stops the server and drops open connections; the address refuses connections afterwards. */
    close() {
      for (const t of timers) clearTimeout(t);
      timers.clear();
      server.closeAllConnections?.();
      return new Promise((done) => server.close(() => done()));
    },
  };

  async function handle(req, res, body) {
    const u = new URL(req.url, 'http://fake-hub');
    const record = {
      method: req.method,
      path: u.pathname,
      query: Object.fromEntries(u.searchParams),
      url: req.url,
      headers: req.headers,
      body,
      text: body.toString('utf8'),
      json: undefined,
      params: {},
    };
    if (/json/.test(req.headers['content-type'] ?? '')) {
      try {
        record.json = JSON.parse(record.text);
      } catch {
        record.json = undefined;
      }
    }
    requests.push(record);
    let found = null;
    for (let i = routes.length - 1; i >= 0 && !found; i--) {
      const r = routes[i];
      if (r.method !== req.method) continue;
      const params = r.match(u.pathname);
      if (params) found = { route: r, params };
    }
    let answer;
    if (!found) answer = { status: 404, json: { error: 'no route' } };
    else {
      record.params = found.params;
      answer = typeof found.route.answer === 'function' ? await found.route.answer(record) : found.route.answer;
      answer = answer ?? {};
    }
    const wait = answer.delayMs ?? hub.delayMs;
    if (wait > 0) await new Promise((done) => {
      const t = setTimeout(() => { timers.delete(t); done(); }, wait);
      timers.add(t);
    });
    if (res.destroyed || req.socket.destroyed) return;
    if (answer.destroy) {
      req.socket.destroy();
      return;
    }
    const headers = { ...(answer.headers ?? {}) };
    let out = '';
    if (answer.json !== undefined) {
      out = JSON.stringify(answer.json);
      headers['content-type'] ??= 'application/json';
    } else if (answer.body !== undefined) out = answer.body;
    res.writeHead(answer.status ?? (out === '' ? 204 : 200), headers);
    res.end(out);
  }

  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => done());
  });
  hub.port = server.address().port;
  hub.url = `http://127.0.0.1:${hub.port}`;
  return hub;
}

function matcher(pattern) {
  if (pattern instanceof RegExp) {
    return (path) => {
      const m = pattern.exec(path);
      return m ? { ...m.groups } : null;
    };
  }
  const names = [];
  const source = String(pattern)
    .split(/(\{[^}]+\})/)
    .map((part) => {
      const m = /^\{([^}]+)\}$/.exec(part);
      if (!m) return part.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
      names.push(m[1]);
      return '([^/]+)';
    })
    .join('');
  const re = new RegExp(`^${source}$`);
  return (path) => {
    const m = re.exec(path);
    if (!m) return null;
    return Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(m[i + 1])]));
  };
}

/** An address on 127.0.0.1 that refuses connections (a free port, closed again). */
export async function refusedUrl() {
  const server = createServer();
  await new Promise((done) => server.listen(0, '127.0.0.1', () => done()));
  const { port } = server.address();
  await new Promise((done) => server.close(() => done()));
  return `http://127.0.0.1:${port}`;
}

/**
 * Runs a process without blocking the event loop (so an in-process fake Hub keeps answering).
 * Resolves with { status, signal, stdout, stderr, ms }; `input` is written to stdin.
 */
export function runProcess(command, args, { input, env, cwd, timeoutMs = 60000 } = {}) {
  return new Promise((done, fail) => {
    const started = Date.now();
    const child = spawn(command, args, { env: env ?? process.env, cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (d) => (stdout += d));
    child.stderr.setEncoding('utf8').on('data', (d) => (stderr += d));
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.on('error', (err) => {
      clearTimeout(timer);
      fail(err);
    });
    child.on('close', (status, signal) => {
      clearTimeout(timer);
      done({ status, signal, stdout, stderr, ms: Date.now() - started });
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input ?? '');
  });
}
