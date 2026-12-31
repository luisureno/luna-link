import type { Close } from '@/lib/geocode'
import type { Spot } from '@/lib/units'

/** Where a typed address is, and how close that is. Null when it was not found. */
export async function findSpot(address: string): Promise<{ spot: Spot; close: Close } | null> {
  const found = await fetch('/api/find-spot', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: address.trim() }) })
    .then(response => (response.ok ? response.json() : null)).catch(() => null)
  return found?.spot ? { spot: found.spot, close: found.close ?? 'house' } : null
}
