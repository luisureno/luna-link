export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextRequest } from 'next/server'
import { requireUser, serviceClient, type ApiUser } from '@/lib/api-auth'
import { findAddress, townAt, type Town } from '@/lib/geocode'
import { bestOrder, miles, minutesOf } from '@/lib/route'
import { byRoute } from '@/lib/stops'
import { isOut, unitsAtJob, type Spot, type Unit } from '@/lib/units'
import type { AssignmentStatus } from '@/types'

/** An address found farther than this from the yard is a street with the same name somewhere else. */
const TOO_FAR = 150
/** Addresses looked up at the same time. */
const AT_ONCE = 5
const MAX_STOPS = 100

interface Row {
  id: string
  status: AssignmentStatus
  route_order: number | null
  dispatches: {
    id: string
    client_id: string | null
    client_name: string | null
    job_site_address: string | null
    scheduled_date: string
    scheduled_time: string | null
    created_at: string
    lat: number | null
    lng: number | null
    spot_address: string | null
    clients: { name: string; address: string | null } | null
  }
}

const isDay = (day: unknown): day is string => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
const addressOf = (job: Row['dispatches']) => (job.job_site_address ?? job.clients?.address ?? '').trim()
const problem = (error: string, status: number) => Response.json({ error }, { status })

/** This person's own stops on one day. Null when they did not load. */
async function loadStops(admin: ReturnType<typeof serviceClient>, user: ApiUser, day: string): Promise<Row[] | null> {
  const { data, error } = await admin.from('dispatch_assignments')
    .select('id, status, route_order, dispatches!inner(id, client_id, client_name, job_site_address, scheduled_date, scheduled_time, created_at, lat, lng, spot_address, clients(name, address))')
    .eq('driver_id', user.id).eq('dispatches.company_id', user.company_id).eq('dispatches.scheduled_date', day).in('dispatches.status', ['pending', 'active'])
    .limit(MAX_STOPS)
  return error ? null : (data as unknown as Row[]).sort((a, b) => byRoute({ ...a.dispatches, route_order: a.route_order }, { ...b.dispatches, route_order: b.route_order }))
}

