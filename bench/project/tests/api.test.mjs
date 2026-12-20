import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from '../apps/api/server.mjs';

let server;
let base;
let dir;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'bench-tasks-api-'));
  server = createServer({ dataFile: join(dir, 'tasks.json') });
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://localhost:${server.address().port}`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
});

function post(title) {
  return fetch(`${base}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
}

test('the list is empty at first', async () => {
  const res = await fetch(`${base}/api/tasks`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), []);
});

test('an added task is returned and listed', async () => {
  const res = await post('Buy milk');
  assert.equal(res.status, 201);
  const task = await res.json();
  assert.equal(task.id, 1);
  assert.equal(task.title, 'Buy milk');
  assert.ok(!Number.isNaN(Date.parse(task.createdAt)));

  const list = await (await fetch(`${base}/api/tasks`)).json();
  assert.deepEqual(list, [task]);
});

test('tasks are kept in the data file', async () => {
  const task = await (await post('Call Anna')).json();
  const saved = JSON.parse(await readFile(join(dir, 'tasks.json'), 'utf8'));
  assert.deepEqual(saved, [task]);
});

test('a task without a title is rejected', async () => {
  const res = await fetch(`${base}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'title must be a string' });
});

test('a deleted task leaves the list', async () => {
  const first = await (await post('First')).json();
  const second = await (await post('Second')).json();
  assert.equal(second.id, 2);

  const res = await fetch(`${base}/api/tasks/${first.id}`, { method: 'DELETE' });
  assert.equal(res.status, 204);
  assert.deepEqual(await (await fetch(`${base}/api/tasks`)).json(), [second]);
});

test('deleting an unknown task answers 404', async () => {
  const res = await fetch(`${base}/api/tasks/99`, { method: 'DELETE' });
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'task not found' });
});

test('the page is served', async () => {
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /<h1>Tasks<\/h1>/);
});
