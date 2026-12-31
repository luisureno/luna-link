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
import { MapCard } from '@/components/units/MapCard'
import { Card } from '@/components/ui/Card'
import { LatestActivity } from '@/components/today/LatestActivity'
import { ReadyToRent } from '@/components/today/ReadyToRent'
import { WeekAhead } from '@/components/today/WeekAhead'
import { TodayHero, heroButton, heroSecond } from '@/components/today/TodayHero'
import { UNITS_CHANGED } from '@/components/units/useUnits'
import { StopRow } from '@/components/ui/StopRow'
import { primaryButton, smallButton } from '@/components/ui/buttons'
import { formatTime, localToday, startOfToday } from '@/lib/format'
import { byTime, isJobDone, labelStops } from '@/lib/stops'
import { jobSummary } from '@/lib/jobs'
import { loadRepeats, makeRepeatJobs } from '@/lib/repeats'
import { clocksOf, countIn, loadUsualDays, type Clocks } from '@/lib/service-clock'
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
  clocks: Clocks
}

const STOPS_SHOWN = 4

function SummaryCard({ label, value, note, color }: { label: string; value: string; note: string; color: string }) {
  return (
    <div className={`flex items-center justify-between gap-4 rounded-card p-5 @md:flex-col @md:p-4 @md:items-start @md:justify-start @md:gap-1.5 @3xl:p-5 ${color}`}>
      <p className="text-[15px] font-medium text-ink/75 @md:order-1">
        {label}
        <span className="block text-[15px] font-normal @md:hidden">{note}</span>
      </p>
      <p className="shrink-0 text-[28px] font-bold leading-[1.1] tracking-[-0.8px] text-ink @md:order-2 @3xl:text-[34px]">{value}</p>
      <p className="hidden text-[15px] text-ink/75 @md:order-3 @md:block">{note}</p>
    </div>
  )
}

export default function TodayPage() {
  const { profile, industry } = useAuth()
  const { t } = useLanguage()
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
    window.addEventListener(UNITS_CHANGED, load)

    return () => {
      supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener(UNITS_CHANGED, load)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId])

  async function load() {
    await makeRepeatJobs(supabase, companyId!)
    const since = startOfToday()
    const countTickets = (status: string) =>
      supabase.from('load_tickets').select('id', { count: 'exact', head: true }).eq('company_id', companyId!).eq('status', status)

    const [jobsRes, ticketsRes, reviewRes, billRes, problemsRes, openRes, units, repeats, usual] = await Promise.all([
      supabase.from('dispatches').select('*, clients(name), dispatch_assignments(status)').eq('company_id', companyId!).eq('scheduled_date', localToday()).neq('status', 'cancelled'),
      supabase.from('load_tickets').select('dispatch_id').eq('company_id', companyId!).gte('submitted_at', since).not('dispatch_id', 'is', null),
      countTickets('submitted'),
      countTickets('confirmed'),
      supabase.from('pre_trip_inspections').select('*, users(full_name)').eq('company_id', companyId!).eq('overall_status', 'failed').gte('inspected_at', since),
      supabase.from('truck_problems').select('truck_id, kind, title, trucks(name, is_active)').eq('company_id', companyId!).is('fixed_at', null).order('created_at'),
      loadUnits(supabase, companyId!),
      loadRepeats(supabase, companyId!),
      loadUsualDays(supabase, companyId!),
    ])

    if ([jobsRes, ticketsRes, reviewRes, billRes, problemsRes].some(r => r.error) || (openRes.error && !isMissingTable(openRes.error)) || !units || !repeats || !usual) {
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
      clocks: clocksOf(units, repeats, usual.days),
    })
  }

  const outUnits = useMemo(() => today?.units.filter(isOut) ?? [], [today])

  if (failed && !today) {
    return (
      <Card>
        <p className="mb-5 text-lg text-ink">{t('home.loadError')}</p>
        <button onClick={load} className={primaryButton}>{t('home.tryAgain')}</button>
      </Card>
    )
  }
  if (!today) return <AppLoader />

  const { jobs, startedJobIds, toReview, toBill, truckProblems, openProblems, units, clocks } = today
  const late = countIn(clocks, 'late')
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
    ...(late > 0 ? [{ id: 'overdue', text: t(late === 1 ? 'unit.overdueOne' : 'unit.overdueMany').replace('{count}', String(late)), action: t('home.open'), href: '/dashboard/units?overdue=1' }] : []),
    ...truckAlerts,
    ...(hasTrucking(industry) ? [
      ...truckProblems.map(p => ({ id: p.id, text: t('home.alertCheck').replace('{name}', p.name), action: t('home.open'), href: '/dashboard/activity' })),
      ...(toReview > 0 ? [{ id: 'review', text: t(toReview === 1 ? 'home.alertReviewOne' : 'home.alertReview').replace('{count}', String(toReview)), action: t('home.review'), href: '/dashboard/tickets' }] : []),
      ...(toBill > 0 ? [{ id: 'bill', text: t(toBill === 1 ? 'home.alertBillOne' : 'home.alertBill').replace('{count}', String(toBill)), action: t('home.bill'), href: '/dashboard/invoices/generate' }] : []),
    ] : []),
  ]

  const jobsNote = jobs.length === 0 ? t('home.noJobs') : left === 0 ? t('home.allDone') : t('home.stillToDo').replace('{count}', String(left))

  return (
    <div>
      <div className="space-y-4 md:space-y-5">
        <TodayHero headline={jobs.length === 0 ? null : left === 0 ? t('today.allDone') : t(left === 1 ? 'today.jobLeft' : 'today.jobsLeft').replace('{count}', String(left))}>
          <Link href="/dashboard/dispatch?new=1" className={heroButton}>{t('home.newJob')}</Link>
          <Link href="/dashboard/units" className={heroSecond}>{t('home.scan')}</Link>
        </TodayHero>
        <SetupGuide />
        <ProblemReports />
        <div className="@container">
          <div className="grid gap-3 @md:grid-cols-3 @3xl:gap-5">
            <SummaryCard
              label={t('home.jobsToday')}
              value={jobs.length === 0 ? '0' : t('home.ofTotal').replace('{done}', String(done)).replace('{total}', String(jobs.length))}
              note={jobsNote}
              color="bg-next"
            />
            <SummaryCard color="bg-blue-soft" label={t('home.unitsOut')} value={units.length === 0 ? '–' : String(outUnits.length)} note={units.length === 0 ? t('home.unitsNone') : t('home.unitsInYard').replace('{count}', String(units.filter(inYard).length))} />
            <SummaryCard
              label={t('home.needsAttention')}
              value={String(alerts.length)}
              color={alerts.length > 0 ? 'bg-alert-soft' : 'bg-ok-soft'}
              note={t(alerts.length > 0 ? 'home.attentionNote' : 'home.nothingWaiting')}
            />
          </div>
        </div>

        {!hasTrucking(industry) && companyId && <WeekAhead companyId={companyId} units={units} clocks={clocks} base="/dashboard" jobsHref="/dashboard/dispatch" />}

        {!hasTrucking(industry) && companyId && (
          <div className="space-y-4 md:grid md:grid-cols-2 md:gap-5 md:space-y-0">
            <ReadyToRent units={units} base="/dashboard" />
            <LatestActivity companyId={companyId} units={units} base="/dashboard" className={units.length === 0 ? 'md:col-span-2' : ''} />
          </div>
        )}

        <div className="flex flex-wrap items-start gap-5">
          <MapCard units={units} clocks={clocks} base="/dashboard/units" className="flex-[999_1_440px]" />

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
