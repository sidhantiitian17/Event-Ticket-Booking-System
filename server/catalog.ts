import { z } from 'zod'
import type { DatabaseSync } from 'node:sqlite'
import type { Router, RequestHandler } from 'express'

export function fail(status: number, error: string): never {
  throw Object.assign(new Error(error), { status })
}
const label = z.string().trim().min(1).max(120)
const count = z.int().positive().max(1000000)
export const eventInput = z.object({
  code: label.max(32).toUpperCase(),
  name: label,
  venue: label,
  category: label.max(40),
  date: z.iso.datetime({ offset: true }),
  price: z.number().min(0).max(1000000).multipleOf(0.01),
  seats: count.or(z.literal(0)),
  expectedSeats: z.int().nonnegative().optional(),
})
const query = z.object({
  q: label.optional(),
  name: label.optional(),
  venue: label.optional(),
  category: label.optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
})
export function catalog(db: DatabaseSync, api: Router, admin: RequestHandler, now: () => number) {
  db.exec(
    `CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE,name TEXT, venue TEXT,category TEXT,date TEXT, cents INTEGER,seats INTEGER CHECK(seats>=0)); CREATE INDEX IF NOT EXISTS upcoming ON events(date)`,
  )
  if (
    !db
      .prepare('PRAGMA table_info(events)')
      .all()
      .some((column) => column.name === 'archived')
  )
    db.exec('ALTER TABLE events ADD COLUMN archived INTEGER NOT NULL DEFAULT 0')
  const projection = 'id,code,name,venue,category,date,cents/100.0 price,seats'
  function find(id: string | number) {
    return (
      db.prepare('SELECT ' + projection + ' FROM events WHERE archived=0 AND id=?').get(id) ??
      fail(404, 'Event not found')
    )
  }
  api.get(['/events', '/events/search'], (req, res) => {
    const q = query.parse(req.query)
    // Calendar filters use Indian venue time. Stored timestamps sort in UTC.
    const start = (d: string) => Date.parse(d + 'T00:00:00+05:30')
    const from = q.from ? start(q.from) : 0
    const until = q.to ? start(q.to) + 86400000 : Infinity
    if (from >= until || (q.minPrice ?? 0) > (q.maxPrice ?? Infinity))
      fail(400, 'Check that the start date and minimum price do not exceed their upper limits.')
    const rows = db
      .prepare(
        `SELECT ${projection} FROM events WHERE archived=0 AND date>? AND date>=? AND date<?
 AND (instr(lower(name),lower(?)) OR instr(lower(venue),lower(?)) OR instr(lower(category),lower(?)) OR instr(lower(code),lower(?)))
 AND instr(lower(name),lower(?)) AND instr(lower(venue),lower(?))
 AND (?='' OR category=? COLLATE NOCASE) AND cents BETWEEN ? AND ? ORDER BY date,id`,
      )
      .all(
        new Date(now()).toISOString(),
        new Date(from).toISOString(),
        q.to ? new Date(until).toISOString() : 'Z',
        ...Array(4).fill(q.q ?? ''),
        q.name ?? '',
        q.venue ?? '',
        q.category ?? '',
        q.category ?? '',
        Math.round((q.minPrice ?? 0) * 100),
        Math.round((q.maxPrice ?? 1000000) * 100),
      )
    res.json(rows)
  })
  function save(body: unknown, id?: string) {
    const { code, name, venue, category, date, price, seats, expectedSeats } =
      eventInput.parse(body)
    if (id) find(id)
    const values = [
      code,
      name,
      venue,
      category,
      new Date(date).toISOString(),
      Math.round(price * 100),
      seats,
    ]
    const result = id
      ? db
          .prepare(
            'UPDATE OR IGNORE events SET code=?,name=?,venue=?,category=?,date=?,cents=?,seats=? WHERE id=? AND archived=0 AND seats=coalesce(?,seats)',
          )
          .run(...values, id, expectedSeats ?? null)
      : db
          .prepare(
            'INSERT OR IGNORE INTO events(code,name,venue,category,date,cents,seats) VALUES(?,?,?,?,?,?,?)',
          )
          .run(...values)
    if (!result.changes && id && expectedSeats !== undefined && find(id).seats !== expectedSeats)
      fail(409, 'Inventory changed. Close and reopen the editor.')
    if (!result.changes) fail(409, 'Event code already exists')
    return find(id ?? Number(result.lastInsertRowid))
  }
  api.post('/events', admin, (req, res) => {
    res.status(201).json(save(req.body))
  })
  api.put('/events/:id', admin, (req, res) => {
    res.json(save(req.body, String(req.params.id)))
  })
  api.post('/events/:id/add-seats', admin, (req, res) => {
    const id = String(req.params.id)
    const { seats } = z.object({ seats: count }).parse(req.body)
    find(id)
    if (
      !db
        .prepare('UPDATE events SET seats=seats+? WHERE id=? AND archived=0 AND seats+?<=1000000')
        .run(seats, id, seats).changes
    )
      fail(409, 'Capacity limit reached')
    res.json(find(id))
  })
  api.delete('/events/:id', admin, (req, res) => {
    const id = String(req.params.id)
    find(id)
    // Retain the event referenced by cancelled receipts, including its unique code.
    const removed = db
      .prepare(
        'DELETE FROM events WHERE id=? AND archived=0 AND NOT EXISTS (SELECT 1 FROM bookings WHERE eventId=?)',
      )
      .run(id, id)
    if (!removed.changes) {
      const archived = db
        .prepare(
          "UPDATE events SET archived=1 WHERE id=? AND archived=0 AND NOT EXISTS (SELECT 1 FROM bookings WHERE eventId=? AND status='confirmed')",
        )
        .run(id, id)
      if (!archived.changes) fail(409, 'Cannot remove an event with confirmed tickets.')
    }
    res.status(204).json(null)
  })
  return save
}
