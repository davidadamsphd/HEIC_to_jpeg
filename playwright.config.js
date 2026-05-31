const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 120_000,
  expect: { timeout: 90_000 },
  use: {
    headless: true,
    baseURL: 'http://localhost:3999',
    launchOptions: {
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--proxy-bypass-list=localhost,127.0.0.1',
        '--proxy-server=direct://',
      ],
    },
  },
  webServer: {
    command: 'python3 -m http.server 3999',
    url: 'http://localhost:3999',
    reuseExistingServer: true,
    timeout: 15_000,
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
  ],
});
