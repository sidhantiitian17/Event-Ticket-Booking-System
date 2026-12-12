import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { createApp } from '../server/app.ts'

const folder = mkdtempSync(join(tmpdir(), 'encore-'))
const dbPath = join(folder, 'test.db')
const email = 'owner@example.org',
  password = 'sample-phrase-123'
const adminEmail = 'admin@example.org'
let time = Date.parse('2030-01-01T00:00:00Z')
const options = { dbPath, adminEmail, adminPassword: password, now: () => time }
const { app, close } = createApp(options)
const server = app.listen(0, '127.0.0.1')
before(async () => {
  if (!server.listening) await once(server, 'listening')
})
after(() => {
  server.close()
  close()
  rmSync(folder, { recursive: true })
})
async function api(
  path: string,
  status: number,
  token = '',
  body?: unknown,
  method = body ? 'POST' : 'GET',
) {
  const address = server.address()
  assert(address && typeof address === 'object')
  const response = await fetch('http://127.0.0.1:' + address.port + '/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  })
  const text = await response.text()
  assert.equal(response.status, status, path + ' ' + text.slice(0, 150))
  return text ? JSON.parse(text) : null
}
const login = async (email: string) =>
  (await api('auth/login', 200, '', { email, password })).token
test('registration cannot grant admin, login issues bearer token', async () => {
  await api('events', 401)
  await api('auth/register', 400, '', { email, password: 'weak' })
  const user = await api('auth/register', 201, '', { email, password, role: 'admin' })
  assert.equal(user.role, 'user')
  assert.ok(user.token)
  await api('auth/register', 409, '', { email: email.toUpperCase(), password })
  await api('auth/login', 401, '', { email, password: 'wrong-pass' })
  assert.ok(await login(email))
  await api('events', 403, user.token, {})
})
