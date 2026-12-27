import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { ScanPage, type ScannedUnit } from '@/components/stickers/ScanPage'
import { serviceClient } from '@/lib/api-auth'
import { photoLinks, type ServicePhoto } from '@/lib/photos'
import { isUnitToken } from '@/lib/qr'
import { createClient } from '@/lib/supabase/server'

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' }

interface FoundUnit {
  id: string
  company_id: string
  number: string
  is_active: boolean
  last_serviced_at: string | null
  companies: { name: string; public_scan: boolean }
}

/** The unit's page for the signed-in person, when it is their company's unit. */
async function staffPage(unit: FoundUnit): Promise<string | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('users').select('company_id, role, is_active, companies(account_type)').eq('id', user.id).single()
  const me = data as unknown as { company_id: string; role: string; is_active: boolean | null; companies: { account_type: string } | null } | null
  if (!me || me.company_id !== unit.company_id || me.is_active === false) return null
  const base = me.role === 'driver' ? '/driver/units' : me.companies?.account_type === 'solo' ? '/dashboard/solo/units' : '/dashboard/units'
  return `${base}/${unit.id}?scanned=1`
}

/** The photo from the last time it was serviced, if there is one. */
async function lastPhoto(admin: ReturnType<typeof serviceClient>, unit: FoundUnit): Promise<string | null> {
  const { data: last } = await admin.from('unit_events').select('batch, dispatch_id')
    .eq('unit_id', unit.id).eq('action', 'serviced').order('id', { ascending: false }).limit(1).maybeSingle()
  if (!last) return null
  const of = [`batch.eq.${last.batch}`, ...(last.dispatch_id ? [`dispatch_id.eq.${last.dispatch_id}`] : [])].join(',')
  const { data: photos } = await admin.from('service_photos').select('path').eq('company_id', unit.company_id).or(of).order('created_at', { ascending: false }).limit(1)
  if (!photos?.length) return null
  return (await photoLinks(admin, photos as ServicePhoto[]))[photos[0].path] ?? null
}

/** Where a unit's sticker leads. Staff go to the unit; everyone else sees when it was last serviced. Never says who the customer is or where it stands. */
export default async function UnitScanPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const lang = (await headers()).get('accept-language')?.toLowerCase().startsWith('es') ? 'es' : 'en'

  let found: FoundUnit | null = null
  if (isUnitToken(token)) {
    const { data, error } = await serviceClient().from('units')
      .select('id, company_id, number, is_active, last_serviced_at, companies(name, public_scan)').eq('qr_token', token).maybeSingle()
    if (error) return <ScanPage token={token} startLang={lang} state="failed" />
    found = data as unknown as FoundUnit | null
  }
  if (!found) return <ScanPage token={token} startLang={lang} state="unknown" />

  const staff = await staffPage(found)
  if (staff) redirect(staff)
  if (!found.is_active || !found.companies.public_scan) return <ScanPage token={token} startLang={lang} state="private" />

  const unit: ScannedUnit = {
    number: found.number,
    company: found.companies.name,
    lastServiced: found.last_serviced_at,
    photo: found.last_serviced_at ? await lastPhoto(serviceClient(), found) : null,
  }
  return <ScanPage token={token} startLang={lang} state="ready" unit={unit} />
}
