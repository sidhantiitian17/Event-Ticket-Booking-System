import { bookings } from './bookings.ts'
import { catalog, fail } from './catalog.ts'
import express from 'express'
import { googleIdentity } from './google.ts'
import { DatabaseSync } from 'node:sqlite'
import { authentication } from './auth.ts'
import { z } from 'zod'

type Config = {
  googleClientId?: string
  verifyGoogle?: typeof googleIdentity
  persist?: () => Promise<void>
  dbPath: string
  adminEmail?: string
  adminPassword?: string
  now?: () => number
}
export function createApp({
  googleClientId = process.env.GOOGLE_CLIENT_ID,
  verifyGoogle = googleIdentity,
  persist,
  dbPath,
  adminEmail,
  adminPassword,
  now = Date.now,
}: Config) {
  const db = new DatabaseSync(dbPath)
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
`)
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '12kb' }))
  const api = express.Router()
  app.use('/api', api)
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    // Each cloud request owns a private SQLite file. Never acknowledge an uncommitted snapshot.
    if (persist && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const send = res.json.bind(res)
      res.json = (body) => {
        if (res.statusCode >= 400) return send(body)
        void persist().then(
          () => send(body),
          (error) => {
            const conflict =
              error?.name === 'BlobPreconditionFailedError' || error?.status === 409
            res.status(conflict ? 409 : 503)
            send({
              error: conflict
                ? 'Inventory changed. Refresh before retrying.'
                : 'Storage unavailable. Please retry.',
            })
          },
        )
        return res
      }
    }
    next()
  })
  const admin = authentication(db, api, {
    adminEmail,
    adminPassword,
    googleClientId,
    verifyGoogle,
    now,
  })
  const save = catalog(db, api, admin, now)
  bookings(db, api, now)
  api.use((_req, _res) => fail(404, 'Not found'))
  const errors: express.ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof z.ZodError) {
      const issue = err.issues[0]
      res.status(400).json({ error: issue.path.join('.') + ' ' + issue.message })
      return
    }
    if ((err.status >= 400 && err.status < 500) || err.status === 503) {
      res.status(err.status).json({ error: err.type ? 'Invalid request body' : err.message })
      return
    }
    console.error(err)
    res.status(500).json({ error: 'Unexpected server error' })
  }
  app.use(errors)
  app.use(express.static('dist'))
  return { app, save, close: () => db.close() }
}
