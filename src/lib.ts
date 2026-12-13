export type Session = {
  discoveryCity?: string | null
  name?: string | null
  city?: string | null
  email: string
  role: string
  token: string
}
export type Show = {
  id: number
  name: string
  code: string
  category: string
  venue: string
  seats: number
  date: string
  price: number
}
export type Receipt = Omit<Show, 'price' | 'seats'> & {
  status: string
  tickets: number
  totalPrice: number
  bookedAt: string
  eventId: number
}
export const money = (value: number) =>
  value.toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 })
export const when = (date: string) =>
  new Date(date).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }) + ' IST'
export const started = (date: string) => Date.parse(date) <= Date.now()
export const categories = ['Music', 'Theatre', 'Sports', 'Conference']
const photos = [
  '1470229722913-7c0e2dbbafd3',
  '1503095396549-807759245b35',
  '1547347298-4074fc3086f0',
  '1540575467063-178a50c2df87',
  '1501386761578-eac5c94b800a',
  '1501612780327-45045538702b',
]
export function photo(show: Show) {
  const index =
    show.code === 'LIVE-05' ? 4 : show.code === 'LIVE-06' ? 5 : categories.indexOf(show.category)
  return '/' + photos[Math.max(index, 0)] + '.jpg'
}
export async function request<T>(
  path: string,
  body?: unknown,
  method = body ? 'POST' : 'GET',
): Promise<T> {
  const token = JSON.parse(sessionStorage.getItem('session') || 'null')?.token
  const response = await fetch('/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  })
  if (response.status === 204) return undefined as T
  const data = await response.json()
  if (!response.ok) {
    if (response.status === 401 && token) {
      sessionStorage.clear()
      location.reload()
    }
    throw Error(data.error)
  }
  return data
}

export function availability(seats: number) {
  return seats === 1 ? '1 seat available' : seats + ' seats available'
}

function venueCity(venue: string) {
  return venue.split(',').at(-1)?.trim() ?? ''
}
export function sameCity(venue: string, city: string) {
  const normalize = (value: string) =>
    value
      .trim()
      .toLowerCase()
      .replace(/^bangalore$/, 'bengaluru')
      .replace(/^new delhi$/, 'delhi')
      .replace(/^gurgaon$/, 'gurugram')
  return normalize(venueCity(venue)) === normalize(city)
}

// The existing event contract stores a single venue string, e.g. "Echo Arena, Pune".
export function suggestedCities(events: Show[]) {
  const options = new Set<string>()
  for (const { venue } of events) {
    if (!venue.includes(',')) continue
    const city = venueCity(venue)
    if (city && city.length <= 80) options.add(city)
    if (options.size === 6) break
  }
  return [...options]
}
