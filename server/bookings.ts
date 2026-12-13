import type { DatabaseSync } from 'node:sqlite'
import type { Router } from 'express'
import { z } from 'zod'
import { fail, eventInput } from './catalog.ts'

export function bookings(db: DatabaseSync, api: Router, now: () => number) {
  db.exec(`CREATE TABLE IF NOT EXISTS bookings(
 id INTEGER PRIMARY KEY,userId INTEGER NOT NULL REFERENCES users,eventId INTEGER NOT NULL REFERENCES events,
 tickets INTEGER CHECK(tickets>0),total INTEGER,bookedAt TEXT,status TEXT DEFAULT 'confirmed');
 CREATE INDEX IF NOT EXISTS history ON bookings(userId,id);`)
  // Acquire the writer lock before reading stock or status. No await inside this transaction.
  function atomic<T>(work: () => T) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const value = work()
      db.exec('COMMIT')
      return value
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  const summary = `SELECT b.id,b.eventId,b.tickets,b.total/100.0 totalPrice,b.bookedAt,b.status,
 e.code,e.name,e.venue,e.category,e.date FROM bookings b JOIN events e ON e.id=b.eventId`
  const receipt = db.prepare(summary + ' WHERE b.id=?')
  api.get('/bookings/me', (_req, res) => {
    res.json(db.prepare(summary + ' WHERE b.userId=? ORDER BY b.id DESC').all(res.locals.user.id))
  })
  api.post('/events/:id/book', (req, res) => {
    const { tickets, expectedPrice } = z
      .object({
        expectedPrice: eventInput.shape.price.optional(),
        tickets: z.int().positive({ error: 'Choose at least one ticket' }),
      })
      .parse(req.body)
    const booked = atomic(() => {
      const event = db
        .prepare('SELECT * FROM events WHERE id=? AND archived=0')
        .get(req.params.id)
      if (!event) fail(404, 'Event not found')
      const timestamp = new Date(now()).toISOString()
      if (String(event.date) <= timestamp) fail(409, 'Event has started')
      if (tickets > Number(event.seats)) fail(409, 'Not enough seats remaining')
      // Check the displayed unit price under the same lock as seat allocation.
      if (expectedPrice !== undefined && Math.round(expectedPrice * 100) !== event.cents)
        fail(409, 'Ticket price changed. Review the new total.')
      db.prepare('UPDATE events SET seats=seats-? WHERE id=?').run(tickets, event.id)
      const entry = db
        .prepare('INSERT INTO bookings(userId,eventId,tickets,total,bookedAt) VALUES(?,?,?,?,?)')
        .run(res.locals.user.id, event.id, tickets, Number(event.cents) * tickets, timestamp)
      return receipt.get(entry.lastInsertRowid)
    })
    res.status(201).json(booked)
  })
  api.post('/bookings/:id/cancel', (req, res) => {
    res.json(
      atomic(() => {
        const booking = db.prepare('SELECT * FROM bookings WHERE id=?').get(req.params.id)
        if (!booking) fail(404, 'Booking not found')
        if (booking.userId !== res.locals.user.id) fail(403, 'Only the buyer can cancel')
        if (booking.status !== 'confirmed') fail(409, 'Already cancelled')
        const event = receipt.get(req.params.id)!
        if (String(event.date) <= new Date(now()).toISOString()) fail(409, 'Event has started')
        db.prepare("UPDATE bookings SET status='cancelled' WHERE id=?").run(booking.id)
        db.prepare('UPDATE events SET seats=seats+? WHERE id=?').run(
          booking.tickets,
          booking.eventId,
        )
        return receipt.get(booking.id)
      }),
    )
  })
}
