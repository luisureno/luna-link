'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import Link from 'next/link'
import { BusinessForm } from '@/components/setup/BusinessForm'
import { Card } from '@/components/ui/Card'
import { useSpots } from '@/components/units/useSpots'
import { CityMap } from '@/components/units/CityMap'
import { BUSINESS_SAVED, loadBusiness, type Business } from '@/lib/business'
import { countIn, type Clocks } from '@/lib/service-clock'
import { inYard, isOut, type Unit } from '@/lib/units'

interface MapCardProps {
  units: Unit[]
  clocks: Clocks
  /** Where unit pages live, such as /dashboard/units. */
  base: string
  className?: string
}

/** The map on Today. Always there, even before the first unit is out. */
export function MapCard({ units: loaded, clocks, base, className }: MapCardProps) {
  const { profile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  /** Null while it is not known. Then there is no yard to show or change. */
  const [business, setBusiness] = useState<Business | null>(null)
  const [editing, setEditing] = useState(false)
  const companyId = profile?.company_id
  const units = useSpots(loaded)

  useEffect(() => {
    if (!companyId) return
    const load = () => loadBusiness(supabase, companyId).then(loaded => { if (loaded && loaded !== 'missing') setBusiness(loaded) })
    load()
    window.addEventListener(BUSINESS_SAVED, load)
    return () => window.removeEventListener(BUSINESS_SAVED, load)
  }, [supabase, companyId])

  const out = useMemo(() => units.filter(isOut), [units])
  const inYardCount = units.filter(inYard).length
  const lat = business?.yard_lat ?? null
  const lng = business?.yard_lng ?? null
  const yard = useMemo(() => (lat === null || lng === null ? null : { lat, lng, count: inYardCount }), [lat, lng, inYardCount])
  const noSpot = out.filter(u => u.lat === null)

  return (
    <Card
      title={t('home.whereUnits')}
      className={className}
      aside={business && <button type="button" onClick={() => setEditing(true)} className="shrink-0 py-1 text-base font-semibold text-ink underline underline-offset-4">{t(yard ? 'home.changeYard' : 'home.setYard')}</button>}
    >
      <CityMap units={out} base={base} clocks={clocks} yard={yard} scrollPast className="h-[300px] lg:h-[clamp(340px,50dvh,760px)]" />
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[15px] text-ink">
        {[
          { label: t('unit.filter.good'), color: 'bg-ok', count: countIn(clocks, 'good') },
          { label: t('unit.filter.soon'), color: 'bg-accent', count: countIn(clocks, 'soon') },
          { label: t('unit.filter.overdue'), color: 'bg-alert', count: countIn(clocks, 'late') },
          { label: t('unit.filter.yard'), color: 'bg-ink', count: inYardCount },
        ].map(({ label, color, count }) => (
          <span key={label} className="inline-flex items-center gap-2">
            <span aria-hidden className={`h-3.5 w-3.5 rounded-full ${color}`} />
            {label} {count}
          </span>
        ))}
      </div>
      {units.length === 0 && <p className="mt-3 text-[15px] text-muted">{t('home.mapEmpty')}</p>}
      {noSpot.length > 0 && (
        <p className="mt-3 text-[15px] text-muted">
          {t(noSpot.length === 1 ? 'unit.noSpotOne' : 'unit.noSpotCount').replace('{count}', String(noSpot.length))}{' '}
          <Link href={`${base}/${noSpot[0].id}?pin`} className="inline-block py-1 font-semibold text-ink underline underline-offset-4">{t('spot.put').replace('{number}', noSpot[0].number)}</Link>
        </p>
      )}
      {editing && business && <BusinessForm yardOnly business={business} onClose={() => setEditing(false)} />}
    </Card>
  )
}
