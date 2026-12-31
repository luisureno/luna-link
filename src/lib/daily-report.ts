import type { createClient } from '@/lib/supabase/client'
import { localToday } from '@/lib/format'
import { PHOTO_COLUMNS, photoLinks, type ServicePhoto } from '@/lib/photos'
import { byTime } from '@/lib/stops'
import { isMissingTable } from '@/lib/trucks'
import type { UnitAction } from '@/lib/units'
import type { AssignmentStatus, Dispatch } from '@/types'

type Supabase = ReturnType<typeof createClient>

export type ReportJob = Dispatch & {
  clients: { name: string } | null
  dispatch_assignments: { status: AssignmentStatus; users: { full_name: string } | null }[]
}

interface UnitEvent {
  id: number
  unit_id: string
  batch: string
  action: UnitAction | 'added'
  dispatch_id: string | null
  customer_name: string | null
  address: string | null
  created_at: string
  users: { full_name: string } | null
  units: { number: string } | null
}

/** Units that had the same thing done to them with one tap. */
export interface UnitWork extends Omit<UnitEvent, 'units' | 'unit_id'> {
  units: { id: string; number: string }[]
  /** A link to the photo taken with it. */
  photo?: string
}

export interface ReportProblem {
  id: string
  /** What has it: a truck or a unit. */
  name: string
  kind: 'truck' | 'supplies' | 'unit' | 'sticker'
  /** Typed by a person, or a word to translate for units and stickers. */
  what: string
  note: string | null
  fixed: boolean
  link: string
}

export interface DailyReport {
  jobs: ReportJob[]
  work: UnitWork[]
  problems: ReportProblem[]
}

const PAGE = 1000
const BROKEN: string[] = ['cleaning', 'repair', 'lost']

function parts(day: string): [number, number, number] {
  const [y, m, d] = day.split('-').map(Number)
  return [y, m - 1, d]
}

