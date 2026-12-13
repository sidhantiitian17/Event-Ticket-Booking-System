import { seedEvents } from './seed.ts'
import { createApp } from './app.ts'
import { existsSync } from 'node:fs'
const dbPath = process.env.DB_PATH || 'encore.db'
const seed = process.env.DEMO === '1' && !existsSync(dbPath)
const { app, save } = createApp({
  dbPath,
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
})
if (seed) seedEvents(save)
app.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1')
