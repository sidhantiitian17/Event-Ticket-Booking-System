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
test('independent cloud requests restore sessions and committed tickets', async () => {
  let state: Awaited<ReturnType<Store['read']>> = null
  const handler = cloud({
    async read() {
      return state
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
    const booking = await fetch(url + 'events/' + event.id + '/book', {
      headers,
      method: 'POST',
      body: JSON.stringify({ tickets: 1 }),
    })
    assert.equal(booking.status, 201)
    const receipt = await booking.json()
    const history = await fetch(url + 'bookings/me', { headers })
    assert.equal((await history.json())[0].id, receipt.id)
  } finally {
    s.close()
  }
})
