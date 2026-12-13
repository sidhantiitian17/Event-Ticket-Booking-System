import { bookings } from './bookings.ts'
import { catalog, fail } from './catalog.ts'
import express from 'express'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto'
import { z } from 'zod'

type Config = {
  persist?: () => Promise<void>
  dbPath: string
  adminEmail?: string
  adminPassword?: string
  now?: () => number
}
type Account = { id: number; email: string; role: string; password: string }
const emailSchema = z.string().trim().toLowerCase().email().max(254)
const credentials = z.object({ email: emailSchema, password: z.string().min(8).max(128) })
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
function passwordHash(password: string, salt = randomBytes(16).toString('hex')) {
  return salt + ':' + scryptSync(password, salt, 64).toString('hex')
}
export function createApp({
  persist,
  dbPath,
  adminEmail,
  adminPassword,
  now = Date.now,
}: Config) {
  const db = new DatabaseSync(dbPath)
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,password TEXT,role TEXT);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,userId INTEGER REFERENCES users,expires INTEGER);`)
  if (
    adminEmail &&
    adminPassword &&
    !db.prepare('SELECT 1 FROM users WHERE email=?').get(adminEmail.trim().toLowerCase())
  ) {
    const admin = credentials.parse({ email: adminEmail, password: adminPassword })
    db.prepare("INSERT OR IGNORE INTO users(email,password,role) VALUES (?,?,'admin')").run(
      admin.email,
      passwordHash(admin.password),
    )
  }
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
  api.post(['/auth/register', '/auth/login'], (req, res) => {
    const registering = req.path.endsWith('register')
    const { email, password } = credentials.parse(req.body)
    if (registering) {
      const result = db
        .prepare("INSERT OR IGNORE INTO users(email,password,role) VALUES (?,?,'user')")
        .run(email, passwordHash(password))
      if (!result.changes) fail(409, 'Email already registered')
    }
    const account = db.prepare('SELECT * FROM users WHERE email=?').get(email) as
      Account | undefined
    if (
      !account ||
      !timingSafeEqual(
        Buffer.from(account.password),
        Buffer.from(passwordHash(password, account.password.split(':')[0])),
      )
    )
      fail(401, 'Invalid credentials')
    const token = randomBytes(32).toString('hex')
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(
      digest(token),
      account.id,
      now() + 86400000,
    )
    res.status(registering ? 201 : 200).json({ token, role: account.role, email })
  })
  api.use((req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
    const user =
      token &&
      db
        .prepare(
          'SELECT id,role FROM users JOIN sessions ON users.id=sessions.userId WHERE hash=? AND expires>?',
        )
        .get(digest(token), now())
    if (!user) fail(401, 'Sign in again to continue')
    res.locals.user = user
    next()
  })
  const admin: express.RequestHandler = (_req, res, next) => {
    if (res.locals.user.role !== 'admin') fail(403, 'Admin access required')
    next()
  }
  const save = catalog(db, api, admin, now)
  bookings(db, api, now)
  api.use((_req, _res) => fail(404, 'Not found'))
  const errors: express.ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof z.ZodError) {
      const issue = err.issues[0]
      res.status(400).json({ error: issue.path.join('.') + ' ' + issue.message })
      return
    }
    if (err.status >= 400 && err.status < 500) {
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
