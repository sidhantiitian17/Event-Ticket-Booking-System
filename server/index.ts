import { createApp } from './app.ts'
import { existsSync } from 'node:fs'
const dbPath = process.env.DB_PATH || 'encore.db'
const seed = process.env.DEMO === '1' && !existsSync(dbPath)
const { app, save } = createApp({
  dbPath,
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
})
if (seed) {
  const lineup = [
    ['Afterglow', 'NESCO, Mumbai', 'Music', 1499, 82],
    ['Centre Stage', 'Prithvi Theatre, Mumbai', 'Theatre', 650, 19],
    ['City Cup', 'Indoor Stadium, Bengaluru', 'Sports', 499, 140],
    ['Future Forms', 'India Habitat Centre, Delhi', 'Conference', 1999, 0],
    ['Electric Bloom', 'Echo Arena, Pune', 'Music', 899, 54],
    ['Night Shift', 'Royal Opera House, Mumbai', 'Theatre', 750, 25],
  ] as const
  lineup.forEach(([name, venue, category, price, seats], i) => {
    const date = new Date(Date.now() + (5 + 3 * i) * 86400000)
    date.setUTCHours(14, 0, 0, 0)
    save({
      name,
      venue,
      category,
      price,
      seats,
      code: 'LIVE-0' + (i + 1),
      date: date.toISOString(),
    })
  })
}
app.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1')
