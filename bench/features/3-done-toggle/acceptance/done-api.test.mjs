// Acceptance tests of the API part of the feature done-toggle. The bench copies this file into
// <project>/.bench-acceptance/.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from '../apps/api/server.mjs';

let server;
let base;
let dir;
let dataFile;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'bench-accept-done-'));
  dataFile = join(dir, 'tasks.json');
});

afterEach(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  server = undefined;
  await rm(dir, { recursive: true, force: true });
});

async function start() {
  server = createServer({ dataFile });
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://localhost:${server.address().port}`;
}

const post = async (title) => {
  const res = await fetch(`${base}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
  assert.equal(res.status, 201);
  return res.json();
};

const patch = (id, body) =>
  fetch(`${base}/api/tasks/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const list = async () => (await fetch(`${base}/api/tasks`)).json();

// The fields the request names; a task may hold more fields.
const named = ({ id, title, createdAt, done }) => ({ id, title, createdAt, done });

test('a new task is not done', async () => {
  await start();
  const task = await post('Buy milk');
  assert.equal(task.done, false);
  assert.deepEqual((await list()).map((t) => t.done), [false]);
});

test('tasks saved before the change are not done', async () => {
  await writeFile(dataFile, JSON.stringify([{ id: 1, title: 'Old task', createdAt: '2026-01-01T10:00:00.000Z' }]));
  await start();
  const tasks = await list();
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].title, 'Old task');
  assert.equal(tasks[0].done, false);
});

test('PATCH marks a task done and answers the whole task', async () => {
  await start();
  const task = await post('Buy milk');
  const other = await post('Call Anna');
  const res = await patch(task.id, { done: true });
  assert.equal(res.status, 200);
  const updated = await res.json();
  assert.deepEqual(named(updated), { ...named(task), done: true });
  assert.deepEqual((await list()).map(named), [{ ...named(task), done: true }, named(other)]);
});

test('PATCH marks a done task not done again', async () => {
  await start();
  const task = await post('Buy milk');
  assert.equal((await patch(task.id, { done: true })).status, 200);
  const res = await patch(task.id, { done: false });
  assert.equal(res.status, 200);
  assert.deepEqual(named(await res.json()), { ...named(task), done: false });
  assert.deepEqual((await list()).map(named), [{ ...named(task), done: false }]);
});

test('the done state is kept in the data file', async () => {
  await start();
  const task = await post('Buy milk');
  await patch(task.id, { done: true });
  await new Promise((resolve) => server.close(resolve));
  await start();
  assert.deepEqual((await list()).map(named), [{ ...named(task), done: true }]);
});

test('PATCH on an unknown task answers 404', async () => {
  await start();
  const res = await patch(99, { done: true });
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(typeof body.error, 'string');
  assert.ok(body.error.length > 0);
});

for (const body of [{ done: 'yes' }, { done: 1 }, { done: null }, {}]) {
  test(`PATCH with ${JSON.stringify(body)} answers 400 and changes nothing`, async () => {
    await start();
    const task = await post('Buy milk');
    const res = await patch(task.id, body);
    assert.equal(res.status, 400);
    const answer = await res.json();
    assert.equal(typeof answer.error, 'string');
    assert.ok(answer.error.length > 0);
    assert.deepEqual((await list()).map(named), [{ ...named(task), done: false }]);
  });
}
