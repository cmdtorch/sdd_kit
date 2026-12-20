// Acceptance tests of the feature add-due-dates. The bench copies this file into <project>/.bench-acceptance/.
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
  dir = await mkdtemp(join(tmpdir(), 'bench-accept-due-'));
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

const post = (body) =>
  fetch(`${base}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const get = async (query = '') => {
  const res = await fetch(`${base}/api/tasks${query}`);
  assert.equal(res.status, 200);
  return res.json();
};

test('a task added with a due date keeps it', async () => {
  await start();
  const res = await post({ title: 'File taxes', dueDate: '2027-03-15' });
  assert.equal(res.status, 201);
  const task = await res.json();
  assert.equal(task.title, 'File taxes');
  assert.equal(task.dueDate, '2027-03-15');
  const list = await get();
  assert.equal(list.length, 1);
  assert.equal(list[0].dueDate, '2027-03-15');
});

test('a task without a due date has dueDate null', async () => {
  await start();
  const left = await post({ title: 'No date' });
  assert.equal(left.status, 201);
  assert.equal((await left.json()).dueDate, null);
  const sent = await post({ title: 'Null date', dueDate: null });
  assert.equal(sent.status, 201);
  assert.equal((await sent.json()).dueDate, null);
  assert.deepEqual((await get()).map((t) => t.dueDate), [null, null]);
});

test('tasks saved before the change have dueDate null', async () => {
  await writeFile(dataFile, JSON.stringify([{ id: 1, title: 'Old task', createdAt: '2026-01-01T10:00:00.000Z' }]));
  await start();
  const list = await get();
  assert.equal(list.length, 1);
  assert.equal(list[0].title, 'Old task');
  assert.equal(list[0].dueDate, null);
});

for (const dueDate of ['15.03.2027', '2027-02-30', '2027-13-01', 'tomorrow', 20270315]) {
  test(`the due date ${JSON.stringify(dueDate)} is rejected and nothing is saved`, async () => {
    await start();
    const res = await post({ title: 'Bad date', dueDate });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(typeof body.error, 'string');
    assert.ok(body.error.length > 0);
    assert.deepEqual(await get(), []);
  });
}

test('overdue=true lists only the tasks due before today', async () => {
  await start();
  const past = await (await post({ title: 'Past', dueDate: '2000-01-01' })).json();
  await post({ title: 'Future', dueDate: '2999-12-31' });
  await post({ title: 'No date' });
  const lastYear = await (await post({ title: 'Last year', dueDate: '2001-06-30' })).json();
  assert.equal(past.dueDate, '2000-01-01');

  const overdue = await get('?overdue=true');
  assert.deepEqual(overdue.map((t) => t.title).sort(), ['Last year', 'Past']);
  assert.deepEqual(overdue.map((t) => t.id).sort(), [past.id, lastYear.id].sort());
});

test('without the parameter every task is listed', async () => {
  await start();
  await post({ title: 'Past', dueDate: '2000-01-01' });
  await post({ title: 'Future', dueDate: '2999-12-31' });
  await post({ title: 'No date' });
  assert.deepEqual((await get()).map((t) => t.title), ['Past', 'Future', 'No date']);
});
