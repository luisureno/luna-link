'use client'

import { useEffect, useMemo, useState } from 'react'
import { BusinessForm } from '@/components/setup/BusinessForm'
import { Card } from '@/components/ui/Card'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { loadBusiness, type Business } from '@/lib/business'
import { createClient } from '@/lib/supabase/client'

/** Where the yard is, to change it when the business moves. */
export function YardCard() {
  const { profile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [business, setBusiness] = useState<Business | null>(null)
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const companyId = profile?.company_id

  async function load() {
    const loaded = await loadBusiness(supabase, companyId!)
    if (loaded && loaded !== 'missing') setBusiness(loaded)
  }

  useEffect(() => {
    if (companyId) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId])

  if (!business) return null
  const pinned = business.yard_lat !== null
  return (
    <Card title={t('home.yard')} aside={<button type="button" onClick={() => { setSaved(false); setEditing(true) }} className="shrink-0 py-1 text-base font-semibold text-ink underline underline-offset-4">{t(pinned || business.yard_address ? 'more.change' : 'home.setYard')}</button>}>
      <p className="break-words text-base text-ink">{business.yard_address ?? t(pinned ? 'yard.pinOnly' : 'yard.none')}</p>
      {business.yard_address && !pinned && <p className="mt-1 text-[15px] font-semibold text-alert">{t('yard.noPin')}</p>}
      {saved ? <p role="status" className="mt-2 text-[15px] font-semibold text-ink">{t('more.saved')}</p> : <p className="mt-2 text-[15px] text-muted">{t('yard.about')}</p>}
      {editing && <BusinessForm yardOnly business={business} onClose={() => setEditing(false)} onSaved={() => { setSaved(true); load() }} />}
    </Card>
  )
}
