'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { hasTrucking } from '@/lib/industry'
import { useLanguage } from '@/context/LanguageContext'
import { AppLoader } from '@/components/AppLoader'
import { Card } from '@/components/ui/Card'
import { outlineButton, primaryButton, smallButton } from '@/components/ui/buttons'
import { ProblemForm } from '@/components/trucks/ProblemForm'
import { TruckForm, type TruckFormValues } from '@/components/trucks/TruckForm'
import { chip, stateChip } from '@/components/trucks/styles'
import { formatDate, formatDateTime } from '@/lib/format'
import { jobSummary } from '@/lib/jobs'
import { truckState, type Truck, type TruckProblem } from '@/lib/trucks'
import type { Dispatch } from '@/types'

type Person = { full_name: string } | null

interface PageData {
  truck: Truck
  problems: (TruckProblem & { users: Person })[]
  jobs: { id: string; users: Person; dispatches: (Dispatch & { clients: { name: string } | null }) | null }[]
  checks: { id: string; overall_status: string; inspected_at: string; users: Person }[]
  fuel: { id: string; logged_at: string; gallons: number; total_cost: number; users: Person }[]
}

const SHOWN = 5

export default function TruckPage() {
  const { id } = useParams<{ id: string }>()
  const { profile, accountType, industry } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [data, setData] = useState<PageData | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [open, setOpen] = useState<'edit' | 'problem' | null>(null)
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null)

  const companyId = profile?.company_id
  const back = accountType === 'solo' ? '/dashboard/solo/trucks' : '/dashboard/trucks'

  useEffect(() => {
    if (companyId) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, id])

  async function load() {
    const [truck, problems, jobs, checks, fuel] = await Promise.all([
      supabase.from('trucks').select('*').eq('company_id', companyId!).eq('id', id).single(),
      supabase.from('truck_problems').select('*, users!truck_problems_reported_by_fkey(full_name)').eq('truck_id', id).order('created_at', { ascending: false }).limit(50),
      supabase.from('dispatch_assignments').select('id, users(full_name), dispatches(*, clients(name))').eq('truck_id', id).eq('status', 'completed').order('created_at', { ascending: false }).limit(SHOWN),
      supabase.from('pre_trip_inspections').select('id, overall_status, inspected_at, users(full_name)').eq('truck_id', id).order('inspected_at', { ascending: false }).limit(SHOWN),
      supabase.from('fuel_logs').select('id, logged_at, gallons, total_cost, users(full_name)').eq('truck_id', id).order('logged_at', { ascending: false }).limit(SHOWN),
    ])
    if ([truck, problems, jobs, checks, fuel].some(r => r.error)) {
      setLoadFailed(true)
      return
    }
    setLoadFailed(false)
    setData({ truck: truck.data, problems: problems.data, jobs: jobs.data, checks: checks.data, fuel: fuel.data } as unknown as PageData)
  }

  /** Saves, says what happened, and reloads. An update that is not allowed gives no rows back. */
  async function run(request: PromiseLike<{ data: unknown[] | null; error: unknown }>, text: string, undo?: () => void): Promise<boolean> {
    const { data: rows, error } = await request
    if (error || !rows?.length) {
      setNotice({ text: t('stop.saveError') })
      return false
    }
    setNotice({ text, undo })
    await load()
    return true
  }

  const updateTruck = (change: Partial<Truck>, text: string, undo?: () => void) =>
    run(supabase.from('trucks').update(change).eq('id', id).select('id'), text, undo)

  const setFixed = (problem: TruckProblem, fixed: boolean): Promise<boolean> =>
    run(
      supabase.from('truck_problems').update({ fixed_at: fixed ? new Date().toISOString() : null, fixed_by: fixed ? profile!.id : null }).eq('id', problem.id).select('id'),
      t(fixed ? 'truck.markedFixed' : 'truck.markedOpen'),
      fixed ? () => setFixed(problem, false) : undefined,
    )

  async function saveEdit(values: TruckFormValues): Promise<boolean> {
    const saved = await updateTruck({
      name: values.name.trim(),
      kind: values.kind,
      plate: values.plate.trim() || null,
      tank_gallons: values.kind === 'pump' && values.tank.trim() ? Number(values.tank) : null,
    }, t('truck.saved'))
    if (saved) setOpen(null)
    return saved
  }

  async function reportProblem(title: string, safe: boolean): Promise<boolean> {
    const saved = await run(
      supabase.from('truck_problems').insert({ company_id: companyId!, truck_id: id, reported_by: profile!.id, kind: 'truck', title, safe_to_drive: safe }).select('id'),
      t('problem.saved'),
    )
    if (saved) setOpen(null)
    return saved
  }

  const backLink = <Link href={back} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1.5 px-2 text-base font-semibold text-ink"><ArrowLeft size={22} aria-hidden /> {t('truck.title')}</Link>

  if (loadFailed && !data) {
    return (
      <div>
        {backLink}
        <Card>
          <p className="mb-5 text-lg text-ink">{t('truck.loadError')}</p>
          <button onClick={load} className={primaryButton}>{t('home.tryAgain')}</button>
        </Card>
      </div>
    )
  }
  if (!data) return <AppLoader />

  const { truck } = data
  const openProblems = data.problems.filter(p => !p.fixed_at)
  const fixedProblems = data.problems.filter(p => p.fixed_at).slice(0, SHOWN)
  const state = truckState(truck, openProblems)
  const problemTitle = (p: TruckProblem) => (p.kind === 'supplies' ? t('truck.missing').replace('{item}', p.title) : p.title)

  const history = truck.kind === 'trailer' ? [] : [
    { key: 'jobs', title: t('truck.jobs'), empty: t('truck.noJobs'), rows: data.jobs.filter(j => j.dispatches).map(j => ({
      id: j.id, main: j.dispatches!.clients?.name ?? j.dispatches!.client_name ?? t('stop.customer'),
      detail: [formatDate(j.dispatches!.scheduled_date), jobSummary(j.dispatches!, t), j.users?.full_name] })) },
    { key: 'checks', title: t('truck.checks'), empty: t('truck.noChecks'), rows: data.checks.map(c => ({
      id: c.id, main: t(c.overall_status === 'passed' ? 'truck.checkOk' : 'truck.checkBad'), detail: [formatDateTime(c.inspected_at), c.users?.full_name] })) },
    ...(hasTrucking(industry) ? [{ key: 'fuel', title: t('truck.fuel'), empty: t('truck.noFuel'), rows: data.fuel.map(f => ({
      id: f.id, main: `$${Number(f.total_cost).toFixed(2)}`, detail: [formatDate(f.logged_at), Number(f.gallons) > 0 && `${Number(f.gallons).toFixed(1)} gal`, f.users?.full_name] })) }] : []),
  ]

  return (
    <div>
      {backLink}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words text-[28px] font-bold leading-[1.1] tracking-[-0.6px] text-ink md:text-[32px]">{truck.name}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-2.5 text-base text-muted">
            <span className={`${chip} ${truck.is_active ? stateChip[state] : 'bg-fill text-ink'}`}>{t(truck.is_active ? `truck.state.${state}` : 'truck.removed')}</span>
            {[t(`truck.${truck.kind}`), truck.plate, truck.tank_gallons && t('truck.gallons').replace('{count}', truck.tank_gallons.toLocaleString('en-US'))].filter(Boolean).join(' · ')}
          </p>
        </div>
        <button onClick={() => { setNotice(null); setOpen('problem') }} className={primaryButton}>{t('problem.title')}</button>
      </div>

      {notice && (
        <div role="status" className="mb-5 flex min-h-14 items-center justify-between gap-4 rounded-control border border-line bg-white px-4 py-2">
          <p className="text-base font-semibold text-ink">{notice.text}</p>
          {notice.undo && <button onClick={notice.undo} className={smallButton}>{t('stop.undo')}</button>}
        </div>
      )}

      <div className="space-y-4">
        <Card title={t('truck.needsFixing')}>
          {openProblems.length === 0 ? <p className="text-base text-muted">{t('truck.noProblems')}</p> : (
            <div className="space-y-3">
              {openProblems.map(p => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-line px-4 py-3.5">
                  <div className="min-w-0">
                    <p className="break-words text-base font-semibold text-ink">{problemTitle(p)}</p>
                    {p.note && <p className="break-words text-[15px] text-ink">{p.note}</p>}
                    <p className="text-[15px] text-muted">{[formatDate(p.created_at), p.users?.full_name].filter(Boolean).join(' · ')}</p>
                    {!p.safe_to_drive && <p className="text-[15px] font-semibold text-alert">{t('truck.state.noDrive')}</p>}
                  </div>
                  <button onClick={() => setFixed(p, true)} className={smallButton}>{t(p.kind === 'supplies' ? 'truck.restocked' : 'truck.fixed')}</button>
                </div>
              ))}
            </div>
          )}
          {fixedProblems.length > 0 && (
            <details className="mt-3">
              <summary className="flex min-h-11 cursor-pointer items-center text-base font-semibold text-ink underline underline-offset-4">{t('truck.fixedBefore')}</summary>
              <ul className="space-y-2">
                {fixedProblems.map(p => <li key={p.id} className="break-words text-[15px] text-muted">{problemTitle(p)} · {formatDate(p.fixed_at)}</li>)}
              </ul>
            </details>
          )}
        </Card>

        <div className="fill-grid !gap-4 items-start">
        {history.map(section => (
          <Card key={section.key} title={section.title}>
            {section.rows.length === 0 ? <p className="text-base text-muted">{section.empty}</p> : (
              <ul className="divide-y divide-line">
                {section.rows.map(row => (
                  <li key={row.id} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="break-words text-base font-semibold text-ink">{row.main}</p>
                    <p className="text-[15px] text-muted">{row.detail.filter(Boolean).join(' · ')}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <button onClick={() => setOpen('edit')} className={outlineButton}>{t('truck.edit')}</button>
          {truck.is_active && (
            <>
              <button onClick={() => updateTruck({ in_shop: !truck.in_shop }, t(truck.in_shop ? 'truck.backNow' : 'truck.shopNow'), () => updateTruck({ in_shop: truck.in_shop }, t('truck.saved')))} className={outlineButton}>
                {t(truck.in_shop ? 'truck.outOfShop' : 'truck.toShop')}
              </button>
              <button
                onClick={() => { if (confirm(t('truck.removeAsk'))) updateTruck({ is_active: false }, t('truck.removedNow'), () => updateTruck({ is_active: true }, t('truck.saved'))) }}
                className={outlineButton}
              >
                {t('truck.remove')}
              </button>
            </>
          )}
          {!truck.is_active && <button onClick={() => updateTruck({ is_active: true }, t('truck.saved'))} className={outlineButton}>{t('truck.putBack')}</button>}
        </div>
      </div>

      {open === 'edit' && <TruckForm truck={truck} onClose={() => setOpen(null)} onSave={saveEdit} />}
      {open === 'problem' && <ProblemForm truckName={truck.name} onClose={() => setOpen(null)} onSave={reportProblem} />}
    </div>
  )
}
