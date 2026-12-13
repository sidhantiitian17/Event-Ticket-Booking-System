declare const __INDIA_PLACES__: [string, number, number][]

// Local approximation for short distances. Ask the user to confirm the suggestion.
export function nearestCity({ latitude, longitude }: GeolocationCoordinates) {
  const kmPerDegree = 111.2
  const longitudeScale = Math.cos((latitude * Math.PI) / 180)
  let bestKm = 30
  let closest = ''
  for (const [name, lat, lng] of __INDIA_PLACES__) {
    const km = kmPerDegree * Math.hypot(lat - latitude, (lng - longitude) * longitudeScale)
    if (km < bestKm) {
      closest = name
      bestKm = km
    }
  }
  return closest.normalize('NFD').replace(/\p{M}/gu, '')
}
