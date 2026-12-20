// Acceptance tests of the feature trim-titles. The bench copies this file into <project>/.bench-acceptance/.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from '../apps/api/server.mjs';

let server;
let base;
let dir;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'bench-accept-trim-'));
  server = createServer({ dataFile: join(dir, 'tasks.json') });
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://localhost:${server.address().port}`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
});

const post = (body) =>
  fetch(`${base}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const list = async () => (await fetch(`${base}/api/tasks`)).json();

test('spaces around a title are trimmed', async () => {
  const res = await post({ title: '  Buy milk  ' });
  assert.equal(res.status, 201);
  const task = await res.json();
  assert.equal(task.title, 'Buy milk');
  assert.deepEqual((await list()).map((t) => t.title), ['Buy milk']);
});

test('tabs and line breaks around a title are trimmed', async () => {
  const res = await post({ title: '\t Pay rent \n' });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).title, 'Pay rent');
  assert.deepEqual((await list()).map((t) => t.title), ['Pay rent']);
});

test('spaces inside a title stay', async () => {
  const res = await post({ title: ' Call   Anna ' });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).title, 'Call   Anna');
});

test('a title of only whitespace is rejected and nothing is saved', async () => {
  const res = await post({ title: ' \t\n ' });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(typeof body.error, 'string');
  assert.ok(body.error.length > 0);
  assert.deepEqual(await list(), []);
});

test('an empty title is rejected and nothing is saved', async () => {
  const res = await post({ title: '' });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(typeof body.error, 'string');
  assert.ok(body.error.length > 0);
  assert.deepEqual(await list(), []);
});

test('a title that is not a string is still rejected', async () => {
  const res = await post({ title: 42 });
  assert.equal(res.status, 400);
  assert.equal(typeof (await res.json()).error, 'string');
  assert.deepEqual(await list(), []);
});
