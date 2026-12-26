import type { createClient } from '@/lib/supabase/client'
import { localToday } from '@/lib/format'
import { translations } from '@/lib/translations'

type Supabase = ReturnType<typeof createClient>

export const TRUCK_KINDS = ['pump', 'delivery', 'trailer', 'other'] as const
export type TruckKind = (typeof TRUCK_KINDS)[number]

export interface Truck {
  id: string
  company_id: string
  name: string
  kind: TruckKind
  plate: string | null
  tank_gallons: number | null
  in_shop: boolean
  is_active: boolean
  created_at: string
}

export interface TruckProblem {
  id: string
  truck_id: string
  kind: 'truck' | 'supplies'
  title: string
  note: string | null
  safe_to_drive: boolean
  created_at: string
  fixed_at: string | null
}

export interface TruckDay {
  user_id: string
  truck_id: string
  trailer_id: string | null
}

export type TruckState = 'ready' | 'problem' | 'noDrive' | 'inShop'

export function truckState(truck: Truck, openProblems: TruckProblem[]): TruckState {
  if (truck.in_shop) return 'inShop'
  const mine = openProblems.filter(p => p.truck_id === truck.id)
  if (mine.some(p => !p.safe_to_drive)) return 'noDrive'
  return mine.length > 0 ? 'problem' : 'ready'
}

export function canDrive(state: TruckState): boolean {
  return state === 'ready' || state === 'problem'
}

/**
 * Ideas a company can tap to build its own truck check. Each one is a `check.*` or `supply.*` translation.
 * Picked ideas are saved as their English text, next to whatever the company typed itself,
 * so changing the English wording of one turns it into plain typed text for companies that already picked it.
 */
const TRAILER_IDEAS = ['hitch', 'trailerLights', 'trailerTires']
export const CHECK_IDEAS = ['tires', 'brakes', 'lights', 'fluids', 'windshield', 'horn', 'safety', 'pump', 'load', ...TRAILER_IDEAS]
export const SUPPLY_IDEAS = ['paper', 'sanitizer', 'deodorizer', 'cleaning', 'gloves', 'bags', 'water', 'tools']

/** What drivers see until the office picks a list. Kept to the few things no truck should leave without. */
const BASIC_CHECKS = ['tires', 'brakes', 'lights', 'fluids']
const BASIC_SUPPLIES = ['paper', 'sanitizer', 'gloves']

export function englishText(key: string): string {
  return (translations.en as Record<string, string>)[key]
}

/** The idea behind a saved item, or undefined when the company typed it itself. */
export function itemKey(prefix: 'check' | 'supply', item: string): string | undefined {
  return (prefix === 'check' ? CHECK_IDEAS : SUPPLY_IDEAS).find(key => englishText(`${prefix}.${key}`) === item)
}

/** Null means the company has not picked that list yet. */
export interface CheckLists {
  truck: string[] | null
  supplies: string[] | null
}

/** Null when it did not load. */
export async function loadCheckLists(supabase: Supabase, companyId: string): Promise<CheckLists | null> {
  // All columns, so this still loads before migration 017 is run
  const { data, error } = await supabase.from('companies').select('*').eq('id', companyId).single()
  if (error) return null
  return { truck: data.truck_check_list ?? null, supplies: data.supply_list ?? null }
}

export async function saveCheckLists(supabase: Supabase, companyId: string, truck: string[], supplies: string[]): Promise<boolean> {
  // Ask for the row back: an update that is not allowed changes nothing and gives no error
  const { data, error } = await supabase.from('companies').update({ truck_check_list: truck, supply_list: supplies }).eq('id', companyId).select('id')
  return !error && data.length > 0
}

export interface CheckItem {
  group: 'truck' | 'trailer' | 'supplies'
  prefix: 'check' | 'supply'
  /** As saved: English for ideas, or the company's own words. */
  text: string
}

/** What to check on this truck today. Pump, straps and trailer items only show where they apply. */
export function checkItems(lists: CheckLists, kind: TruckKind, withTrailer: boolean): CheckItem[] {
  const truck = lists.truck ?? BASIC_CHECKS.map(key => englishText(`check.${key}`))
  const supplies = lists.supplies ?? BASIC_SUPPLIES.map(key => englishText(`supply.${key}`))
  const vehicle = truck.flatMap((text): CheckItem[] => {
    const key = itemKey('check', text)
    if (key && TRAILER_IDEAS.includes(key)) return withTrailer ? [{ group: 'trailer', prefix: 'check', text }] : []
    if ((key === 'pump' && kind === 'delivery') || (key === 'load' && kind === 'pump')) return []
    return [{ group: 'truck', prefix: 'check', text }]
  })
  return [...vehicle, ...supplies.map((text): CheckItem => ({ group: 'supplies', prefix: 'supply', text }))]
}

/** True when migration 016 has not been run yet, so the trucks tables do not exist. */
export function isMissingTable(error: { code?: string } | null): boolean {
  return error?.code === 'PGRST205' || error?.code === '42P01'
}

export interface TruckBoard {
  trucks: Truck[]
  problems: TruckProblem[]
  /** Who has which truck today. Drivers only see their own. */
  days: TruckDay[]
}

/** Every truck in use, what is wrong with them, and who has them today. Null when it did not load. */
export async function loadTruckBoard(supabase: Supabase, companyId: string): Promise<TruckBoard | null> {
  const [trucks, problems, days] = await Promise.all([
    supabase.from('trucks').select('*').eq('company_id', companyId).eq('is_active', true).order('name'),
    supabase.from('truck_problems').select('*').eq('company_id', companyId).is('fixed_at', null).order('created_at'),
    supabase.from('truck_days').select('user_id, truck_id, trailer_id').eq('company_id', companyId).eq('day', localToday()),
  ])
  const error = trucks.error ?? problems.error ?? days.error
  if (isMissingTable(error)) return { trucks: [], problems: [], days: [] }
  if (error) return null
  return { trucks: trucks.data as Truck[], problems: problems.data as TruckProblem[], days: days.data as TruckDay[] }
}

/** The truck this person is using today: the one they picked, or the only one there is. */
export function todayTruck(board: TruckBoard, userId: string): Truck | null {
  const picked = board.days.find(d => d.user_id === userId)
  if (picked) return board.trucks.find(truck => truck.id === picked.truck_id) ?? null
  const drivable = board.trucks.filter(truck => truck.kind !== 'trailer')
  return drivable.length === 1 && canDrive(truckState(drivable[0], board.problems)) ? drivable[0] : null
}
