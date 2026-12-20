Change: trim-titles
Schema: lean

## Request

Task titles keep the spaces people type around them by accident: adding "  Buy milk  " stores and shows
"  Buy milk  ", and a title of only spaces creates a task that looks empty.

Please fix this in the API, `POST /api/tasks`:

- Trim the title before the task is saved: spaces, tabs and line breaks at the start and at the end go away. Spaces
  inside the title stay as they are. The task in the `201` response and in `GET /api/tasks` has the trimmed title.
- A title that is empty after trimming (`""` or only whitespace) is rejected with status `400` and a JSON body
  `{ "error": "<message>" }` that says the title is empty. No task is saved.
- Everything else stays as it is: a title that is not a string is still rejected with `400`.
