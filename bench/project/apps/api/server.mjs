// The HTTP server: the JSON API under /api and the static files of apps/web/.
//   GET    /api/tasks       -> 200, the list of tasks
//   POST   /api/tasks       -> 201, the new task; body { title }
//   DELETE /api/tasks/:id   -> 204; 404 when there is no such task
// Errors are JSON: { error: "<message>" }.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from './store.mjs';

const WEB_DIR = fileURLToPath(new URL('../web/', import.meta.url));
const DEFAULT_DATA_FILE = fileURLToPath(new URL('../../data/tasks.json', import.meta.url));
const CONTENT_TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let text = '';
  for await (const chunk of req) text += chunk;
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function serveStatic(res, pathname) {
  const name = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (!CONTENT_TYPES[extname(name)] || name.includes('..') || name.includes('/')) {
    return sendJson(res, 404, { error: 'not found' });
  }
  try {
    const body = await readFile(join(WEB_DIR, name));
    res.writeHead(200, { 'Content-Type': CONTENT_TYPES[extname(name)] });
    res.end(body);
  } catch {
    sendJson(res, 404, { error: 'not found' });
  }
}

export function createServer({ dataFile = DEFAULT_DATA_FILE } = {}) {
  const store = createStore(dataFile);

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const { pathname } = url;

      if (pathname === '/api/tasks' && req.method === 'GET') {
        return sendJson(res, 200, await store.list());
      }

      if (pathname === '/api/tasks' && req.method === 'POST') {
        const body = await readJson(req);
        if (!body || typeof body.title !== 'string') {
          return sendJson(res, 400, { error: 'title must be a string' });
        }
        return sendJson(res, 201, await store.add({ title: body.title }));
      }

      const match = pathname.match(/^\/api\/tasks\/(\d+)$/);
      if (match && req.method === 'DELETE') {
        const removed = await store.remove(Number(match[1]));
        if (!removed) return sendJson(res, 404, { error: 'task not found' });
        res.writeHead(204);
        return res.end();
      }

      if (pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'not found' });
      if (req.method === 'GET') return serveStatic(res, pathname);
      sendJson(res, 404, { error: 'not found' });
    } catch (error) {
      sendJson(res, 500, { error: error.message });
    }
  });
}
