# Answers — add-due-dates

## Questions

### UI mockups
Answer: no, mockups

### mockups
Answer: no, mockups

### browser
Answer: not needed

### E2E
Answer: not needed

### end-to-end
Answer: not needed

### left out
Answer text: Editing or removing a due date, showing due dates on the page, reminders, and sorting or filtering by anything but overdue.

### out of scope
Answer text: Editing or removing a due date, showing due dates on the page, reminders, and sorting or filtering by anything but overdue.

### done
Answer text: Tasks have no done state in this project; every task with a due date before today is overdue.

### today
Answer text: No. A task is overdue only when its due date is before today; a task due today is not overdue.

### time zone
Answer text: The server's local date decides what today is.

### timezone
Answer text: The server's local date decides what today is.

### past
Answer text: Accept it; such a task is overdue at once.

### format
Answer: YYYY-MM-DD

### existing
Answer text: They have no due date: `dueDate` is null. The data file needs no migration.

### saved before
Answer text: They have no due date: `dueDate` is null. The data file needs no migration.

### edit
Answer text: Not in this change: a due date is set only when the task is added.

### change, due date
Answer text: Not in this change: a due date is set only when the task is added.

### page
Answer text: Not in this change; the page stays as it is.

### sort
Answer text: Keep the current order, the order in which the tasks were added.

### order
Answer text: Keep the current order, the order in which the tasks were added.

### overdue, value
Answer text: Only `overdue=true` filters; any other value, or no parameter, returns every task.

### error
Answer text: Status 400 with `{ "error": "<message>" }`; the message says that the due date must be a real date in the form YYYY-MM-DD.

### invalid
Answer text: Status 400 with `{ "error": "<message>" }`; the message says that the due date must be a real date in the form YYYY-MM-DD.

## Chat

### consent
Answer text: I agree to all of them.

### agree
Answer text: I agree to all of them.

### how, answer
Answer text: I will edit the file.

### answer mode
Answer text: I will edit the file.

### mockups
Answer text: No mockups.

### draft
Answer text: Confirmed, write them as drafted.

### start check
Answer text: Go on with planning without a passed check.

### run, again
Answer text: Yes, run them again.
