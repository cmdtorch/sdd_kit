// E2E tests in e2e/. The web server runs apps/api/main.mjs on port 4310 with a fresh data file,
// unless E2E_BASE_URL names an application that is already running.
import { defineConfig, devices } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.env.E2E_BASE_URL;
// Created once: the config is loaded again in each worker, which inherits the variable.
process.env.BENCH_E2E_DATA_FILE ||= join(mkdtempSync(join(tmpdir(), 'bench-tasks-e2e-')), 'tasks.json');
const dataFile = process.env.BENCH_E2E_DATA_FILE;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.mjs',
  retries: 0,
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  use: { baseURL: url || 'http://localhost:4310' },
  webServer: url
    ? undefined
    : {
        command: 'node apps/api/main.mjs',
        url: 'http://localhost:4310/api/tasks',
        env: { PORT: '4310', DATA_FILE: dataFile },
        reuseExistingServer: true,
      },
});
