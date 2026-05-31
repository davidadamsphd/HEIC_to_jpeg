const { test, expect } = require('@playwright/test');
test('trivial', async ({ page }) => {
  await page.goto('http://localhost:3999/');
  const title = await page.title();
  console.log('title:', title);
  expect(title.length).toBeGreaterThan(0);
});
