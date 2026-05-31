/**
 * Reset-button test — separate file so it doesn't inherit the
 * heic2any/JSZip waitForFunction from converter.spec.js's beforeEach.
 */
const { test, expect } = require('@playwright/test');

test('reset button restores the initial UI state', async ({ page }) => {
  await page.goto('/');
  // No WASM wait needed — this test injects state directly

  // Simulate a completed conversion by directly manipulating the DOM
  await page.evaluate(() => {
    document.getElementById('drop-zone').style.display = 'none';
    document.getElementById('progress-section').style.display = 'block';
    document.getElementById('status-text').textContent = 'Done — 1 image converted ✓';
    document.getElementById('download-btn').style.display = 'inline-block';
    document.getElementById('download-btn').href = '#fake';
    document.getElementById('reset-btn').style.display = 'inline-block';
    const row = document.createElement('div');
    row.className = 'file-row';
    row.innerHTML = '<span class="name">sample.heic</span><span class="badge badge-ok">✓ done</span>';
    document.getElementById('file-list').appendChild(row);
    document.getElementById('file-list').style.display = 'flex';
  });

  await expect(page.locator('#download-btn')).toBeVisible({ timeout: 3000 });
  await expect(page.locator('#reset-btn')).toBeVisible({ timeout: 3000 });

  await page.locator('#reset-btn').click();

  await expect(page.locator('#drop-zone')).toBeVisible({ timeout: 3000 });
  await expect(page.locator('#download-btn')).toBeHidden({ timeout: 3000 });
  await expect(page.locator('#progress-section')).toBeHidden({ timeout: 3000 });
  await expect(page.locator('.file-row')).toHaveCount(0, { timeout: 3000 });
});
