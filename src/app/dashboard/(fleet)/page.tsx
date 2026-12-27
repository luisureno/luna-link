'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { hasTrucking } from '@/lib/industry'
import { useLanguage } from '@/context/LanguageContext'
import { AppLoader } from '@/components/AppLoader'
import { SetupGuide } from '@/components/setup/SetupGuide'
import { ProblemReports } from '@/components/units/ProblemReports'
import { UnitMap } from '@/components/units/UnitMap'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { StopRow } from '@/components/ui/StopRow'
import { outlineButton, primaryButton, smallButton } from '@/components/ui/buttons'
import { formatDate, formatTime, localToday, startOfToday } from '@/lib/format'
import { byTime, isJobDone, labelStops } from '@/lib/stops'
import { jobSummary } from '@/lib/jobs'
import { daysOverdue, loadRepeats, makeRepeatJobs, type RepeatJob } from '@/lib/repeats'
import { isMissingTable } from '@/lib/trucks'
import { inYard, isOut, loadUnits, type Unit } from '@/lib/units'
import type { AssignmentStatus, Dispatch } from '@/types'

type TodayJob = Dispatch & {
  clients: { name: string } | null
  dispatch_assignments: { status: AssignmentStatus }[]
}

interface OpenProblem {
  truck_id: string
  kind: 'truck' | 'supplies'
  title: string
  trucks: { name: string; is_active: boolean } | null
}

interface Today {
  jobs: TodayJob[]
  startedJobIds: Set<string>
  toReview: number
  toBill: number
  /** Problems found with the older trucking inspection, which is not tied to a truck. */
  truckProblems: { id: string; name: string }[]
  openProblems: OpenProblem[]
  units: Unit[]
  repeats: RepeatJob[]
}

const STOPS_SHOWN = 4

function SummaryCard({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-card border border-line bg-white p-5 @md:flex-col @md:p-4 @md:items-start @md:justify-start @md:gap-1.5 @3xl:p-5">
      <p className="text-[15px] font-medium text-muted @md:order-1">
        {label}
        <span className="block text-[15px] font-normal @md:hidden">{note}</span>
      </p>
      <p className="shrink-0 text-[28px] font-bold leading-[1.1] tracking-[-0.8px] text-ink @md:order-2 @3xl:text-[34px]">{value}</p>
      <p className="hidden text-[15px] text-muted @md:order-3 @md:block">{note}</p>
    </div>
  )
}

