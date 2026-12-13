import { defineConfig } from '@playwright/test'
import { randomUUID } from 'node:crypto'
const url = 'http://127.0.0.1:4318'
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 30000,
  use: { baseURL: url },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium', launchOptions: { executablePath: process.env.CHROMIUM } },
    },
    ...(process.env.ALL_BROWSERS === '1'
      ? [
          { name: 'firefox', use: { browserName: 'firefox' as const } },
          { name: 'webkit', use: { browserName: 'webkit' as const } },
        ]
      : []),
  ],
  webServer: {
    command: 'node server/index.ts',
    env: {
      PORT: '4318',
      DB_PATH: './test-' + randomUUID() + '.db',
      ADMIN_EMAIL: 'admin@example.org',
      ADMIN_PASSWORD: 'test-pass-987',
      DEMO: '1',
    },
    url,
    timeout: 12000,
  },
})
