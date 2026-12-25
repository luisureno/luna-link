'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { AppLoader } from '@/components/AppLoader'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { StopRow } from '@/components/ui/StopRow'
import { outlineButton, primaryButton, smallButton } from '@/components/ui/buttons'
import { formatDate, formatTime, localToday, startOfToday } from '@/lib/format'
import { byTime, isJobDone, labelStops } from '@/lib/stops'
import type { AssignmentStatus, Dispatch } from '@/types'

type Job = Dispatch & {
  clients: { name: string } | null
  dispatch_assignments: { status: AssignmentStatus }[]
}

interface Today {
  jobs: Job[]
  startedJobIds: Set<string>
  toReview: number
  toBill: number
  truckProblems: { id: string; name: string }[]
}

const STOPS_SHOWN = 4

function SummaryCard({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="bg-white border border-line rounded-[24px] p-6 flex flex-col gap-1.5">
      <p className="text-[17px] font-semibold text-muted">{label}</p>
      <p className="text-[52px] font-extrabold tracking-[-1.5px] leading-[1.05] text-ink">{value}</p>
      <p className="text-[15px] text-muted">{note}</p>
    </div>
  )
}

export default function TodayPage() {
  const { profile } = useAuth()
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
    const since = startOfToday()
    const countTickets = (status: string) =>
      supabase.from('load_tickets').select('id', { count: 'exact', head: true }).eq('company_id', companyId!).eq('status', status)

    const [jobsRes, ticketsRes, reviewRes, billRes, problemsRes] = await Promise.all([
      supabase.from('dispatches').select('*, clients(name), dispatch_assignments(status)').eq('company_id', companyId!).eq('scheduled_date', localToday()).neq('status', 'cancelled'),
      supabase.from('load_tickets').select('dispatch_id').eq('company_id', companyId!).gte('submitted_at', since).not('dispatch_id', 'is', null),
      countTickets('submitted'),
      countTickets('confirmed'),
      supabase.from('pre_trip_inspections').select('id, users(full_name)').eq('company_id', companyId!).eq('overall_status', 'failed').gte('inspected_at', since),
    ])

    if ([jobsRes, ticketsRes, reviewRes, billRes, problemsRes].some(r => r.error)) {
      setFailed(true)
      return
    }

    setFailed(false)
    setToday({
      jobs: ((jobsRes.data ?? []) as unknown as Job[]).sort(byTime),
      startedJobIds: new Set((ticketsRes.data ?? []).map(row => row.dispatch_id as string)),
      toReview: reviewRes.count ?? 0,
      toBill: billRes.count ?? 0,
      truckProblems: (problemsRes.data ?? []).map((row: any) => ({ id: row.id, name: row.users?.full_name ?? '' })),
    })
  }

  if (failed && !today) {
    return (
      <Card>
        <p className="mb-5 text-lg text-ink">{t('home.loadError')}</p>
        <button onClick={load} className={primaryButton}>{t('home.tryAgain')}</button>
      </Card>
    )
  }
  if (!today) return <AppLoader />

  const { jobs, startedJobIds, toReview, toBill, truckProblems } = today
  const done = jobs.filter(isJobDone).length
  const left = jobs.length - done
  const stops = labelStops(jobs, isJobDone, job => startedJobIds.has(job.id))
    .filter(({ state }) => state !== 'done')
    .slice(0, STOPS_SHOWN)

  const alerts = [
    ...truckProblems.map(p => ({ id: p.id, text: t('home.alertCheck').replace('{name}', p.name), action: t('home.open'), href: '/dashboard/activity' })),
    ...(toReview > 0 ? [{ id: 'review', text: t(toReview === 1 ? 'home.alertReviewOne' : 'home.alertReview').replace('{count}', String(toReview)), action: t('home.review'), href: '/dashboard/tickets' }] : []),
    ...(toBill > 0 ? [{ id: 'bill', text: t(toBill === 1 ? 'home.alertBillOne' : 'home.alertBill').replace('{count}', String(toBill)), action: t('home.bill'), href: '/dashboard/invoices/generate' }] : []),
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

      <div className="space-y-5 md:space-y-7">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-5">
          <SummaryCard
            label={t('home.jobsToday')}
            value={jobs.length === 0 ? '0' : t('home.ofTotal').replace('{done}', String(done)).replace('{total}', String(jobs.length))}
            note={jobsNote}
          />
          {/* Units are not in the database yet, so no number is shown. */}
          <SummaryCard label={t('home.unitsOut')} value="–" note={t('home.unitsNotReady')} />
          <SummaryCard
            label={t('home.needsAttention')}
            value={String(alerts.length)}
            note={t(alerts.length > 0 ? 'home.attentionNote' : 'home.nothingWaiting')}
          />
        </div>

        <div className="flex flex-wrap items-start gap-5">
          <Card title={t('home.whereUnits')} className="flex-[999_1_440px]">
            <div className="relative overflow-hidden rounded-[18px] bg-fill">
              <svg viewBox="0 0 640 300" role="img" aria-label={t('home.mapLabel')} className="block w-full min-h-[200px]" preserveAspectRatio="xMidYMid slice">
                <path d="M-10 230 C120 190 220 270 360 220 S560 170 650 200" stroke="#DCE3E6" strokeWidth="26" fill="none" />
                <path d="M0 80 L640 115" stroke="#FFFFFF" strokeWidth="12" />
                <path d="M210 0 L260 300" stroke="#FFFFFF" strokeWidth="12" />
                <path d="M440 0 L400 300" stroke="#FFFFFF" strokeWidth="10" />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center p-5">
                <p className="max-w-sm rounded-[18px] border border-line bg-white px-5 py-4 text-center text-[17px] font-semibold text-ink">{t('home.mapEmpty')}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-5 text-[15px] text-ink">
              {[
                { label: t('home.legendOut'), color: 'bg-ink' },
                { label: t('home.legendYard'), color: 'bg-ok' },
                { label: t('home.legendOverdue'), color: 'bg-alert' },
              ].map(({ label, color }) => (
                <span key={label} className="inline-flex items-center gap-2">
                  <span aria-hidden className={`w-3.5 h-3.5 rounded-full ${color}`} />
                  {label}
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
              <p className="text-[17px] text-muted">{t('home.stopsEmpty')}</p>
            ) : (
              <div className="space-y-3.5">
                {stops.map(({ stop, state }) => (
                  <StopRow
                    key={stop.id}
                    customer={stop.clients?.name ?? stop.client_name ?? t('stop.customer')}
                    detail={[stop.material_type, formatTime(stop.scheduled_time)].filter(Boolean).join(' · ')}
                    state={state}
                  />
                ))}
              </div>
            )}
          </Card>
        </div>

        <Card title={t('home.attentionTitle')}>
          {alerts.length === 0 ? (
            <p className="text-[17px] text-muted">{t('home.attentionEmpty')}</p>
          ) : (
            <div className="space-y-3">
              {alerts.map(alert => (
                <div key={alert.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 border border-line rounded-[18px]">
                  <p className="text-lg font-semibold text-ink">{alert.text}</p>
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
