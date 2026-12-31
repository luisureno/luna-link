import type { createClient } from '@/lib/supabase/client'
import { localToday } from '@/lib/format'
import { isMissingTable } from '@/lib/trucks'
import type { JobFormValues } from '@/components/jobs/JobForm'

type Supabase = ReturnType<typeof createClient>
type Translate = (key: string) => string

/** Weeks between visits. */
export const REPEAT_CHOICES = ['1', '2', '4'] as const
/** Sunday first, the way US calendars show it. */
export const WEEKDAYS = ['0', '1', '2', '3', '4', '5', '6'] as const

export interface RepeatJob {
  id: string
  client_id: string | null
  client_name: string
  address: string
  days: number[]
  every_weeks: number
  start_date: string
  scheduled_time: string | null
  unit_count: number
  driver_ids: string[]
  po_number: string | null
  notes: string | null
  is_active: boolean
  clients: { name: string } | null
}

/** Newest first. Null when they did not load. */
export async function loadRepeats(supabase: Supabase, companyId: string): Promise<RepeatJob[] | null> {
  const { data, error } = await supabase.from('repeat_jobs').select('*, clients(name)').eq('company_id', companyId).order('created_at', { ascending: false })
  if (isMissingTable(error)) return []
  if (error) return null
  return data as unknown as RepeatJob[]
}

/**
 * Puts the next two weeks of visits on the list. Once a day on each device is enough.
 * A miss is fine: visits are made two weeks ahead, and the next page tries again.
 */
export async function makeRepeatJobs(supabase: Supabase, companyId: string): Promise<void> {
  const mark = `${companyId} ${localToday()}`
  if (localStorage.getItem('repeat_jobs_made') === mark) return
  const { error } = await supabase.rpc('make_repeat_jobs', { p_today: localToday() })
  if (!error) localStorage.setItem('repeat_jobs_made', mark)
}

function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function weekdayOf(day: string): string {
  return String(parseDay(day).getDay())
}

/** The first of these weekdays on or after a day. */
export function firstVisit(from: string, days: string[]): string | null {
  if (!from || days.length === 0) return null
  const date = parseDay(from)
  while (!days.includes(String(date.getDay()))) date.setDate(date.getDate() + 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** False when it did not save. */
export async function saveRepeat(supabase: Supabase, values: JobFormValues, clientId: string | null, driverIds: string[]): Promise<boolean> {
  const { error } = await supabase.rpc('save_repeat_job', {
    p_id: values.id,
    p_customer: values.customer.trim(),
    p_client: clientId,
    p_address: values.address.trim(),
    p_days: values.days.map(Number).sort(),
    p_every: Number(values.every),
    p_start: firstVisit(values.date, values.days),
    p_time: values.time || null,
    p_units: values.units,
    p_drivers: driverIds,
    p_po: values.po,
    p_notes: values.notes,
    p_today: localToday(),
  })
  return !error
}

export async function setRepeatActive(supabase: Supabase, id: string, active: boolean): Promise<boolean> {
  const { error } = await supabase.rpc('set_repeat_active', { p_id: id, p_active: active, p_today: localToday() })
  return !error
}

/** "Every 2 weeks · Tue, Fri" */
export function repeatSummary(repeat: RepeatJob, t: Translate): string {
  return `${t(`repeat.every${repeat.every_weeks}`)} · ${[...repeat.days].sort().map(day => t(`repeat.short${day}`)).join(', ')}`
}
