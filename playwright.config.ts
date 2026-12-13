import { defineConfig } from '@playwright/test'
import { randomUUID } from 'node:crypto'
const engines: ('chromium' | 'firefox' | 'webkit')[] =
  process.env.ALL_BROWSERS === '1' ? ['chromium', 'firefox', 'webkit'] : ['chromium']
const origins = engines.map((browserName, index) => ({
  browserName,
  port: String(4318 + index),
  baseURL: 'http://127.0.0.1:' + (4318 + index),
}))
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 30000,
  projects: origins.map(({ browserName, baseURL }) => ({
    name: browserName,
    use: {
      baseURL,
      browserName,
      launchOptions: browserName === 'chromium' ? { executablePath: process.env.CHROMIUM } : {},
    },
  })),
  webServer: origins.map(({ port, baseURL }) => ({
    command: 'node server/index.ts',
    env: {
      PORT: port,
      HOST: '127.0.0.1',
      DB_PATH: './test-' + randomUUID() + '.db',
      ADMIN_EMAIL: 'admin@example.org',
      ADMIN_PASSWORD: 'test-pass-987',
      GOOGLE_CLIENT_ID: '',
      DEMO: '1',
    },
    url: baseURL,
    timeout: 12000,
  })),
})
