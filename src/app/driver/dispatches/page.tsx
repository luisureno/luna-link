'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { formatDate, localToday } from '@/lib/format'
import { AppLoader } from '@/components/AppLoader'
import { PageHeader } from '@/components/ui/PageHeader'
import { StopList, toDriverStops, type DriverStop } from '@/components/driver/StopList'

export default function DriverDispatchesPage() {
  const { profile, loading: authLoading } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [stops, setStops] = useState<DriverStop[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!profile?.id) return
    loadData()
  }, [profile?.id])

  async function loadData() {
    const { data } = await supabase
      .from('dispatch_assignments')
      .select('*, dispatches!inner(*, clients(name))')
      .eq('driver_id', profile!.id)
      .gte('dispatches.scheduled_date', localToday())
      .in('dispatches.status', ['pending', 'active'])

    setStops(toDriverStops(data))
    setLoading(false)
  }

  if (authLoading || loading) return <AppLoader />

  const byDate = stops.reduce<Record<string, DriverStop[]>>((acc, stop) => {
    (acc[stop.scheduled_date] ??= []).push(stop)
    return acc
  }, {})

  return (
    <div className="p-4 pb-28 md:p-6 md:pb-28 lg:px-10 lg:pt-9">
      <PageHeader title={t('stop.assigned')} />
      {stops.length === 0 ? (
        <p className="rounded-card border border-line bg-white p-6 text-lg text-muted">{t('stop.none')}</p>
      ) : (
        <div className="space-y-7">
          {Object.entries(byDate).map(([date, items]) => (
            <section key={date} className="space-y-3">
              <h2 className="text-lg font-bold text-ink">{formatDate(date)}</h2>
              <StopList stops={items} />
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
