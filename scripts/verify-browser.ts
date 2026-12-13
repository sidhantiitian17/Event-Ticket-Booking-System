import chromium from '@sparticuz/chromium'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'

// Use the locked Linux binary on the build host. The application never launches a browser.
const executablePath = await chromium.executablePath()
const cli = createRequire(import.meta.url).resolve('@playwright/test/cli')
const result = spawnSync(process.execPath, [cli, 'test', '--project=chromium'], {
  stdio: 'inherit',
  env: { ...process.env, CHROMIUM: executablePath },
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
