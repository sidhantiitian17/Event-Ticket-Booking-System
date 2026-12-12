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
const show = {
  code: 'M1',
  name: 'Midnight',
  venue: 'The Yard',
  category: 'Music',
  date: '2030-02-10T12:30:00Z',
  price: 19.95,
  seats: 3,
}
test('admin catalog, unique codes, stock and combined search', async () => {
  const a = await login(adminEmail)
  const { id } = await api('events', 201, a, show)
  await api('events', 409, a, { ...show, code: 'm1' })
  const other = await api('events', 201, a, { ...show, code: 'M2', date: '2029-02-10T12:30:00Z' })
  await api('events/' + id, 409, a, { ...show, code: 'M2' }, 'PUT')
  await api('events/' + id, 200, a, { ...show, name: 'Midnight Club' }, 'PUT')
  assert.equal((await api('events', 200, a)).length, 1)
  const search =
    'events/search?name=club&venue=yard&category=Music&from=2030-02-10&to=2030-02-10&minPrice=19.95&maxPrice=20'
  assert.equal((await api(search, 200, a))[0].id, id)
  for (const q of [
    'name=nope',
    'venue=nope',
    'category=nope',
    'from=2031-01-01',
    'to=2030-02-09',
    'minPrice=20',
    'maxPrice=19',
  ])
    assert.deepEqual(await api('events/search?' + q, 200, a), [])
  await api('events/search?from=bad', 400, a)
  await api('events/' + other.id + '/add-seats', 400, a, { seats: -1 })
  assert.equal((await api('events/' + id + '/add-seats', 200, a, { seats: 2 })).seats, 5)
  await api('events/' + other.id, 204, a, undefined, 'DELETE')
  await api('events/' + other.id, 404, a, undefined, 'DELETE')
})
