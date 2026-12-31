export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextRequest } from 'next/server'
import { requireUser, serviceClient } from '@/lib/api-auth'
import { townName } from '@/lib/address'
import { townAt } from '@/lib/geocode'

const MAX_UNITS = 50
/** Spots looked up at the same time. */
const AT_ONCE = 5
/** Towns do not move, so each spot is only asked for once while this server runs. */
const known = new Map<string, string>()

/** { units: [ids] } answers with the town each unit's pin is in. Only the spot is sent out, never a name. */
export async function POST(request: NextRequest) {
  const auth = await requireUser()
  if (auth.response) return auth.response
  const ids: unknown = (await request.json().catch(() => null))?.units
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_UNITS || !ids.every(id => typeof id === 'string')) return Response.json({ error: 'bad_request' }, { status: 400 })

  const { data, error } = await serviceClient().from('units').select('id, lat, lng').eq('company_id', auth.user.company_id).in('id', ids).not('lat', 'is', null)
  if (error) return Response.json({ error: 'failed' }, { status: 500 })

  // About 100 yards, so units dropped together are one question
  const keyOf = (unit: { lat: number; lng: number }) => `${unit.lat.toFixed(3)},${unit.lng.toFixed(3)}`
  const missing = [...new Set(data.map(keyOf))].filter(key => !known.has(key))
  if (known.size > 5000) known.clear()
  for (let i = 0; i < missing.length; i += AT_ONCE) {
    await Promise.all(missing.slice(i, i + AT_ONCE).map(async key => {
      const [lat, lng] = key.split(',').map(Number)
      const town = await townAt({ lat, lng })
      // No answer is tried again next time. Outside any town is an answer.
      if (town) known.set(key, town.city ? townName(town.city, town.state) : '')
    }))
  }
  return Response.json({ towns: Object.fromEntries(data.flatMap(unit => (known.has(keyOf(unit)) ? [[unit.id, known.get(keyOf(unit))]] : []))) })
}
