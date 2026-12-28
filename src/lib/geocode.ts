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
