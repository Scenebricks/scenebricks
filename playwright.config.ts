import { defineConfig } from '@playwright/test'
const baseURL = 'http://127.0.0.1:42817/scenebricks/'
const hosted = process.env.GITHUB_ACTIONS === 'true'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  // Software rendering on hosted runners can exhaust a multi-step test budget.
  // Keep the same deadline for each individual assertion.
  timeout: hosted ? 90_000 : 45_000,
  expect: { timeout: 12000 },
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL,
    viewport: { width: 1280, height: 840 },
    // Keep CSS viewports and input coordinates intact on software-only runners.
    // The separate production thumbnail capture always uses its own resolution.
    deviceScaleFactor: hosted ? 0.75 : 1,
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
