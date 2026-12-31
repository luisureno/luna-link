import { STATES, townName } from '@/lib/address'
import { townAt } from '@/lib/geocode'
import { miles } from '@/lib/route'
import type { Spot } from '@/lib/units'

// Photon: OpenStreetMap's streets, made for looking up while someone types. Free, no key. Only the typed text and a rough area are sent.
const PHOTON = 'https://photon.komoot.io/api/'
/** Degrees around the business to look in first, about 100 miles. */
const AREA = 1.5
/** Matches looked at closer. The same street often comes many times, once for each block. */
const MOST = 12
/** Streets with no city that get it looked up, and how long that may take. Someone is typing, so without it the state alone will do. */
const LOOK_UP = 3
const LOOK_UP_FOR = 1200

/** "1700 W Wash" is 1700 and "W Wash". The number is null until one is typed. */
export function splitNumber(text: string): { number: string | null; street: string } {
  const match = text.trim().match(/^(\d+[A-Za-z]?(?:-\d+)?)\s+(.*)$/)
  return match ? { number: match[1], street: match[2].trim() } : { number: null, street: text.trim() }
}

const SHORT: Record<string, string> = {
  n: 'north', s: 'south', e: 'east', w: 'west', ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest',
  rd: 'road', ln: 'lane', blvd: 'boulevard', pkwy: 'parkway', hwy: 'highway', ct: 'court', pl: 'place', cir: 'circle', trl: 'trail', ter: 'terrace', sq: 'square',
}
const DIRECTION = /^(north|south|east|west|northeast|northwest|southeast|southwest)$/
/** "W Main Rd." is west, main, road: the way the map writes it. */
const words = (text: string) => text.toLowerCase().replace(/[.,#]/g, ' ').split(/\s+/).filter(Boolean).map(word => SHORT[word] ?? word)

/** 0 when the street starts with what was typed, 1 when it only has those words somewhere, 2 for a likely typo, 3 for something else. */
function fit(address: string, typed: string[]): number {
  const name = words(address.split(',')[0])
  const starts = (from: string[]) => typed.every((word, i) => from[i]?.startsWith(word))
  if (starts(name) || (DIRECTION.test(name[0]) && starts(name.slice(1)))) return 0
  if (typed.every(word => name.some(part => part.startsWith(word)))) return 1
  const main = typed.find(word => !DIRECTION.test(word))
  return main && name.some(part => part.slice(0, 3) === main.slice(0, 3)) ? 2 : 3
}

interface Street {
  name: string
  /** Null for a street the map has no city for. Never its county: people do not put that on an address. */
  city: string | null
  state: string
  spot: Spot | null
}

async function streets(text: string, home: Spot | null, nearby: boolean): Promise<Street[]> {
  try {
    const query = new URLSearchParams({ q: text, limit: '40', lang: 'en', layer: 'street' })
    if (home) {
      // Rounded to about 7 miles, so nobody learns where the yard is
      const lat = Math.round(home.lat * 10) / 10
      const lng = Math.round(home.lng * 10) / 10
      query.set('lat', String(lat))
      query.set('lon', String(lng))
      if (nearby) query.set('bbox', [lng - AREA, lat - AREA, lng + AREA, lat + AREA].map(n => n.toFixed(1)).join(','))
    }
    const response = await fetch(`${PHOTON}?${query}`, { headers: { 'User-Agent': 'address-finder/1.0' }, signal: AbortSignal.timeout(5000), cache: 'no-store' })
    if (!response.ok) return []
    const found: any[] = (await response.json()).features ?? []
    return found.flatMap(({ properties: p, geometry }) => {
      const state = STATES[p?.state]
      const city = p?.city ?? p?.town ?? p?.village ?? null
      const [lng, lat] = geometry?.coordinates ?? []
      const spot = typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : null
      return p?.countrycode === 'US' && p.name && state && (city || spot) ? [{ name: p.name, city, state, spot }] : []
    })
  } catch {
    return []
  }
}

/** Miles from the middle of a town that a street with no city can still be part of it. */
const IN_TOWN = 12

/** Where a street is, by its whole name and town. Null when the map does not have it. */
export async function streetSpot(street: string, city: string, state: string, town: Spot | null): Promise<Spot | null> {
  const same = (a: string, b: string) => words(a).join(' ') === words(b).join(' ')
  const name = splitNumber(street).street
  const short = townName(city, state)
  const found = await streets(`${words(name).join(' ')}, ${short}`, null, false)
  const named = found.filter(other => other.spot && same(other.name, name) && (!short.includes(', ') || short.endsWith(`, ${other.state}`)))
  return (named.find(other => other.city && same(other.city, city))
    ?? named.find(other => !other.city && town && miles(town, other.spot!) <= IN_TOWN))?.spot ?? null
}

async function cityOf(spot: Spot): Promise<string | null> {
  const late = new Promise<null>(resolve => setTimeout(resolve, LOOK_UP_FOR, null))
  return (await Promise.race([townAt(spot), late]))?.city ?? null
}

/** Whole addresses that could be what someone is typing, closest to the business first. The house number stays the one they typed. */
export async function streetIdeas(typed: string, town: string, home: Spot | null): Promise<string[]> {
  const { number, street } = splitNumber(typed)
  if (street.replace(/[^\p{L}\d]/gu, '').length < 3) return []
  const typedWords = words(street)
  // Whole words find more: "W" alone matches almost nothing
  const text = typedWords.join(' ')
  // The town may be left over from another address, so look around the business too
  const [there, near] = await Promise.all([
    town ? streets(`${text}, ${town}`, home, false) : [],
    home || !town ? streets(text, home, !!home) : [],
  ])
  let found = [...there, ...near]
  if (found.length === 0 && home) found = await streets(text, home, false)
  const ranked = found.map(street => ({ ...street, fit: fit(street.name, typedWords) })).sort((a, b) => a.fit - b.fit)
  // Typo guesses only when nothing really matches
  const best = ranked.filter(idea => idea.fit < (ranked.some(other => other.fit < 2) ? 2 : 3))
  const seen = new Set<string>()
  const once = best.filter(({ name, city, state }) => { const key = `${name}|${city}|${state}`; return !seen.has(key) && !!seen.add(key) })
  const shown = once.slice(0, MOST)
  const unknown = shown.filter(street => !street.city).slice(0, LOOK_UP)
  const lines = await Promise.all(shown.map(async street => {
    const city = street.city ?? (unknown.includes(street) ? await cityOf(street.spot!) : null)
    return [number ? `${number} ${street.name}` : street.name, city, street.state].filter(Boolean).join(', ')
  }))
  return [...new Set(lines)]
}
