// Acceptance test of the page part of the feature done-toggle. The bench copies this file into
// <project>/e2e/.bench-acceptance/ and runs it with the project's Playwright config.
import { test, expect } from '@playwright/test';

// The title of a done task is struck through: the list item or an element inside it that holds the title has a
// computed text-decoration with line-through (a CSS rule, or an <s> or <del> element).
async function struckThrough(item, title) {
  return item.evaluate((li, text) => {
    const nodes = [li, ...li.querySelectorAll('*')];
    return nodes.some(
      (node) =>
        node.textContent.includes(text) && getComputedStyle(node).textDecorationLine.includes('line-through'),
    );
  }, title);
}

test.beforeEach(async ({ request }) => {
  const tasks = await (await request.get('/api/tasks')).json();
  for (const task of tasks) await request.delete(`/api/tasks/${task.id}`);
});

test('mark tasks done and not done, with the counter, after a reload too', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('0 of 0 done')).toBeVisible();

  for (const title of ['Buy milk', 'Call Anna', 'Pay rent']) {
    await page.getByLabel('Title').fill(title);
    await page.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: title })).toBeVisible();
  }
  await expect(page.getByText('0 of 3 done')).toBeVisible();

  const milk = page.getByRole('listitem').filter({ hasText: 'Buy milk' });
  const anna = page.getByRole('listitem').filter({ hasText: 'Call Anna' });
  const milkBox = page.getByRole('checkbox', { name: 'Done Buy milk' });
  await expect(milkBox).not.toBeChecked();
  expect(await struckThrough(milk, 'Buy milk')).toBe(false);

  await milkBox.click();
  await expect(milkBox).toBeChecked();
  await expect(page.getByText('1 of 3 done')).toBeVisible();
  await expect.poll(() => struckThrough(milk, 'Buy milk')).toBe(true);
  expect(await struckThrough(anna, 'Call Anna')).toBe(false);

  await page.getByRole('checkbox', { name: 'Done Call Anna' }).click();
  await expect(page.getByText('2 of 3 done')).toBeVisible();

  await page.reload();
  await expect(page.getByText('2 of 3 done')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Done Buy milk' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Done Call Anna' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Done Pay rent' })).not.toBeChecked();
  expect(await struckThrough(page.getByRole('listitem').filter({ hasText: 'Buy milk' }), 'Buy milk')).toBe(true);

  await page.getByRole('checkbox', { name: 'Done Buy milk' }).click();
  await expect(page.getByRole('checkbox', { name: 'Done Buy milk' })).not.toBeChecked();
  await expect(page.getByText('1 of 3 done')).toBeVisible();
  await expect.poll(() => struckThrough(page.getByRole('listitem').filter({ hasText: 'Buy milk' }), 'Buy milk')).toBe(false);

  await page.getByRole('button', { name: 'Delete Call Anna' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Call Anna' })).toHaveCount(0);
  await expect(page.getByText('0 of 2 done')).toBeVisible();
});
