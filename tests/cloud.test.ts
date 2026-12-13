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

import { cloud, type Store } from '../server/cloud.ts'
import express from 'express'
test('independent cloud requests restore sessions and only one snapshot wins the last seat', async () => {
  let racing = false
  let readers = 0
  let release!: () => void
  const ready = new Promise<void>((resolve) => {
    release = resolve
  })
  let state: Awaited<ReturnType<Store['read']>> = null
  const handler = cloud({
    async read() {
      const snapshot = state
      // Both writers must start with the same version, regardless of network scheduling.
      if (racing) {
        if (++readers === 2) release()
        await ready
      }
      return snapshot
    },
    async write(bytes, etag) {
      if (state?.etag !== etag) throw Object.assign(new Error('conflict'), { status: 409 })
      state = { bytes, etag: crypto.randomUUID() }
    },
  })
  const s = express().use(handler).listen(0, '127.0.0.1')
  try {
    await once(s, 'listening')
    const addr = s.address()
    assert(addr && typeof addr === 'object')
    const url = 'http://127.0.0.1:' + addr.port + '/api/'
    const user = await fetch(url + 'auth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'smoke@example.org', password: 'test-cloud-123' }),
    })
    assert.equal(user.status, 201)
    const headers = {
      authorization: 'Bearer ' + (await user.json()).token,
      'content-type': 'application/json',
    }
    const list = await fetch(url + 'events', { headers })
    const event = (await list.json())[0]
    const book = (tickets: number) =>
      fetch(url + 'events/' + event.id + '/book', {
        method: 'POST',
        headers,
        body: JSON.stringify({ tickets }),
        signal: AbortSignal.timeout(5000),
      })
    const booking = await book(event.seats - 1)
    assert.equal(booking.status, 201)
    const receipt = await booking.json()
    racing = true
    const attempts = await Promise.all([book(1), book(1)])
    racing = false
    assert.equal(readers, 2)
    assert.deepEqual(attempts.map((r) => r.status).sort(), [201, 409])
    const winner = await attempts.find((r) => r.status === 201)!.json()
    const history = await fetch(url + 'bookings/me', { headers })
    assert.deepEqual(
      (await history.json()).map((b: { id: number }) => b.id),
      [winner.id, receipt.id],
    )
    const remaining = await fetch(url + 'events', { headers })
    assert.equal(
      (await remaining.json()).find((item: { id: number }) => item.id === event.id).seats,
      0,
    )
  } finally {
    s.close()
  }
})

test('Google identities require verification, cannot claim existing accounts and keep their subject', async () => {
  const root = mkdtempSync(join(tmpdir(), 'google-'))
  const { app, close } = createApp({
    dbPath: join(root, 'accounts.db'),
    googleClientId: 'test.apps.googleusercontent.com',
    adminEmail: 'organizer@example.org',
    adminPassword: 'test-only-password',
    verifyGoogle: async (token, audience) => {
      assert.equal(audience, 'test.apps.googleusercontent.com')
      if (token === 'bad') throw Error('invalid signature')
      return {
        sub: token === 'duplicate' ? 'two' : 'one',
        email: token === 'duplicate' ? 'organizer@example.org' : 'buyer@example.org',
        name: 'Test Buyer',
        email_verified: true,
        exp: 2000000000,
      }
    },
  })
  const s = createServer(app).listen(0, '127.0.0.1')
  try {
    await once(s, 'listening')
    const addr = s.address()
    assert(addr && typeof addr === 'object')
    const post = (path: string, body: unknown) =>
      fetch('http://127.0.0.1:' + addr.port + '/api/auth/' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    assert.equal((await post('google', { credential: 'bad' })).status, 401)
    assert.equal((await post('google', { credential: 'duplicate' })).status, 409)
    for (let i = 0; i < 2; i++) {
      const response = await post('google', { credential: 'valid' })
      assert.equal(response.status, 200)
      const user = await response.json()
      assert.equal(user.role, 'user')
      assert.equal(user.name, 'Test Buyer')
      assert.ok(user.token)
    }
    assert.equal(
      (await post('login', { email: 'buyer@example.org', password: 'guess-123' })).status,
      401,
    )
  } finally {
    s.close()
    close()
    rmSync(root, { recursive: true })
  }
})

test('a failed snapshot read returns a safe 503 without creating replacement data', async (t) => {
  const write = t.mock.fn(async () => {})
  const server = express()
    .use(
      cloud({
        read: async () => {
          throw Error('private diagnostic')
        },
        write,
      }),
    )
    .listen(0, '127.0.0.1')
  t.after(() => {
    server.close()
  })
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address === 'object')
  const response = await fetch('http://127.0.0.1:' + address.port + '/api/events')
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { error: 'Storage unavailable. Please retry.' })
  assert.equal(write.mock.callCount(), 0)
})

test('unexpected server failures return a generic message and never expose internal errors', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'error-'))
  const { app, close } = createApp({
    dbPath: join(root, 'data.db'),
    now: () => {
      throw Error('private diagnostic')
    },
  })
  const server = app.listen(0, '127.0.0.1')
  t.after(() => {
    server.close()
    close()
    rmSync(root, { recursive: true })
  })
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address === 'object')
  const log = t.mock.method(console, 'error', () => {})
  const response = await fetch('http://127.0.0.1:' + address.port + '/api/events', {
    headers: { Authorization: 'Bearer ' + 'a'.repeat(64) },
  })
  assert.equal(response.status, 500)
  assert.deepEqual(await response.json(), { error: 'Unexpected server error' })
  assert.equal(log.mock.callCount(), 1)
})
