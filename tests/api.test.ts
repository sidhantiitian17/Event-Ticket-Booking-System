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
const options = {
  googleClientId: '',
  dbPath,
  adminEmail,
  adminPassword: password,
  now: () => time,
}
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
test('last seat race, immutable price, owner-only single cancellation and time limits', async () => {
  const admin = await login(adminEmail)
  const owner = (await api('auth/register', 201, '', { email: 'buyer@example.com', password }))
    .token
  const create = (code: string, date = show.date) =>
    api('events', 201, admin, { ...show, date, code })
  const event = await create('RACE')
  const path = 'events/' + event.id
  const stock = async () =>
    (await api('events/search?name=Midnight', 200, owner)).find(
      (e: { id: number }) => e.id === event.id,
    ).seats
  await api(path, 403, owner, show, 'PUT')
  await api(path, 403, owner, undefined, 'DELETE')
  await api(path + '/add-seats', 403, owner, { seats: 4 })
  for (const tickets of [0, -1, 1.5, '1', true, null, 4]) {
    await api(path + '/book', tickets === 4 ? 409 : 400, owner, { tickets })
    assert.equal(await stock(), 3)
  }
  const booking = await api(path + '/book', 201, owner, { tickets: 2 })
  assert.equal(booking.totalPrice, 39.9)
  assert.equal(booking.status, 'confirmed')
  assert.equal(await stock(), 1)
  const race = await Promise.allSettled(
    [1, 2].map(() => api(path + '/book', 201, owner, { tickets: 1 })),
  )
  assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1)
  assert.match(
    String((race.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason),
    /409/,
  )
  assert.equal(await stock(), 0)
  await api(path, 409, admin, undefined, 'DELETE')
  await api(path, 200, admin, { ...event, price: 30, seats: 0 }, 'PUT')
  const list = await api('bookings/me', 200, owner)
  assert.equal(list.length, 2)
  assert.equal(list.find((b: { id: number }) => b.id === booking.id).totalPrice, 39.9)
  assert.deepEqual(await api('bookings/me', 200, admin), [])
  const cancel = 'bookings/' + booking.id + '/cancel'
  await api(cancel, 403, admin, {})
  assert.equal((await api(cancel, 200, owner, {})).status, 'cancelled')
  await api(cancel, 409, owner, {})
  assert.equal(await stock(), 2)
  const past = await create('OLD', '2029-01-01T00:00:00Z')
  await api('events/' + past.id + '/book', 409, owner, { tickets: 1 })
  const soon = await create('SOON', new Date(time + 1000).toISOString())
  const b = await api('events/' + soon.id + '/book', 201, owner, { tickets: 1 })
  time += 1000
  await api('bookings/' + b.id + '/cancel', 409, owner, {})
  await api('events/' + soon.id + '/book', 409, owner, { tickets: 1 })
  time += 86400000
  await api('bookings/me', 401, owner)
})

test('stale admin edits cannot undo a reservation, inventory survives reopening', async () => {
  const token = await login(adminEmail)
  const created = await api('events', 201, token, { ...show, code: 'GUARD' })
  const path = 'events/' + created.id
  await api(path + '/book', 201, token, { tickets: 1 })
  await api(path, 409, token, { ...created, expectedSeats: created.seats }, 'PUT')
  const reopened = createApp({ ...options, adminPassword: undefined })
  const second = reopened.app.listen(0, '127.0.0.1')
  try {
    await once(second, 'listening')
    const addr = second.address()
    assert(addr && typeof addr === 'object')
    const r = await fetch('http://127.0.0.1:' + addr.port + '/api/events', {
      headers: { Authorization: 'Bearer ' + token },
    })
    assert.equal(r.status, 200)
    assert.equal((await r.json()).find((e: { id: number }) => e.id === created.id).seats, 2)
  } finally {
    second.close()
    reopened.close()
  }
})
test('explicitly reject invalid prices, timestamps and seat counts', async () => {
  const token = await login(adminEmail)
  for (const bad of [
    { price: -1 },
    { price: 0.005 },
    { date: 'yesterday' },
    { seats: 2.1 },
    { name: ' ' },
  ])
    await api('events', 400, token, { ...show, ...bad })
  await api('events/999999/book', 404, token, { tickets: 1 })
  await api('bookings/999999/cancel', 404, token, {})
  await api('events/search?minPrice=100&maxPrice=10', 400, token)
})

