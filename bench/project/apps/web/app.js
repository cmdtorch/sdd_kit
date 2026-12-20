// The page: shows the tasks, adds a task with the form, deletes a task with its button.
const list = document.getElementById('tasks');
const form = document.getElementById('add-form');
const input = document.getElementById('title');
const errorText = document.getElementById('error');

async function load() {
  const res = await fetch('/api/tasks');
  render(await res.json());
}

function render(tasks) {
  list.replaceChildren(
    ...tasks.map((task) => {
      const item = document.createElement('li');
      const title = document.createElement('span');
      title.textContent = task.title;
      const remove = document.createElement('button');
      remove.textContent = 'Delete';
      remove.setAttribute('aria-label', `Delete ${task.title}`);
      remove.addEventListener('click', async () => {
        await fetch(`/api/tasks/${task.id}`, { method: 'DELETE' });
        await load();
      });
      item.append(title, ' ', remove);
      return item;
    }),
  );
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const res = await fetch('/api/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: input.value }),
  });
  if (!res.ok) {
    errorText.textContent = (await res.json()).error;
    return;
  }
  errorText.textContent = '';
  input.value = '';
  await load();
});

load();
