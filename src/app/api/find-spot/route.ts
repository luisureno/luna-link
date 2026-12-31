export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextRequest } from 'next/server'
import { requireUser, serviceClient } from '@/lib/api-auth'
import { addressFinder, findClose } from '@/lib/geocode'
import { homeOf } from '@/lib/home-spot'
import type { Spot } from '@/lib/units'

const MAX_UNITS = 50
/** Addresses looked up at the same time. */
const AT_ONCE = 5

const problem = (error: string, status: number) => Response.json({ error }, { status })
const key = (address: string | null) => (address ?? '').trim().toLowerCase()

/**
 * { units: [ids] } puts units that only have a typed address on the map, and answers with the ones it found.
 * { address } only answers where that address is, and how close that is: the house, its street or its town.
 */
export async function POST(request: NextRequest) {
  const auth = await requireUser()
  if (auth.response) return auth.response
  const companyId = auth.user.company_id
  const body = await request.json().catch(() => null)
  const admin = serviceClient()

  if (typeof body?.address === 'string' && body.address.trim()) {
    return Response.json(await findClose(body.address.trim(), await homeOf(admin, companyId)) ?? { spot: null })
  }

  const ids: unknown = body?.units
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_UNITS || !ids.every(id => typeof id === 'string')) return problem('bad_request', 400)
  const [missing, placed, home] = await Promise.all([
    admin.from('units').select('id, address').eq('company_id', companyId).in('id', ids).is('lat', null).not('out_since', 'is', null).not('address', 'is', null),
    admin.from('units').select('address, lat, lng').eq('company_id', companyId).not('lat', 'is', null).not('address', 'is', null).limit(1000),
    homeOf(admin, companyId),
  ])
  if (missing.error || placed.error) return problem('failed', 500)

  const find = addressFinder(home)
  const known = new Map<string, Spot>(placed.data.map(unit => [key(unit.address), { lat: unit.lat, lng: unit.lng }]))
  // Units at the same address are looked up once
  const addresses = [...new Map(missing.data.map(unit => [key(unit.address), unit.address!.trim()])).entries()].filter(([, address]) => address)
  const spots: Record<string, Spot> = {}
  for (let i = 0; i < addresses.length; i += AT_ONCE) {
    await Promise.all(addresses.slice(i, i + AT_ONCE).map(async ([same, address]) => {
      const spot = known.get(same) ?? await find(address)
      if (!spot) return
      await Promise.all(missing.data.filter(unit => key(unit.address) === same).map(async unit => {
        // Only if nobody moved it or pinned it in the meantime
        const { data } = await admin.from('units').update({ lat: spot.lat, lng: spot.lng }).eq('id', unit.id).eq('company_id', companyId).eq('address', unit.address).is('lat', null).select('id')
        if (data?.length) spots[unit.id] = spot
      }))
    }))
  }
  return Response.json({ spots })
}
