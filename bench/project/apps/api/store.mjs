// The task store: an array of tasks kept in one JSON file.
// A task is { id, title, createdAt }.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

export function createStore(dataFile) {
  async function load() {
    try {
      return JSON.parse(await readFile(dataFile, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  async function save(tasks) {
    await mkdir(dirname(dataFile), { recursive: true });
    await writeFile(dataFile, JSON.stringify(tasks, null, 2) + '\n');
  }

  return {
    async list() {
      return load();
    },

    async add({ title }) {
      const tasks = await load();
      const id = tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1;
      const task = { id, title, createdAt: new Date().toISOString() };
      tasks.push(task);
      await save(tasks);
      return task;
    },

    // Returns true when a task was removed, false when there was no task with that id.
    async remove(id) {
      const tasks = await load();
      const rest = tasks.filter((task) => task.id !== id);
      if (rest.length === tasks.length) return false;
      await save(rest);
      return true;
    },
  };
}
