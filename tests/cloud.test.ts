import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { createApp } from '../server/app.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('durability failure never returns a successful registration', async () => {
  const root = mkdtempSync(join(tmpdir(), 'check-'))
  const settings = {
    dbPath: join(root, 'test.db'),
    persist: async () => {
      throw Error('unavailable')
    },
  }
  const { app, close } = createApp(settings)
  const s = createServer(app).listen(0, '127.0.0.1')
  try {
    await once(s, 'listening')
    const addr = s.address()
    assert(addr && typeof addr === 'object')
    const response = await fetch('http://127.0.0.1:' + addr.port + '/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'release@example.org', password: 'sample-test-123' }),
    })
    assert.equal(response.status, 503)
    assert.equal((await response.json()).token, undefined)
  } finally {
    s.close()
    close()
    rmSync(root, { recursive: true })
  }
})
