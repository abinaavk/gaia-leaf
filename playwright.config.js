import {defineConfig, devices} from '@playwright/test';

const PORT = process.env.E2E_PORT || '8013';
export const BASE = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.js',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30000,
  expect: {timeout: 5000},
  reporter: [['list']],
  globalSetup: './tests/e2e/global-setup.js',
  use: {baseURL: BASE, trace: 'retain-on-failure', storageState: 'test-results/auth.json', serviceWorkers: 'allow'},
  webServer: {
    command: process.env.E2E_PYTHON || (process.platform === 'win32' ? '.venv\\Scripts\\python tests/e2e/server.py' : '.venv/bin/python tests/e2e/server.py'),
    url: `${BASE}/api/health`,
    reuseExistingServer: false,
    timeout: 30000,
    env: {E2E_PORT: PORT},
  },
  projects: [
    {name: 'desktop', use: {...devices['Desktop Chrome'], viewport: {width: 1280, height: 800}}},
    {name: 'phone', use: {...devices['Pixel 7']}},
  ],
});
