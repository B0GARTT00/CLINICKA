import { defineConfig, devices } from '@playwright/test';
import { apiBase, browserDatabaseUrl, webOrigin } from './e2e/settings';

browserDatabaseUrl();

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  workers: 1,
  forbidOnly: !!process.env.CI,
  timeout: 45_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: webOrigin,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    { command: 'node e2e/start-api.cjs', url: `${apiBase}/health`, timeout: 60_000, reuseExistingServer: false },
    {
      command: 'node ../../node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4173 --strictPort',
      cwd: './apps/web',
      url: webOrigin,
      timeout: 60_000,
      reuseExistingServer: false,
    },
  ],
});
