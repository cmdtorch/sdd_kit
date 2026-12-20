import { test, expect } from '@playwright/test';

test('add a task and delete it', async ({ page }) => {
  const title = `Water the plants ${Date.now()}`;
  await page.goto('/');

  await page.getByLabel('Title').fill(title);
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: title })).toBeVisible();
  await expect(page.getByLabel('Title')).toHaveValue('');

  await page.getByRole('button', { name: `Delete ${title}` }).click();
  await expect(page.getByRole('listitem').filter({ hasText: title })).toHaveCount(0);
});
