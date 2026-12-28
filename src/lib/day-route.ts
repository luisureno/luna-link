import type { createClient } from '@/lib/supabase/client'
import { toDriverStops, type DriverStop } from '@/components/driver/StopList'
import { formatDate, localToday } from '@/lib/format'
import { type Spot, type Unit } from '@/lib/units'

type Supabase = ReturnType<typeof createClient>

export const isLeft = (stop: DriverStop) => stop.assignment_status !== 'completed'

/** One person's stops today, in route order. Null when they did not load. */
export async function loadTodayStops(supabase: Supabase, driverId: string): Promise<DriverStop[] | null> {
  const { data, error } = await supabase.from('dispatch_assignments').select('*, dispatches!inner(*, clients(name, address))')
    .eq('driver_id', driverId).eq('dispatches.scheduled_date', localToday()).in('dispatches.status', ['pending', 'active'])
  return error ? null : toDriverStops(data)
}

/** Routes can be saved. False until migration 025 is run. */
export const canPlan = (stops: DriverStop[]) => stops.length > 0 && stops[0].route_order !== undefined

/** There is an order to work out, and not every stop has its place in it yet. */
export const needsPlan = (stops: DriverStop[]) => {
  const left = stops.filter(isLeft)
  return canPlan(stops) && left.length > 1 && left.some(stop => stop.route_order === null)
}

export const spotOf = (stop: DriverStop): Spot | null => (stop.lat != null && stop.lng != null ? { lat: stop.lat, lng: stop.lng } : null)

/** Finds the best order and saves it. 'no_yard' when the yard is not on the map yet. */
export async function planRoute(): Promise<'ok' | 'no_yard' | 'failed'> {
  const now = new Date()
  try {
    const response = await fetch('/api/route-plan', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day: localToday(), now: now.getHours() * 60 + now.getMinutes() }),
    })
    if (response.ok) return 'ok'
    return (await response.json()).error === 'no_yard' ? 'no_yard' : 'failed'
  } catch {
    return 'failed'
  }
}

/** Both return false when it did not save. */
export async function clearRoute(): Promise<boolean> {
  return fetch(`/api/route-plan?day=${localToday()}`, { method: 'DELETE' }).then(r => r.ok, () => false)
}

export async function moveStop(jobId: string, spot: Spot): Promise<boolean> {
  return fetch('/api/route-plan', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ job: jobId, ...spot }) }).then(r => r.ok, () => false)
}

/** Units in the same place, for the same customer, are one stop. */
export function groupByPlace(units: Unit[]): Unit[][] {
  const places = new Map<string, Unit[]>()
  for (const unit of units) {
    const where = unit.address?.trim().toLowerCase() || (unit.lat !== null ? `${unit.lat.toFixed(4)},${unit.lng!.toFixed(4)}` : unit.id)
    const key = `${unit.client_id ?? unit.customer_name ?? ''}|${where}`
    places.set(key, [...(places.get(key) ?? []), unit])
  }
  return [...places.values()]
}

/** Adds a service stop today for each place these units are. Returns the new job ids, or null when it did not save. */
export async function addServiceStops(supabase: Supabase, me: { id: string; company_id: string }, units: Unit[], word: string): Promise<string[] | null> {
  const today = localToday()
  const { data: jobs, error } = await supabase.from('dispatches').insert(groupByPlace(units).map(here => {
    const [first] = here
    const address = first.address?.trim() || null
    const placed = here.find(unit => unit.lat !== null)
    return {
      company_id: me.company_id,
      dispatcher_id: me.id,
      title: [first.customer_name, word, formatDate(today)].filter(Boolean).join(' · '),
      client_id: first.client_id,
      client_name: first.client_id ? null : first.customer_name,
      job_site_address: address,
      scheduled_date: today,
      job_type: 'service',
      unit_count: here.length,
      status: 'pending',
      lat: placed?.lat ?? null,
      lng: placed?.lng ?? null,
      spot_address: placed ? address ?? '' : null,
    }
  })).select('id')
  if (error || !jobs) return null
  const ids = jobs.map(job => job.id as string)
  const { error: assignError } = await supabase.from('dispatch_assignments').insert(ids.map(dispatch_id => ({ dispatch_id, driver_id: me.id, status: 'assigned' })))
  if (!assignError) return ids
  // Nobody would see these, so take them off the list
  await cancelStops(supabase, ids)
  return null
}

export async function cancelStops(supabase: Supabase, ids: string[]): Promise<boolean> {
  const { data, error } = await supabase.from('dispatches').update({ status: 'cancelled' }).in('id', ids).select('id')
  return !error && data.length === ids.length
}
