import type { createApp } from './app.ts'
export function seedEvents(save: ReturnType<typeof createApp>['save']) {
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
