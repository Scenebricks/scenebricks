import { defineConfig } from '@playwright/test'
const baseURL = 'http://127.0.0.1:42817/open-mechanics/'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  timeout: 45000,
  expect: { timeout: 12000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL,
    viewport: { width: 1280, height: 840 },
    browserName: 'chromium',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node scripts/serve.ts',
    url: baseURL,
    timeout: 25000,
    reuseExistingServer: false,
  },
})
