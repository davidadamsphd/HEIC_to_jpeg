const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  timeout: 30000,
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
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
