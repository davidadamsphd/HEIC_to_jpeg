const { test, expect } = require('@playwright/test');
test('title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/HEIC/);
});
