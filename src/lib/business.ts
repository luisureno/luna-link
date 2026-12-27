import type { createClient } from '@/lib/supabase/client'

type Supabase = ReturnType<typeof createClient>

/** What the owner told us about the business. Counts are null until they answer. */
export interface Business {
  yard_address: string | null
  yard_lat: number | null
  yard_lng: number | null
  truck_count: number | null
  unit_count: number | null
}

/** Sent on the window after a save, so everything on the page that shows it can catch up. */
export const BUSINESS_SAVED = 'business-saved'

/** 'missing' until migration 024 is run. Null when it did not load. */
export async function loadBusiness(supabase: Supabase, companyId: string): Promise<Business | 'missing' | null> {
  const { data, error } = await supabase.from('companies').select('yard_address, yard_lat, yard_lng, truck_count, unit_count').eq('id', companyId).single()
  if (error) return error.code === '42703' ? 'missing' : null
  return data as Business
}

/** False when it did not save. */
export async function saveBusiness(supabase: Supabase, companyId: string, business: Business): Promise<boolean> {
  const { data, error } = await supabase.from('companies').update(business).eq('id', companyId).select('id')
  if (error || data.length === 0) return false
  window.dispatchEvent(new Event(BUSINESS_SAVED))
  return true
}
