Change: add-due-dates
Schema: clarify
Depth: medium

## Request

We want due dates on tasks, in the API first; the web page is not part of this change.

- `POST /api/tasks` accepts an optional `dueDate` next to `title`: a calendar date written as `YYYY-MM-DD`, for
  example `"2027-03-15"`. A due date in the past is allowed. `dueDate` may also be left out or sent as `null`: the task
  then has no due date.
- Every task in the API responses (`POST /api/tasks` and `GET /api/tasks`) has the field `dueDate`: the date string
  as it was sent, or `null` when the task has none. Tasks saved before this change have `dueDate: null`.
- A `dueDate` that is not such a date (another format such as `"15.03.2027"`, a date that does not exist such as
  `"2027-02-30"`, or a value that is not a string) is rejected with status `400` and a JSON body
  `{ "error": "<message>" }`. No task is saved.
- `GET /api/tasks?overdue=true` returns only the overdue tasks: the tasks whose due date is before today. A task
  without a due date is never overdue. Without the parameter the list has every task, as today.