/** The day this many days later, or earlier below 0. */
export function shiftDay(day: string, by: number): string {
  const [y, m, d] = parts(day)
  const date = new Date(y, m, d + by)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** A real day up to today, or else today. */
export function reportDay(text: string | null): string {
  const today = localToday()
  return text && /^\d{4}-\d{2}-\d{2}$/.test(text) && shiftDay(text, 0) === text && text < today ? text : today
}

/** Jobs from one day through another, earliest first. Null when they did not load. */
export async function loadJobsBetween(supabase: Supabase, companyId: string, from: string, to: string): Promise<ReportJob[] | null> {
  const { data, error } = await supabase.from('dispatches').select('*, clients(name), dispatch_assignments(status, users(full_name))')
    .eq('company_id', companyId).gte('scheduled_date', from).lte('scheduled_date', to).neq('status', 'cancelled').limit(PAGE)
  return error ? null : (data as unknown as ReportJob[]).sort(byTime)
}

export const loadJobsOn = (supabase: Supabase, companyId: string, day: string) => loadJobsBetween(supabase, companyId, day, day)

const EVENT_COLUMNS = 'id, unit_id, batch, action, dispatch_id, customer_name, address, created_at, users(full_name), units(number)'

/** Puts units that had the same thing done with one tap together. Keeps the order they came in. */
function groupWork(events: UnitEvent[], photos: ServicePhoto[], links: Record<string, string>): UnitWork[] {
  const batches = new Map<string, UnitWork>()
  for (const { units, unit_id, ...event } of events) {
    const key = `${event.batch}|${event.action}|${event.customer_name ?? ''}`
    const work = batches.get(key) ?? { ...event, units: [] }
    work.units.push({ id: unit_id, number: units?.number ?? '' })
    batches.set(key, work)
  }
  return [...batches.values()].map(item => {
    const photo = photos.find(p => p.batch === item.batch || (item.action === 'serviced' && !!item.dispatch_id && p.dispatch_id === item.dispatch_id))
    return { ...item, photo: photo && links[photo.path] }
  })
}

/** The last things done to units, newest first. Null when they did not load. */
export async function loadLatestWork(supabase: Supabase, companyId: string, count: number): Promise<UnitWork[] | null> {
  const load = async (rows: number): Promise<UnitEvent[] | null> => {
    const { data, error } = await supabase.from('unit_events').select(EVENT_COLUMNS).eq('company_id', companyId).order('id', { ascending: false }).limit(rows)
    if (isMissingTable(error)) return []
    return error ? null : (data as unknown as UnitEvent[])
  }
  const FEW = Math.min(500, Math.max(40, count * 5))
  let events = await load(FEW)
  // One tap can cover up to 500 units. Then a few rows are not even all of it.
  if (events?.length === FEW && events.every(event => event.batch === events![0].batch)) events = await load(500)
  if (!events) return null
  let work = groupWork(events, [], {})
  // The oldest one may be cut off in the middle, and would show too few units
  if (events.length >= FEW && work.length > 1) work = work.filter(item => item.batch !== events!.at(-1)!.batch)
  work = work.slice(0, count)
  if (work.length === 0) return []

  const jobIds = [...new Set(work.flatMap(item => (item.action === 'serviced' && item.dispatch_id) || []))]
  const theirs = [`batch.in.(${work.map(item => item.batch).join(',')})`, ...(jobIds.length > 0 ? [`dispatch_id.in.(${jobIds.join(',')})`] : [])]
  const { data } = await supabase.from('service_photos').select(PHOTO_COLUMNS).eq('company_id', companyId).or(theirs.join(',')).order('created_at', { ascending: false })
  const photos = (data ?? []) as ServicePhoto[]
  const links = await photoLinks(supabase, photos)
  const shown = new Set(work.map(item => item.id))
  return groupWork(events, photos, links).filter(item => shown.has(item.id))
}

/** Everything that happened on one day, where the user is. Null when it did not load. */
export async function loadReport(supabase: Supabase, companyId: string, day: string): Promise<DailyReport | null> {
  const [y, m, d] = parts(day)
  // Not 24 hours later: two days a year are longer or shorter
  const from = new Date(y, m, d).toISOString()
  const to = new Date(y, m, d + 1).toISOString()

  async function loadEvents(): Promise<UnitEvent[] | null> {
    const events: UnitEvent[] = []
    for (let start = 0; ; start += PAGE) {
      const { data, error } = await supabase.from('unit_events')
        .select(EVENT_COLUMNS)
        .eq('company_id', companyId).gte('created_at', from).lt('created_at', to).order('id').range(start, start + PAGE - 1)
      if (isMissingTable(error)) return []
      if (error) return null
      events.push(...(data as unknown as UnitEvent[]))
      if (data.length < PAGE) return events
    }
  }

  const [jobs, events, photosRes, trucksRes, stickersRes] = await Promise.all([
    loadJobsOn(supabase, companyId, day),
    loadEvents(),
    supabase.from('service_photos').select(PHOTO_COLUMNS).eq('company_id', companyId).gte('created_at', from).lt('created_at', to).limit(PAGE),
    supabase.from('truck_problems').select('id, truck_id, kind, title, note, fixed_at, trucks(name)').eq('company_id', companyId).gte('created_at', from).lt('created_at', to).order('created_at'),
    supabase.from('unit_reports').select('id, unit_id, kind, note, done_at, units(number)').eq('company_id', companyId).gte('created_at', from).lt('created_at', to).order('created_at'),
  ])
  const failed = [photosRes, trucksRes, stickersRes].some(({ error }) => error && !isMissingTable(error))
  if (!jobs || !events || failed) return null

  const broken = [...new Set(events.filter(event => BROKEN.includes(event.action)).map(event => event.unit_id))]
  // How those units are now, to say which ones are already taken care of
  const nowRes = broken.length > 0 ? await supabase.from('units').select('id, condition').eq('company_id', companyId).in('id', broken.slice(0, 200)) : { data: [], error: null }
  if (nowRes.error) return null
  const conditionNow = new Map((nowRes.data ?? []).map(unit => [unit.id as string, unit.condition as string]))

  const photos = (photosRes.data ?? []) as ServicePhoto[]
  const links = await photoLinks(supabase, photos)

  const work = groupWork(events, photos, links)

  // One line per unit, with the last thing said about it
  const lastWord = new Map(events.filter(event => BROKEN.includes(event.action)).map(event => [event.unit_id, event]))
  const problems: ReportProblem[] = [
    ...((trucksRes.data ?? []) as any[]).map(p => ({ id: p.id, name: p.trucks?.name ?? '', kind: p.kind, what: p.title, note: p.note, fixed: !!p.fixed_at, link: `trucks/${p.truck_id}` })),
    ...[...lastWord.values()].map(event => ({
      id: String(event.id), name: event.units?.number ?? '', kind: 'unit' as const, what: event.action, note: event.customer_name,
      fixed: conditionNow.get(event.unit_id) === 'ok', link: `units/${event.unit_id}`,
    })),
    ...((stickersRes.data ?? []) as any[]).map(r => ({ id: r.id, name: r.units?.number ?? '', kind: 'sticker' as const, what: r.kind, note: r.note, fixed: !!r.done_at, link: `units/${r.unit_id}` })),
  ]
  // Still open first
  return { jobs, work, problems: problems.sort((a, b) => Number(a.fixed) - Number(b.fixed)) }
}

/** How many different units had this done. */
export const unitsWith = (work: UnitWork[], action: UnitAction) => new Set(work.filter(item => item.action === action).flatMap(item => item.units.map(unit => unit.id))).size
