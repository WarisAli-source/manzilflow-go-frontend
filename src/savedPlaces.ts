export type SavedPlace = { label: string; address: string; lat: number; lng: number }

const key = (phone: string) => `manzilgo.places.${phone}`

export function loadPlaces(phone: string): SavedPlace[] {
  try { const raw = localStorage.getItem(key(phone)); return raw ? (JSON.parse(raw) as SavedPlace[]) : [] } catch { return [] }
}

export function savePlaces(phone: string, places: SavedPlace[]) {
  try { localStorage.setItem(key(phone), JSON.stringify(places)) } catch { /* storage unavailable */ }
}