/** Finds every stop on the map, then puts the ones still to do in the best order. */
export async function POST(request: NextRequest) {
  const auth = await requireUser()
  if (auth.response) return auth.response
  const { user } = auth
  const body = await request.json().catch(() => null)
  const now = Number(body?.now)
  if (!isDay(body?.day) || !Number.isInteger(now) || now < 0 || now > 1439) return problem('bad_request', 400)

  const admin = serviceClient()
  const [company, rows, unitRows] = await Promise.all([
    admin.from('companies').select('yard_lat, yard_lng').eq('id', user.company_id).single(),
    loadStops(admin, user, body.day),
    admin.from('units').select('*').eq('company_id', user.company_id).eq('is_active', true).not('lat', 'is', null).not('out_since', 'is', null).limit(1000),
  ])
  if (company.error || !rows || unitRows.error) return problem('failed', 500)
  if (company.data.yard_lat === null) return problem('no_yard', 409)
  const yard: Spot = { lat: company.data.yard_lat, lng: company.data.yard_lng }
  const units = (unitRows.data as Unit[]).filter(isOut)

  let town: Promise<Town | null> | null = null
  async function findSpot(job: Row['dispatches']): Promise<Spot | null> {
    const address = addressOf(job)
    if (job.lat !== null && job.lng !== null && (job.spot_address ?? '') === address) return { lat: job.lat, lng: job.lng }
    if (!address) return null

    // A driver stood next to these units, so nothing is more exact
    const same = (a: string | null) => (a ?? '').trim().toLowerCase() === address.toLowerCase()
    const unit = unitsAtJob(units, { clientId: job.client_id, customer: job.clients?.name ?? job.client_name, address }).find(u => same(u.address))
    if (unit) return { lat: unit.lat!, lng: unit.lng! }

    const { data: before } = await admin.from('dispatches').select('lat, lng').eq('company_id', user.company_id).eq('spot_address', address).not('lat', 'is', null)
      .order('spot_by_hand', { ascending: false }).order('created_at', { ascending: false }).limit(1)
    if (before?.[0]) return { lat: before[0].lat, lng: before[0].lng }

    // Without a town, the finder picks any street in the country with that name
    town ??= townAt(yard)
    const near = await town
    const full = address.includes(',') || /\b\d{5}(-\d{4})?$/.test(address)
    const tries = full
      ? [address, near && `${address}, ${near.state}`]
      : [near?.city && `${address}, ${near.city}, ${near.state}`, address]
    for (const text of tries) {
      const spot = text ? await findAddress(text) : null
      if (spot && miles(yard, spot) <= TOO_FAR) return spot
    }
    return null
  }

  const spots = new Map<string, Spot>()
  for (let i = 0; i < rows.length; i += AT_ONCE) {
    await Promise.all(rows.slice(i, i + AT_ONCE).map(async ({ dispatches: job }) => {
      const spot = await findSpot(job)
      if (!spot) return
      spots.set(job.id, spot)
      if (spot.lat === job.lat && spot.lng === job.lng) return
      await admin.from('dispatches').update({ ...spot, spot_address: addressOf(job), spot_by_hand: false }).eq('id', job.id).eq('company_id', user.company_id)
    }))
  }

  const done = rows.filter(row => row.status === 'completed')
  const left = rows.filter(row => row.status !== 'completed')
  const placed = left.filter(row => spots.has(row.dispatches.id))
  // Part way through the day, go on from the last stop. Otherwise from the yard.
  const last = done.filter(row => row.route_order !== null && spots.has(row.dispatches.id)).at(-1)
  const best = bestOrder(
    last ? spots.get(last.dispatches.id)! : yard,
    placed.map(row => ({ ...spots.get(row.dispatches.id)!, id: row.id, arriveBy: minutesOf(row.dispatches.scheduled_time) })),
    yard, now,
  ).map(stop => stop.id)
  const order = [...done.map(row => row.id), ...best, ...left.filter(row => !best.includes(row.id)).map(row => row.id)]

  const saved = await Promise.all(order.map((id, i) => admin.from('dispatch_assignments').update({ route_order: i + 1 }).eq('id', id)))
  if (saved.some(result => result.error)) return problem('failed', 500)
  return Response.json({ planned: best.length, missing: left.length - best.length })
}

/** Puts a stop's pin where the person tapped. */
export async function PUT(request: NextRequest) {
  const auth = await requireUser()
  if (auth.response) return auth.response
  const { user } = auth
  const body = await request.json().catch(() => null)
  const { lat, lng } = body ?? {}
  if (typeof body?.job !== 'string' || typeof lat !== 'number' || typeof lng !== 'number' || Math.abs(lat) > 90 || Math.abs(lng) > 180) return problem('bad_request', 400)

  const admin = serviceClient()
  const { data } = await admin.from('dispatch_assignments')
    .select('id, dispatches!inner(id, job_site_address, clients(address))').eq('driver_id', user.id).eq('dispatch_id', body.job).eq('dispatches.company_id', user.company_id).limit(1)
  const job = (data?.[0] as unknown as Row | undefined)?.dispatches
  if (!job) return problem('not_found', 404)
  const { error } = await admin.from('dispatches').update({ lat, lng, spot_address: addressOf(job), spot_by_hand: true }).eq('id', job.id).eq('company_id', user.company_id)
  return error ? problem('failed', 500) : Response.json({ ok: true })
}

/** Goes back to the order by time. */
export async function DELETE(request: NextRequest) {
  const auth = await requireUser()
  if (auth.response) return auth.response
  const day = request.nextUrl.searchParams.get('day')
  if (!isDay(day)) return problem('bad_request', 400)

  const admin = serviceClient()
  const rows = await loadStops(admin, auth.user, day)
  if (!rows) return problem('failed', 500)
  const { error } = await admin.from('dispatch_assignments').update({ route_order: null }).in('id', rows.map(row => row.id))
  return error ? problem('failed', 500) : Response.json({ ok: true })
}
