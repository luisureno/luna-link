import type { createClient } from '@/lib/supabase/client'
import { isMissingTable } from '@/lib/trucks'

type Supabase = ReturnType<typeof createClient>

export const UNIT_KINDS = ['standard', 'ada', 'handwash', 'deluxe', 'trailer', 'other'] as const
export type UnitKind = (typeof UNIT_KINDS)[number]
export type UnitCondition = 'ok' | 'cleaning' | 'repair' | 'lost'

export interface Unit {
  id: string
  company_id: string
  number: string
  kind: UnitKind
  condition: UnitCondition
  /** Null when it is in the yard. */
  out_since: string | null
  client_id: string | null
  customer_name: string | null
  address: string | null
  lat: number | null
  lng: number | null
  last_serviced_at: string | null
  is_active: boolean
  /** Its own days between services. Null or missing when it follows repeat service or the usual. */
  service_days?: number | null
  /** The code in its QR sticker. Missing until stickers are set up in the database. */
  qr_token?: string
  created_at: string
}

export type UnitAction = 'delivered' | 'serviced' | 'picked_up' | 'spot' | UnitCondition

export type UnitState = 'yard' | 'out' | Exclude<UnitCondition, 'ok'>

/** The one word that matters most about a unit. */
export function unitState(unit: Unit): UnitState {
  if (unit.condition !== 'ok') return unit.condition
  return unit.out_since ? 'out' : 'yard'
}

export const isOut = (unit: Unit) => !!unit.out_since && unit.condition !== 'lost'
export const inYard = (unit: Unit) => !unit.out_since && unit.condition !== 'lost'

export const unitStateChip: Record<UnitState, string> = {
  yard: 'bg-ok text-white',
  out: 'bg-ink text-white',
  cleaning: 'bg-next text-next-ink',
  repair: 'bg-alert text-white',
  lost: 'bg-alert text-white',
}

export function byNumber(a: Unit, b: Unit): number {
  return a.number.localeCompare(b.number, 'en', { numeric: true })
}

const PAGE = 1000

/** Every unit in use, in number order. Null when it did not load. */
export async function loadUnits(supabase: Supabase, companyId: string): Promise<Unit[] | null> {
  const units: Unit[] = []
  // The database sends at most 1,000 rows at a time
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('units').select('*').eq('company_id', companyId).eq('is_active', true).order('id').range(from, from + PAGE - 1)
    if (isMissingTable(error)) return []
    if (error) return null
    units.push(...(data as Unit[]))
    if (data.length < PAGE) return units.sort(byNumber)
  }
}

export interface Place {
  customer: string
  clientId: string | null
  address: string
}

interface RecordUnits {
  /** The same id on every try, so trying again after a lost signal cannot save it twice. */
  batch: string
  unitIds: string[]
  action: UnitAction
  /** The job this was done on. Its customer and address are used. */
  jobId?: string
  place?: Place
  spot?: Spot | null
}

/** False when it did not save. */
export async function recordUnits(supabase: Supabase, { batch, unitIds, action, jobId, place, spot }: RecordUnits): Promise<boolean> {
  const { error } = await supabase.rpc('record_units', {
    p_batch: batch,
    p_units: unitIds,
    p_action: action,
    p_dispatch: jobId ?? null,
    p_customer: place?.customer ?? null,
    p_client: place?.clientId ?? null,
    p_address: place?.address ?? null,
    p_lat: spot?.lat ?? null,
    p_lng: spot?.lng ?? null,
  })
  return !error
}

export async function undoUnits(supabase: Supabase, batch: string): Promise<'ok' | 'changed' | 'failed'> {
  const { error } = await supabase.rpc('undo_units', { p_batch: batch })
  if (!error) return 'ok'
  return error.message?.includes('unit_changed_since') ? 'changed' : 'failed'
}

const LETTERS: Record<string, UnitKind> = { s: 'standard', st: 'standard', std: 'standard', h: 'handwash', hw: 'handwash', a: 'ada', ada: 'ada', d: 'deluxe', dlx: 'deluxe', t: 'trailer', tr: 'trailer' }

/** The letter on a unit's pin. */
export const kindLetter: Record<UnitKind, string> = { standard: 'S', ada: 'A', handwash: 'H', deluxe: 'D', trailer: 'T', other: 'O' }

/** Many companies start the number with the kind: S-101 is standard, H-12 is a hand wash. Null when the letters say nothing. */
export function kindOfNumber(number: string): UnitKind | null {
  const letters = number.trim().match(/^([a-z]+)[\s-]*\d/i)?.[1].toLowerCase()
  return letters && Object.hasOwn(LETTERS, letters) ? LETTERS[letters] : null
}

export const MAX_NEW_UNITS = 500

/** "PT-008" and 3 gives PT-008, PT-009, PT-010. Null when it takes more than one but there is no number to count from. */
export function numbersFrom(first: string, count: number): string[] | null {
  const start = first.trim()
  if (count === 1) return [start]
  const match = start.match(/^(.*?)(\d{1,9})$/)
  if (!match) return null
  const [, prefix, digits] = match
  return Array.from({ length: count }, (_, i) => prefix + String(Number(digits) + i).padStart(digits.length, '0'))
}

export interface Spot {
  lat: number
  lng: number
}

/** Where this phone is. Null when it will not say, so saving never waits on it for long. */
export function currentSpot(): Promise<Spot | null> {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    )
  })
}

const same = (a: string | null, b: string | null) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()

/** Units already at this job's address, or anywhere at its customer when none match the address. */
export function unitsAtJob(units: Unit[], job: { clientId: string | null; customer: string | null; address: string | null }): Unit[] {
  const theirs = units.filter(u => u.out_since && ((!!job.clientId && u.client_id === job.clientId) || (!!job.customer && same(u.customer_name, job.customer))))
  const here = theirs.filter(u => same(u.address, job.address))
  return here.length > 0 ? here : theirs
}
