import type { createClient } from '@/lib/supabase/client'
import { localToday } from '@/lib/format'
import type { RepeatJob } from '@/lib/repeats'
import { isOut, unitsAtJob, type Unit } from '@/lib/units'

type Supabase = ReturnType<typeof createClient>
type Translate = (key: string) => string

/** The days between services when nobody chose anything. */
const USUAL_DAYS = 7
export const MAX_SERVICE_DAYS = 90
/** How many days ahead a unit counts as due soon. */
const SOON = 2
const DAY = 86400000

export interface UsualDays {
  days: number
  /** False until migration 026 is run. */
  canChange: boolean
}

/** How often this company services its units. Null when it did not load. */
export async function loadUsualDays(supabase: Supabase, companyId: string): Promise<UsualDays | null> {
  const { data, error } = await supabase.from('companies').select('service_days').eq('id', companyId).single()
  if (error) return error.code === '42703' ? { days: USUAL_DAYS, canChange: false } : null
  return { days: data.service_days ?? USUAL_DAYS, canChange: true }
}

/** Sets the company's usual. False when it did not save. */
export async function saveUsualDays(supabase: Supabase, companyId: string, days: number): Promise<boolean> {
  const { data, error } = await supabase.from('companies').update({ service_days: days }).eq('id', companyId).select('id')
  return !error && data.length > 0
}

/** Null goes back to the usual. False when it did not save. */
export async function saveUnitDays(supabase: Supabase, unitId: string, days: number | null): Promise<boolean> {
  const { data, error } = await supabase.from('units').update({ service_days: days }).eq('id', unitId).select('id')
  return !error && data.length > 0
}

export type ClockState = 'good' | 'soon' | 'late'

export interface Clock {
  state: ClockState
  /** Days between services. */
  every: number
  /** Where that number comes from: this unit, its repeat service, or the company's usual. */
  from: 'unit' | 'repeat' | 'usual'
  /** Days until service is due. 0 is today, and below 0 is late. */
  left: number
  due: Date
}

const same = (a: string, b: string | null) => a.trim().toLowerCase() === (b ?? '').trim().toLowerCase()

/** When a unit's next service is due. It starts over when the unit is dropped off or serviced. Null when it is not out. */
export function clockOf(unit: Unit, repeats: RepeatJob[], usual: number): Clock | null {
  if (!unit.is_active || !isOut(unit)) return null
  let every = unit.service_days ?? 0
  let from: Clock['from'] = 'unit'
  if (!every) {
    const theirs = repeats.filter(r => r.is_active && unitsAtJob([unit], { clientId: r.client_id, customer: r.clients?.name ?? r.client_name, address: null }).length > 0)
    const here = theirs.filter(r => same(r.address, unit.address))
    const weeks = (here.length > 0 ? here : theirs).map(r => r.every_weeks)
    every = weeks.length > 0 ? Math.min(...weeks) * 7 : usual
    from = weeks.length > 0 ? 'repeat' : 'usual'
  }
  const due = new Date(Math.max(Date.parse(unit.out_since!), unit.last_serviced_at ? Date.parse(unit.last_serviced_at) : 0))
  due.setHours(0, 0, 0, 0)
  due.setDate(due.getDate() + every)
  const [y, m, d] = localToday().split('-').map(Number)
  const left = Math.round((due.getTime() - new Date(y, m - 1, d).getTime()) / DAY)
  // A unit serviced every day or two is not "soon" the moment it is done
  return { state: left < 0 ? 'late' : left <= Math.min(SOON, every - 1) ? 'soon' : 'good', every, from, left, due }
}

/** By unit id. Only units that are out have a clock. */
export type Clocks = Map<string, Clock>

export function clocksOf(units: Unit[], repeats: RepeatJob[], usual: number): Clocks {
  return new Map(units.flatMap(unit => {
    const clock = clockOf(unit, repeats, usual)
    return clock ? [[unit.id, clock] as const] : []
  }))
}

export const countIn = (clocks: Clocks, state: ClockState) => [...clocks.values()].filter(clock => clock.state === state).length

/** The most urgent of several units, for one pin or row. */
export function worst(units: Unit[], clocks: Clocks): Clock | null {
  return units.reduce<Clock | null>((most, unit) => {
    const clock = clocks.get(unit.id)
    return clock && (!most || clock.left < most.left) ? clock : most
  }, null)
}

/** "Service is due in 3 days" */
export function clockText({ left }: Clock, t: Translate): string {
  if (left < 0) return t(left === -1 ? 'unit.lateOne' : 'unit.lateDays').replace('{count}', String(-left))
  if (left === 0) return t('clock.today')
  return t(left === 1 ? 'clock.tomorrow' : 'clock.inDays').replace('{count}', String(left))
}

/** "every 7 days" */
export const everyText = (days: number, t: Translate) => t(days === 1 ? 'clock.everyDay' : 'clock.everyDays').replace('{count}', String(days))

export const clockChip: Record<ClockState, string> = {
  good: 'bg-ok text-white',
  soon: 'bg-accent text-ink',
  late: 'bg-alert text-white',
}
export const clockWord: Record<ClockState, string> = { good: 'unit.filter.good', soon: 'unit.filter.soon', late: 'unit.filter.overdue' }