export default function TodayPage() {
  const { profile, industry } = useAuth()
  const { t, lang } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [today, setToday] = useState<Today | null>(null)
  const [failed, setFailed] = useState(false)

  const companyId = profile?.company_id

  useEffect(() => {
    if (!companyId) return
    load()

    const filter = `company_id=eq.${companyId}`
    const channel = supabase
      .channel('today')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'load_tickets', filter }, load)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pre_trip_inspections', filter }, load)
      .subscribe()
    // Also catch up when someone comes back to this tab
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId])

  async function load() {
    await makeRepeatJobs(supabase, companyId!)
    const since = startOfToday()
    const countTickets = (status: string) =>
      supabase.from('load_tickets').select('id', { count: 'exact', head: true }).eq('company_id', companyId!).eq('status', status)

    const [jobsRes, ticketsRes, reviewRes, billRes, problemsRes, openRes, units, repeats] = await Promise.all([
      supabase.from('dispatches').select('*, clients(name), dispatch_assignments(status)').eq('company_id', companyId!).eq('scheduled_date', localToday()).neq('status', 'cancelled'),
      supabase.from('load_tickets').select('dispatch_id').eq('company_id', companyId!).gte('submitted_at', since).not('dispatch_id', 'is', null),
      countTickets('submitted'),
      countTickets('confirmed'),
      supabase.from('pre_trip_inspections').select('*, users(full_name)').eq('company_id', companyId!).eq('overall_status', 'failed').gte('inspected_at', since),
      supabase.from('truck_problems').select('truck_id, kind, title, trucks(name, is_active)').eq('company_id', companyId!).is('fixed_at', null).order('created_at'),
      loadUnits(supabase, companyId!),
      loadRepeats(supabase, companyId!),
    ])

    if ([jobsRes, ticketsRes, reviewRes, billRes, problemsRes].some(r => r.error) || (openRes.error && !isMissingTable(openRes.error)) || !units || !repeats) {
      setFailed(true)
      return
    }

    setFailed(false)
    setToday({
      jobs: ((jobsRes.data ?? []) as unknown as TodayJob[]).sort(byTime),
      startedJobIds: new Set((ticketsRes.data ?? []).map(row => row.dispatch_id as string)),
      toReview: reviewRes.count ?? 0,
      toBill: billRes.count ?? 0,
      truckProblems: (problemsRes.data ?? []).filter((row: any) => !row.truck_id).map((row: any) => ({ id: row.id, name: row.users?.full_name ?? '' })),
      openProblems: ((openRes.data ?? []) as unknown as OpenProblem[]).filter(p => p.trucks?.is_active),
      units,
      repeats,
    })
  }

  const outUnits = useMemo(() => today?.units.filter(isOut) ?? [], [today])
  const overdue = useMemo(() => new Set(outUnits.filter(u => daysOverdue(u, today!.repeats) > 0).map(u => u.id)), [outUnits, today])

  if (failed && !today) {
    return (
      <Card>
        <p className="mb-5 text-lg text-ink">{t('home.loadError')}</p>
        <button onClick={load} className={primaryButton}>{t('home.tryAgain')}</button>
      </Card>
    )
  }
  if (!today) return <AppLoader />

  const { jobs, startedJobIds, toReview, toBill, truckProblems, openProblems, units } = today
  const onMap = outUnits.some(u => u.lat !== null)
  const done = jobs.filter(isJobDone).length
  const left = jobs.length - done
  const stops = labelStops(jobs, isJobDone, job => startedJobIds.has(job.id))
    .filter(({ state }) => state !== 'done')
    .slice(0, STOPS_SHOWN)

  const truckAlerts = [...new Set(openProblems.map(p => p.truck_id))].map(truckId => {
    const mine = openProblems.filter(p => p.truck_id === truckId)
    const [first] = mine
    const problem = first.kind === 'supplies' ? t('truck.missing').replace('{item}', first.title) : first.title
    return {
      id: truckId,
      text: t(mine.length === 1 ? 'home.truckProblem' : 'home.truckProblems')
        .replace('{truck}', first.trucks!.name).replace('{problem}', problem).replace('{count}', String(mine.length)),
      action: t('home.open'),
      href: `/dashboard/trucks/${truckId}`,
    }
  })

  const alerts = [
    ...(overdue.size > 0 ? [{ id: 'overdue', text: t(overdue.size === 1 ? 'unit.overdueOne' : 'unit.overdueMany').replace('{count}', String(overdue.size)), action: t('home.open'), href: '/dashboard/units?overdue=1' }] : []),
    ...truckAlerts,
    ...(hasTrucking(industry) ? [
      ...truckProblems.map(p => ({ id: p.id, text: t('home.alertCheck').replace('{name}', p.name), action: t('home.open'), href: '/dashboard/activity' })),
      ...(toReview > 0 ? [{ id: 'review', text: t(toReview === 1 ? 'home.alertReviewOne' : 'home.alertReview').replace('{count}', String(toReview)), action: t('home.review'), href: '/dashboard/tickets' }] : []),
      ...(toBill > 0 ? [{ id: 'bill', text: t(toBill === 1 ? 'home.alertBillOne' : 'home.alertBill').replace('{count}', String(toBill)), action: t('home.bill'), href: '/dashboard/invoices/generate' }] : []),
    ] : []),
  ]

  const weekday = new Date().toLocaleDateString(lang === 'es' ? 'es-US' : 'en-US', { weekday: 'long' })
  const jobsNote = jobs.length === 0 ? t('home.noJobs') : left === 0 ? t('home.allDone') : t('home.stillToDo').replace('{count}', String(left))

  return (
    <div>
      <PageHeader
        title={t('sidebar.today')}
        subtitle={`${weekday}, ${formatDate(new Date())}`}
        action={
          <div className="flex flex-wrap gap-3">
            <Link href="/dashboard/units" className={outlineButton}>{t('home.scan')}</Link>
            <Link href="/dashboard/dispatch?new=1" className={primaryButton}>{t('home.newJob')}</Link>
          </div>
        }
      />

      <div className="space-y-4 md:space-y-5">
        <SetupGuide />
        <ProblemReports />
        <div className="@container">
          <div className="grid gap-3 @md:grid-cols-3 @3xl:gap-5">
            <SummaryCard
              label={t('home.jobsToday')}
              value={jobs.length === 0 ? '0' : t('home.ofTotal').replace('{done}', String(done)).replace('{total}', String(jobs.length))}
              note={jobsNote}
            />
            <SummaryCard label={t('home.unitsOut')} value={units.length === 0 ? '–' : String(outUnits.length)} note={units.length === 0 ? t('home.unitsNone') : t('home.unitsInYard').replace('{count}', String(units.filter(inYard).length))} />
            <SummaryCard
              label={t('home.needsAttention')}
              value={String(alerts.length)}
              note={t(alerts.length > 0 ? 'home.attentionNote' : 'home.nothingWaiting')}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-start gap-5">
          <Card title={t('home.whereUnits')} className="flex-[999_1_440px]">
            {onMap ? <UnitMap units={outUnits} base="/dashboard/units" overdue={overdue} /> : (
              <div className="flex min-h-[200px] items-center justify-center rounded-control bg-fill p-5">
                <p className="max-w-sm text-center text-base font-semibold text-ink">{t(units.length === 0 ? 'home.mapEmpty' : 'unit.noSpots')}</p>
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[15px] text-ink">
              {[
                { label: t('unit.filter.out'), color: 'bg-ink', count: outUnits.length },
                { label: t('unit.filter.yard'), color: 'bg-ok', count: units.filter(inYard).length },
                { label: t('unit.filter.overdue'), color: 'bg-alert', count: overdue.size },
                { label: t('unit.filter.work'), color: 'bg-accent', count: units.filter(u => u.condition !== 'ok').length },
              ].map(({ label, color, count }) => (
                <span key={label} className="inline-flex items-center gap-2">
                  <span aria-hidden className={`h-3.5 w-3.5 rounded-full ${color}`} />
                  {label} {count}
                </span>
              ))}
            </div>
          </Card>

          <Card
            title={t('home.nextStops')}
            className="flex-[1_1_320px]"
            aside={<Link href="/dashboard/dispatch" className="py-1 text-base font-semibold text-ink underline underline-offset-4">{t('home.seeAll')}</Link>}
          >
            {stops.length === 0 ? (
              <p className="text-base text-muted">{t('home.stopsEmpty')}</p>
            ) : (
              <div className="space-y-3.5">
                {stops.map(({ stop, state }) => (
                  <StopRow
                    key={stop.id}
                    customer={stop.clients?.name ?? stop.client_name ?? t('stop.customer')}
                    detail={[jobSummary(stop, t), formatTime(stop.scheduled_time)].filter(Boolean).join(' · ')}
                    state={state}
                  />
                ))}
              </div>
            )}
          </Card>
        </div>

        <Card title={t('home.attentionTitle')}>
          {alerts.length === 0 ? (
            <p className="text-base text-muted">{t('home.attentionEmpty')}</p>
          ) : (
            <div className="space-y-3">
              {alerts.map(alert => (
                <div key={alert.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 border border-line rounded-control">
                  <p className="text-base font-medium text-ink">{alert.text}</p>
                  <Link href={alert.href} className={smallButton}>{alert.action}</Link>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
