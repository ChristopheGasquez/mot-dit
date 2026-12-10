import { defineConfig, devices } from '@playwright/test';

import { APP_PORT, APP_URL } from './e2e/fake-api';

const ci = !!process.env['CI'];
// Playwright ships no browser for macOS 13: locally every project runs in the installed Google
// Chrome (the phone emulated in it), WebKit in CI only
const localChrome = ci ? {} : { browserName: 'chromium' as const, channel: 'chrome' };

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: ci,
  reporter: ci ? [['github'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: APP_URL,
    locale: 'fr-FR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // page.route() does not see requests sent by a service worker
    serviceWorkers: 'block',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], ...localChrome },
      grepInvert: /@mobile/,
      testIgnore: /offline\.e2e\.ts/,
    },
    // Mobile first: the phone runs the tests tagged @mobile, desktop and tablet share one column
    {
      name: 'mobile',
      use: { ...devices['iPhone 15'], ...localChrome },
      grep: /@mobile/,
      testIgnore: /offline\.e2e\.ts/,
    },
    // The real service worker, real files: playing in airplane mode (CA-123)
    {
      name: 'offline',
      use: { ...devices['Desktop Chrome'], ...localChrome, serviceWorkers: 'allow' },
      testMatch: /offline\.e2e\.ts/,
    },
  ],
  // The production build, not ng serve: build first (npm run build)
  webServer: {
    command: `npx serve --single --no-clipboard --listen ${APP_PORT} dist/motdit/browser`,
    url: APP_URL,
    reuseExistingServer: !ci,
  },
});
