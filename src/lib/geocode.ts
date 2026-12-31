import { splitAddress } from '@/lib/address'
import { streetSpot } from '@/lib/address-ideas'
import { miles } from '@/lib/route'
import type { Spot } from '@/lib/units'

// The US Census Bureau's address finder. Free, no key, and only for US addresses.
// Only the address is sent: never a name or anything else about the customer.
const FINDER = 'https://geocoding.geo.census.gov/geocoder'

async function ask(path: string, params: Record<string, string>): Promise<any> {
  try {
    const query = new URLSearchParams({ benchmark: 'Public_AR_Current', format: 'json', ...params })
    const response = await fetch(`${FINDER}/${path}?${query}`, { signal: AbortSignal.timeout(8000), cache: 'no-store' })
    return response.ok ? (await response.json()).result : null
  } catch {
    return null
  }
}

/** Where an address is. Null when it is not found. */
export async function findAddress(address: string): Promise<Spot | null> {
  const match = (await ask('locations/onelineaddress', { address: address.slice(0, 200) }))?.addressMatches?.[0]
  const { x, y } = match?.coordinates ?? {}
  return typeof x === 'number' && typeof y === 'number' ? { lat: y, lng: x } : null
}

export interface Town {
  city: string | null
  state: string
}

/** The town a spot is in. */
export async function townAt(spot: Spot): Promise<Town | null> {
  const found = (await ask('geographies/coordinates', {
    x: String(spot.lng), y: String(spot.lat), vintage: 'Current_Current', layers: 'Incorporated Places,Census Designated Places,States',
  }))?.geographies
  const state = found?.States?.[0]?.STUSAB
  if (!state) return null
  return { city: (found['Incorporated Places']?.[0] ?? found['Census Designated Places']?.[0])?.BASENAME ?? null, state }
}

/** An address found farther than this from the business is a street with the same name somewhere else. */
const TOO_FAR = 150

/** Finds addresses close to the business. Without a place to start from, only addresses with a city or ZIP code can be found. */
export function addressFinder(home: Spot | null): (address: string) => Promise<Spot | null> {
  let town: Promise<Town | null> | null = null
  return async address => {
    // Without a town, the finder picks any street in the country with that name
    const full = address.includes(',') || /\b\d{5}(-\d{4})?$/.test(address)
    if (!home) return full ? findAddress(address) : null
    town ??= townAt(home)
    const near = await town
    const tries = full
      ? [address, near && `${address}, ${near.state}`]
      : [near?.city && `${address}, ${near.city}, ${near.state}`, address]
    for (const text of tries) {
      const spot = text ? await findAddress(text) : null
      if (spot && miles(home, spot) <= TOO_FAR) return spot
    }
    return null
  }
}

/** How close an answer is: the house itself, only its street, or only its town. */
export type Close = 'house' | 'street' | 'town'

// OpenStreetMap's finder knows many new streets the Census does not. It allows one question a second.
const SECOND_FINDER = 'https://nominatim.openstreetmap.org/search'
let line: Promise<unknown> = Promise.resolve()

async function askSecond(text: string): Promise<{ spot: Spot; close: Close } | null> {
  const turn = line.then(async () => {
    try {
      const query = new URLSearchParams({ format: 'jsonv2', addressdetails: '1', limit: '1', countrycodes: 'us', q: text })
      const response = await fetch(`${SECOND_FINDER}?${query}`, { headers: { 'User-Agent': 'address-finder/1.0' }, signal: AbortSignal.timeout(8000), cache: 'no-store' })
      return response.ok ? (await response.json())[0] ?? null : null
    } catch {
      return null
    }
  })
  line = turn.then(() => new Promise(resolve => setTimeout(resolve, 1100)))
  const match = await turn
  const spot = { lat: Number(match?.lat), lng: Number(match?.lon) }
  if (!match || !Number.isFinite(spot.lat) || !Number.isFinite(spot.lng)) return null
  if (match.address?.house_number) return { spot, close: 'house' }
  // Their scale: 26 and up is a street or smaller, 13 to 25 is a town or part of one
  if (match.place_rank >= 26 && match.address?.road) return { spot, close: 'street' }
  return match.place_rank >= 13 && match.place_rank < 26 ? { spot, close: 'town' } : null
}

/** For an address someone is typing now: the house, or else the closest place to start tapping from. */
export async function findClose(address: string, home: Spot | null): Promise<{ spot: Spot; close: Close } | null> {
  const { street, city, state } = splitAddress(address.slice(0, 200))
  // They said which town, so it can be any distance from the business
  const house = await (city && state ? findAddress(address) : addressFinder(home)(address))
  if (house) return { spot: house, close: 'house' }
  if (!city) return null
  const town = [city, state].filter(Boolean).join(', ')
  const second = street ? await askSecond(address.slice(0, 200)) : null
  if (second && second.close !== 'town') return second
  // The list people pick from while typing knows some streets the others do not
  const middle = second ?? await askSecond(town)
  const listed = street ? await streetSpot(street, city, state, middle?.spot ?? null) : null
  if (listed) return { spot: listed, close: 'street' }
  return middle
}
