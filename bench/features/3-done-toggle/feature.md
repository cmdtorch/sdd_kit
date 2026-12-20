Change: done-toggle
Schema: clarify
Depth: medium

## Request

People want to tick off what they have finished instead of deleting it.

On the page:

- Each task in the list gets a checkbox with the accessible name `Done <title>` (for a task "Buy milk":
  `Done Buy milk`), next to its `Delete` button. Checking it marks the task done; unchecking it marks it not done.
- The title of a done task is shown struck through.
- Above the list a counter shows `N of M done`, where `N` is the number of done tasks and `M` the number of all
  tasks, for example `1 of 3 done`; with no tasks it shows `0 of 0 done`. It updates right after a checkbox is clicked,
  a task is added or a task is deleted.
- The done state is kept on the server: after a reload the page shows the same checkboxes and the same counter.

In the API:

- Every task has the field `done`: `true` or `false`. A new task is not done; tasks saved before this change are not
  done.
- `PATCH /api/tasks/:id` with the JSON body `{ "done": true }` or `{ "done": false }` sets it and answers `200` with
  the whole updated task.
- An unknown id answers `404` and a `done` that is not `true` or `false` answers `400`, both with a JSON body
  `{ "error": "<message>" }`.
