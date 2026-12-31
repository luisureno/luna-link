'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { chip } from '@/components/trucks/styles'
import { Card } from '@/components/ui/Card'
import { useLanguage } from '@/context/LanguageContext'
import { loadJobsBetween, shiftDay, type ReportJob } from '@/lib/daily-report'
import { formatDate, formatTime, localToday } from '@/lib/format'
import { jobSummary } from '@/lib/jobs'
import { clockText, type Clocks } from '@/lib/service-clock'
import { isJobDone } from '@/lib/stops'
import { createClient } from '@/lib/supabase/client'
import { unitsAtJob, type Unit } from '@/lib/units'

const DAYS = 7
const SHOWN = 6

interface WeekAheadProps {
  companyId: string
  units: Unit[]
  clocks: Clocks
  /** Where the pages live: /dashboard or /dashboard/solo. */
  base: string
  jobsHref: string
}

/** The next seven days, with the jobs planned and the units whose service comes due. Tap a day to see them. */
export function WeekAhead({ companyId, units, clocks, base, jobsHref }: WeekAheadProps) {
  const { t, lang } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const today = localToday()
  const [jobs, setJobs] = useState<ReportJob[] | 'failed' | null>(null)
  /** The day they tapped. Null shows only the days. Tapping it again closes it. */
  const [picked, setPicked] = useState<string | null>(null)

  useEffect(() => {
    let gone = false
    loadJobsBetween(supabase, companyId, today, shiftDay(today, DAYS - 1)).then(loaded => { if (!gone) setJobs(before => loaded ?? before ?? 'failed') })
    return () => { gone = true }
  }, [supabase, companyId, today, units])

  const days = useMemo(() => {
    const planned = Array.isArray(jobs) ? jobs : []
    // A unit with a service visit planned in time is already part of that job
    const visitOn = new Map<string, string>()
    for (const job of planned) {
      if (job.job_type !== 'service' || isJobDone(job)) continue
      for (const unit of unitsAtJob(units, { clientId: job.client_id, customer: job.clients?.name ?? job.client_name, address: job.job_site_address })) {
        if (!visitOn.has(unit.id)) visitOn.set(unit.id, job.scheduled_date)
      }
    }
    return Array.from({ length: DAYS }, (_, i) => {
      const day = shiftDay(today, i)
      return {
        day,
        jobs: planned.filter(job => job.scheduled_date === day),
        // Late ones belong to today
        due: units.filter(unit => {
          const clock = clocks.get(unit.id)
          const visit = visitOn.get(unit.id)
          return !!clock && Math.max(0, clock.left) === i && !(visit && visit <= day)
        }).sort((a, b) => clocks.get(a.id)!.left - clocks.get(b.id)!.left),
      }
    })
  }, [jobs, units, clocks, today])

  const open = days.find(({ day }) => day === picked) ?? null
  const wordsFor = (day: string, weekday: 'short' | 'long') => new Date(`${day}T12:00:00`).toLocaleDateString(lang === 'es' ? 'es-US' : 'en-US', { weekday })
  const jobsText = (count: number) => t(count === 1 ? 'daily.jobOne' : 'daily.jobMany').replace('{count}', String(count))
  const dueText = (count: number) => t(count === 1 ? 'daily.dueOne' : 'daily.dueMany').replace('{count}', String(count))
  const more = (count: number, href: string) => count > SHOWN && <Link href={href} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-ink underline underline-offset-4">{t('unit.seeAll').replace('{count}', String(count))}</Link>

  return (
    <Card title={t('week.title')}>
      {jobs === 'failed' ? <p className="text-base text-muted">{t('week.loadError')}</p> : jobs === null ? <div className="h-24 animate-pulse rounded-control bg-fill" /> : (
        <>
          <div className="-mx-2 grid grid-cols-7 gap-1 sm:mx-0 sm:gap-2.5">
            {days.map(({ day, jobs, due }) => {
              const count = jobs.length + due.length
              const on = day === picked
              const late = due.some(unit => clocks.get(unit.id)!.left < 0)
              return (
                <button
                  key={day} type="button" aria-pressed={on} onClick={() => setPicked(on ? null : day)}
                  aria-label={[`${wordsFor(day, 'long')} ${formatDate(day)}`, jobs.length > 0 && jobsText(jobs.length), due.length > 0 && dueText(due.length)].filter(Boolean).join(', ')}
                  className={`flex min-w-0 flex-col items-center rounded-control border py-2.5 ${on ? 'border-ink bg-ink text-white' : late ? 'border-transparent bg-alert-soft text-ink hover:brightness-95' : count > 0 ? 'border-transparent bg-next text-ink hover:brightness-95' : 'border-line bg-white text-ink hover:bg-fill'}`}
                >
                  <span className={`text-[12px] font-semibold sm:text-[14px] ${on ? 'text-white/75' : 'text-ink/70'}`}>{day === today ? t('week.today') : wordsFor(day, 'short').replace('.', '')}</span>
                  <span className="text-lg font-bold leading-snug sm:text-xl">{Number(day.slice(8))}</span>
                  <span className={`mt-1 flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[13px] font-bold ${count === 0 ? 'opacity-0' : late ? 'bg-alert text-white' : 'bg-white text-ink'}`}>{count}</span>
                </button>
              )
            })}
          </div>

          <div aria-live="polite">
          {open && <div className="mt-4">
            <p className="text-[15px] font-semibold text-muted">{wordsFor(open.day, 'long')}, {formatDate(open.day)}</p>
            {open.jobs.length + open.due.length === 0 && <p className="mt-1 text-base text-ink">{t('week.free')}</p>}
            <div className={open.jobs.length > 0 && open.due.length > 0 ? 'lg:grid lg:grid-cols-2 lg:gap-8' : ''}>
              {open.jobs.length > 0 && (
                <div className="mt-3 min-w-0">
                  <p className="text-base font-bold text-ink">{jobsText(open.jobs.length)}</p>
                  <ul className="divide-y divide-line">
                    {open.jobs.slice(0, SHOWN).map(job => (
                      <li key={job.id} className="flex items-start justify-between gap-3 py-2.5 last:pb-0">
                        <div className="min-w-0">
                          <p className="break-words text-base font-semibold text-ink">{job.clients?.name ?? job.client_name ?? t('stop.customer')}</p>
                          <p className="break-words text-[15px] text-muted">{[jobSummary(job, t), formatTime(job.scheduled_time)].filter(Boolean).join(' · ')}</p>
                        </div>
                        {isJobDone(job) && <span className={`${chip} bg-ok text-white`}>{t('stop.done')}</span>}
                      </li>
                    ))}
                  </ul>
                  {more(open.jobs.length, jobsHref)}
                </div>
              )}
              {open.due.length > 0 && (
                <div className="mt-3 min-w-0">
                  <p className="text-base font-bold text-ink">{t('week.due')}</p>
                  <ul className="divide-y divide-line">
                    {open.due.slice(0, SHOWN).map(unit => {
                      const clock = clocks.get(unit.id)!
                      return (
                        <li key={unit.id} className="py-2.5 last:pb-0">
                          <Link href={`${base}/units/${unit.id}`} className="break-words text-base font-semibold text-ink underline underline-offset-4">{unit.number}</Link>
                          <span className="break-words text-base text-ink">{unit.customer_name && ` · ${unit.customer_name}`}</span>
                          <p className={`text-[15px] ${clock.left < 0 ? 'font-semibold text-alert' : 'text-muted'}`}>{clockText(clock, t)}</p>
                        </li>
                      )
                    })}
                  </ul>
                  {more(open.due.length, open.day === today ? `${base}/units?overdue=1` : `${base}/units`)}
                </div>
              )}
            </div>
          </div>}
          </div>
        </>
      )}
    </Card>
  )
}
