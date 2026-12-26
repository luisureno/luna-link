'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { smallButton } from '@/components/ui/buttons'
import { ProblemForm } from '@/components/trucks/ProblemForm'
import { chip, stateChip } from '@/components/trucks/styles'
import { loadTruckBoard, todayTruck, truckState, type TruckBoard } from '@/lib/trucks'

/** The truck this person has today, with a way to report a problem. Hidden until the company adds a truck. */
export function TodayTruck({ checked }: { checked: boolean }) {
  const { profile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [board, setBoard] = useState<TruckBoard | null>(null)
  const [reporting, setReporting] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (profile?.id) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id])

  async function load() {
    setBoard(await loadTruckBoard(supabase, profile!.company_id))
  }

  if (!profile || !board || board.trucks.length === 0) return null
  const truck = todayTruck(board, profile.id)
  const state = truck && truckState(truck, board.problems)

  async function report(title: string, safe: boolean): Promise<boolean> {
    const { error } = await supabase.from('truck_problems').insert({
      company_id: profile!.company_id, truck_id: truck!.id, reported_by: profile!.id, kind: 'truck', title, safe_to_drive: safe,
    })
    if (error) return false
    setReporting(false)
    setSaved(true)
    await load()
    return true
  }

  return (
    <section className="rounded-card border border-line bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] text-muted">{t('today.truck')}</p>
          <p className="break-words text-lg font-bold text-ink">{truck?.name ?? t('today.noTruck')}</p>
        </div>
        {state && <span className={`${chip} ${stateChip[state]}`}>{t(`truck.state.${state}`)}</span>}
      </div>
      {saved && <p role="status" className="mt-1 text-[15px] font-semibold text-ok">{t('problem.saved')}</p>}
      <div className="mt-3 flex flex-wrap gap-2.5">
        {truck && <button onClick={() => { setSaved(false); setReporting(true) }} className={smallButton}>{t('problem.title')}</button>}
        {(!truck || checked) && <Link href="/driver/truck-check" className={smallButton}>{t(truck ? 'today.changeTruck' : 'today.pickTruck')}</Link>}
      </div>
      {reporting && truck && <ProblemForm truckName={truck.name} onClose={() => setReporting(false)} onSave={report} />}
    </section>
  )
}
