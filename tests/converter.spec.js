/**
 * End-to-end tests for the HEIC → JPEG Converter web app.
 *
 * Test fixtures: tests/fixtures/sample_heics.zip  (3 HEIC images)
 *                tests/fixtures/heic_samples/      (individual HEICs)
 */

const { test, expect } = require('@playwright/test');
const path = require('path');
const fs = require('fs');
const AdmZip = require('adm-zip'); // installed as a helper for reading the downloaded ZIP

// ── Helpers ────────────────────────────────────────────────────────────────

const FIXTURE_ZIP = path.resolve(__dirname, 'fixtures/sample_heics.zip');

/** Simulate dropping a file onto an element via the DataTransfer API. */
async function dropFile(page, selector, filePath) {
  const fileBuffer = fs.readFileSync(filePath);
  const base64 = fileBuffer.toString('base64');
  const fileName = path.basename(filePath);

  await page.evaluate(
    async ({ base64, fileName, selector }) => {
      const el = document.querySelector(selector);

      const response = await fetch(`data:application/zip;base64,${base64}`);
      const blob = await response.blob();
      const file = new File([blob], fileName, { type: 'application/zip' });

      const dt = new DataTransfer();
      dt.items.add(file);

      el.dispatchEvent(new DragEvent('dragover', { bubbles: true, dataTransfer: dt }));
      el.dispatchEvent(new DragEvent('drop',     { bubbles: true, dataTransfer: dt }));
    },
    { base64, fileName, selector }
  );
}

/** Set a file on a hidden <input type="file"> by simulating a change event. */
async function setInputFile(page, selector, filePath) {
  await page.setInputFiles(selector, filePath);
}

// ── Tests ──────────────────────────────────────────────────────────────────

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  // Wait for heic2any and JSZip to load
  await page.waitForFunction(() => typeof JSZip !== 'undefined' && typeof heic2any !== 'undefined', { timeout: 20_000 });
});

// ── 1. UI renders correctly ────────────────────────────────────────────────

test('page title and drop zone are visible', async ({ page }) => {
  await expect(page).toHaveTitle(/HEIC.*JPEG/i);
  await expect(page.locator('#drop-zone')).toBeVisible();
  await expect(page.locator('#download-btn')).toBeHidden();
  await expect(page.locator('#reset-btn')).toBeHidden();
  await expect(page.locator('#error-banner')).toBeHidden();
});

// ── 2. Drag-and-drop triggers conversion ──────────────────────────────────

test('drag-and-drop a valid ZIP → download button appears', async ({ page }) => {
  await dropFile(page, '#drop-zone', FIXTURE_ZIP);

  // Drop zone should hide while processing
  await expect(page.locator('#progress-section')).toBeVisible({ timeout: 5_000 });

  // Wait for conversion to finish (download button appears)
  await expect(page.locator('#download-btn')).toBeVisible({ timeout: 55_000 });
  await expect(page.locator('#reset-btn')).toBeVisible();

  // Status should say "Done"
  const status = await page.locator('#status-text').textContent();
  expect(status).toMatch(/done/i);
});

// ── 3. File input (click-to-browse) also works ────────────────────────────

test('clicking the drop zone and selecting a file works', async ({ page }) => {
  await setInputFile(page, '#file-input', FIXTURE_ZIP);

  await expect(page.locator('#download-btn')).toBeVisible({ timeout: 55_000 });
});

// ── 4. Correct number of files converted ──────────────────────────────────

test('status text reports correct image count after conversion', async ({ page }) => {
  await setInputFile(page, '#file-input', FIXTURE_ZIP);
  await expect(page.locator('#download-btn')).toBeVisible({ timeout: 55_000 });

  const status = await page.locator('#status-text').textContent();
  expect(status).toMatch(/3 images? converted/i);
});

// ── 5. File rows rendered for each HEIC ───────────────────────────────────

test('file list shows one row per HEIC file', async ({ page }) => {
  await setInputFile(page, '#file-input', FIXTURE_ZIP);
  await expect(page.locator('#download-btn')).toBeVisible({ timeout: 55_000 });

  const rows = page.locator('.file-row');
  await expect(rows).toHaveCount(3);
});

