import { defineConfig } from '@playwright/test'
const baseURL = process.env.LENS_URL ?? 'http://127.0.0.1:4173/Mirage-Lens-Stellar/'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  timeout: 90000,
  expect: { timeout: 18000 },
  workers: 1,
  retries: 0,
  use: { baseURL, video: 'off', trace: 'off', screenshot: 'off' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: process.env.LENS_URL
    ? undefined
    : { command: 'npm run preview', url: baseURL, timeout: 90000, reuseExistingServer: !process.env.CI },
})
