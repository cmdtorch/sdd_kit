# Tasks app

A small task list: a Node API that keeps tasks in a JSON file, and a web page that the API serves. Plain Node ES
modules, no framework, no build step. The only dependency is `@playwright/test` for the E2E tests.

## Layout

- `apps/api/store.mjs`: the task store; tasks `{ id, title, createdAt }` in `data/tasks.json`.
- `apps/api/server.mjs`: `createServer({ dataFile })` with `GET /api/tasks`, `POST /api/tasks` (body `{ title }`),
  `DELETE /api/tasks/:id`, and the static files of `apps/web/`. Errors are JSON `{ error }`.
- `apps/api/main.mjs`: starts the server on `PORT` (default 4310) with the data file `DATA_FILE`
  (default `data/tasks.json`).
- `apps/web/index.html`, `apps/web/app.js`: the page: the list of tasks, an add form, a delete button per task.
- `tests/*.test.mjs`: unit and API tests (`node:test`); they start `createServer()` on a random port with a
  temporary data file.
- `e2e/*.spec.mjs`: E2E tests (Playwright, Chromium); `playwright.config.mjs` starts `apps/api/main.mjs` on port
  4310 with a temporary data file, or uses the application at `E2E_BASE_URL` when it is set.

## Commands

- Install: `npm install`
- Start: `npm start`, then open `http://localhost:4310`
- All unit and API tests: `npm test`
- One test file: `node --test tests/<name>.test.mjs`
- E2E tests: `npm run e2e` (one file: `npx playwright test e2e/<name>.spec.mjs`)