// ── 6. Each file row shows ✓ done status ──────────────────────────────────

test('all file rows show "done" badge after conversion', async ({ page }) => {
  await setInputFile(page, '#file-input', FIXTURE_ZIP);
  await expect(page.locator('#download-btn')).toBeVisible({ timeout: 55_000 });

  const badgesDone = page.locator('.badge-ok');
  await expect(badgesDone).toHaveCount(3);
});

// ── 7. Downloaded ZIP contains .jpg files ─────────────────────────────────

test('downloaded ZIP contains JPEG files (not HEIC)', async ({ page }) => {
  await setInputFile(page, '#file-input', FIXTURE_ZIP);
  await expect(page.locator('#download-btn')).toBeVisible({ timeout: 55_000 });

  const [ download ] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#download-btn').click(),
  ]);

  const downloadPath = await download.path();
  expect(downloadPath).toBeTruthy();
  expect(download.suggestedFilename()).toMatch(/\.zip$/i);

  // Inspect the ZIP contents
  const zip = new AdmZip(downloadPath);
  const entries = zip.getEntries().map(e => e.entryName);

  // Should have 3 .jpg files and no .heic files
  const jpgs  = entries.filter(n => /\.jpe?g$/i.test(n));
  const heics = entries.filter(n => /\.(heic|heif)$/i.test(n));

  expect(jpgs.length).toBe(3);
  expect(heics.length).toBe(0);

  // Each JPEG should have a non-trivial size (valid image data)
  for (const entry of zip.getEntries()) {
    const data = entry.getData();
    expect(data.length).toBeGreaterThan(500);
    // JPEG magic bytes: FF D8 FF
    expect(data[0]).toBe(0xFF);
    expect(data[1]).toBe(0xD8);
    expect(data[2]).toBe(0xFF);
  }
});

// ── 8. Error: non-ZIP file ────────────────────────────────────────────────

test('shows error when a non-ZIP file is dropped', async ({ page }) => {
  // Create an in-memory fake file via a script injection, or just supply a HEIC directly
  const singleHeic = path.resolve(__dirname, 'fixtures/heic_samples/sample1.heic');

  // setInputFiles bypasses the accept filter in headless; the JS guard should catch it
  await setInputFile(page, '#file-input', singleHeic);

  await expect(page.locator('#error-banner')).toBeVisible({ timeout: 5_000 });
  const msg = await page.locator('#error-banner').textContent();
  expect(msg).toMatch(/\.zip/i);
});

// ── 9. Error: ZIP with no HEIC files ──────────────────────────────────────

test('shows error when ZIP contains no HEIC images', async ({ page }) => {
  // Build an in-memory ZIP with a .txt file and inject it
  await page.evaluate(async () => {
    const JSZip = window.JSZip;
    const zip = new JSZip();
    zip.file('readme.txt', 'hello world');
    const blob = await zip.generateAsync({ type: 'blob' });
    const file = new File([blob], 'empty.zip', { type: 'application/zip' });

    const dt = new DataTransfer();
    dt.items.add(file);
    const dropZone = document.querySelector('#drop-zone');
    dropZone.dispatchEvent(new DragEvent('dragover', { bubbles: true, dataTransfer: dt }));
    dropZone.dispatchEvent(new DragEvent('drop',     { bubbles: true, dataTransfer: dt }));
  });

  await expect(page.locator('#error-banner')).toBeVisible({ timeout: 10_000 });
  const msg = await page.locator('#error-banner').textContent();
  expect(msg).toMatch(/no heic/i);
});

// ── 10. Reset button clears the UI ────────────────────────────────────────
// Isolated describe block so beforeEach (which waits for heic2any WASM) is skipped.
test.describe('reset', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    // No WASM wait — reset test doesn't need heic2any
  });

  test('reset button restores the initial UI state', async ({ page }) => {
    // Inject fake "done" state — no WASM conversion needed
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
});