test('profile survives login and blank names are rejected', async () => {
  const student = { email: 'profile@example.org', password }
  await api('auth/register', 400, '', { ...student, name: ' ' })
  await api('auth/register', 201, '', { ...student, name: '  Riya Sen ', city: 'Pune' })
  const session = await api('auth/login', 200, '', student)
  assert.equal(session.name, 'Riya Sen')
  assert.equal(session.city, 'Pune')
})
test('unconfigured Google sign-in is unavailable', async () => {
  assert.equal((await api('auth/config', 200)).googleClientId, null)
  await api('auth/google', 503, '', { credential: 'invalid' })
})
test('combined discovery matches venue, category and code with exact price filters', async () => {
  const token = await login(adminEmail)
  for (const term of ['yard', 'music', 'guard']) {
    const results = await api(
      'events/search?q=' + term + '&minPrice=19.95&maxPrice=19.95',
      200,
      token,
    )
    assert.ok(results.length)
    assert.ok(
      results.every((s: typeof show) =>
        [s.name, s.category, s.code, s.venue].some((x) => x.toLowerCase().includes(term)),
      ),
    )
  }
  assert.deepEqual(await api('events/search?q=nonexistent', 200, token), [])
})

test('discovery city belongs to the authenticated account and stays independent of profile city', async () => {
  const creds = { email: 'city@example.org', password }
  const path = 'me/discovery-city'
  const user = await api('auth/register', 201, '', { ...creds, city: 'Raipur' })
  await api(path, 401, '', { city: 'Pune' }, 'PUT')
  await api(path, 400, user.token, { city: 'Pune', latitude: 1 }, 'PUT')
  await api(path, 400, user.token, { city: 'x'.repeat(81) }, 'PUT')
  assert.deepEqual(await api(path, 200, user.token, { city: ' Pune ' }, 'PUT'), {
    discoveryCity: 'Pune',
  })
  const returning = await api('auth/login', 200, '', creds)
  assert.equal(returning.discoveryCity, 'Pune')
  assert.equal(returning.city, 'Raipur')
  assert.equal(
    (await api('auth/login', 200, '', { email: adminEmail, password })).discoveryCity,
    null,
  )
  await api(path, 200, user.token, { city: '' }, 'PUT')
  assert.equal((await api('auth/login', 200, '', creds)).discoveryCity, '')
})

test('stale price never consumes seats or issues a receipt, current price can be confirmed', async () => {
  const admin = await login(adminEmail)
  const { token } = await api('auth/register', 201, '', { email: 'quote@example.org', password })
  const event = await api('events', 201, admin, { ...show, code: 'QUOTE', price: 250.25 })
  const path = 'events/' + event.id + '/book'
  await api(path, 400, token, { tickets: 1, expectedPrice: -1 })
  const conflict = await api(path, 409, token, { tickets: 2, expectedPrice: 100 })
  assert.match(conflict.error, /price/i)
  assert.deepEqual(await api('bookings/me', 200, token), [])
  assert.equal((await api('events/search?q=QUOTE', 200, token))[0].seats, show.seats)
  const receipt = await api(path, 201, token, { tickets: 2, expectedPrice: 250.25 })
  assert.equal(receipt.totalPrice, 500.5)
})

test('archive only after final cancellation and preserve receipts', async () => {
  const admin = await login(adminEmail)
  const { token } = await api('auth/register', 201, '', {
    email: 'archive@example.org',
    password,
  })
  const input = { ...show, code: 'ARCHIVE' }
  const event = await api('events', 201, admin, input)
  const path = 'events/' + event.id
  const first = await api(path + '/book', 201, token, { tickets: 1 })
  const last = await api(path + '/book', 201, token, { tickets: 1 })
  await api('bookings/' + first.id + '/cancel', 200, token, {})
  await api(path, 409, admin, undefined, 'DELETE')
  await api('bookings/' + last.id + '/cancel', 200, token, {})
  const history = await api('bookings/me', 200, token)
  await api(path, 204, admin, undefined, 'DELETE')
  assert.deepEqual(await api('events/search?q=ARCHIVE', 200, token), [])
  assert.deepEqual(await api('bookings/me', 200, token), history)
  await api(path + '/book', 404, token, { tickets: 1 })
  await api(path + '/add-seats', 404, admin, { seats: 1 })
  await api(path, 404, admin, input, 'PUT')
  await api(path, 404, admin, undefined, 'DELETE')
  await api('events', 409, admin, input)
})
