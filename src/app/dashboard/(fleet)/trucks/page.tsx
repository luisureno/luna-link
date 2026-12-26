'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { AppLoader } from '@/components/AppLoader'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { primaryButton } from '@/components/ui/buttons'
import { CheckListCard } from '@/components/trucks/CheckListCard'
import { TruckForm, type TruckFormValues } from '@/components/trucks/TruckForm'
import { chip, stateChip } from '@/components/trucks/styles'
import { loadTruckBoard, truckState, type TruckBoard } from '@/lib/trucks'

interface PageData extends TruckBoard {
  names: Map<string, string>
}

export default function TrucksPage() {
  const { profile, accountType } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [data, setData] = useState<PageData | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [open, setOpen] = useState(false)

  const companyId = profile?.company_id
  const base = accountType === 'solo' ? '/dashboard/solo/trucks' : '/dashboard/trucks'

  useEffect(() => {
    if (companyId) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId])

  async function load() {
    const [board, people] = await Promise.all([
      loadTruckBoard(supabase, companyId!),
      supabase.from('users').select('id, full_name').eq('company_id', companyId!),
    ])
    if (!board || people.error) {
      setLoadFailed(true)
      return
    }
    setLoadFailed(false)
    setData({ ...board, names: new Map(people.data.map(p => [p.id, p.full_name])) })
  }

  async function addTruck(values: TruckFormValues): Promise<boolean> {
    const { error } = await supabase.from('trucks').insert({
      company_id: companyId!,
      name: values.name.trim(),
      kind: values.kind,
      plate: values.plate.trim() || null,
      tank_gallons: values.kind === 'pump' && values.tank.trim() ? Number(values.tank) : null,
    })
    if (error) return false
    setOpen(false)
    await load()
    return true
  }

  if (loadFailed && !data) {
    return (
      <Card>
        <p className="mb-5 text-lg text-ink">{t('truck.loadError')}</p>
        <button onClick={load} className={primaryButton}>{t('home.tryAgain')}</button>
      </Card>
    )
  }
  if (!data) return <AppLoader />

  return (
    <div>
      <PageHeader
        title={t('truck.title')}
        subtitle={t('truck.subtitle')}
        action={<button onClick={() => setOpen(true)} className={primaryButton}><Plus size={20} aria-hidden /> {t('truck.add')}</button>}
      />

      <div className="space-y-3">
        {data.trucks.length === 0 && <Card><p className="text-lg text-muted">{t('truck.empty')}</p></Card>}
        {data.trucks.map(truck => {
          const state = truckState(truck, data.problems)
          const problems = data.problems.filter(p => p.truck_id === truck.id)
          const people = data.days.filter(d => d.truck_id === truck.id || d.trailer_id === truck.id).map(d => data.names.get(d.user_id)).filter(Boolean)
          return (
            <Link key={truck.id} href={`${base}/${truck.id}`} className="flex items-center gap-3 rounded-card border border-line bg-white p-4 hover:bg-fill/50">
              <div className="min-w-0 flex-1">
                <p className="break-words text-lg font-semibold leading-snug text-ink">{truck.name}</p>
                <p className="text-[15px] text-muted">
                  {[t(`truck.${truck.kind}`), people.length > 0 && t('truck.with').replace('{name}', people.join(', '))].filter(Boolean).join(' · ')}
                </p>
                {problems.length > 0 && (
                  <p className="text-[15px] font-semibold text-ink">
                    {problems.length === 1 ? problems[0].title : t('truck.problemCount').replace('{count}', String(problems.length))}
                  </p>
                )}
              </div>
              <span className={`${chip} ${stateChip[state]}`}>{t(`truck.state.${state}`)}</span>
              <ChevronRight size={22} aria-hidden className="shrink-0 text-muted" />
            </Link>
          )
        })}

        <CheckListCard className="!mt-7" />
      </div>

      {open && <TruckForm onClose={() => setOpen(false)} onSave={addTruck} />}
    </div>
  )
}
