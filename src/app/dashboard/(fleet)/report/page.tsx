'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { AppLoader } from '@/components/AppLoader'
import { chip, field } from '@/components/trucks/styles'
import { Card } from '@/components/ui/Card'
import { Lightbox } from '@/components/ui/Lightbox'
import { PageHeader } from '@/components/ui/PageHeader'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { WorkRow } from '@/components/units/WorkRow'
import { useUnits } from '@/components/units/useUnits'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { loadJobsOn, loadReport, reportDay, shiftDay, unitsWith, type DailyReport, type ReportJob } from '@/lib/daily-report'
import { formatDate, formatTime, localToday } from '@/lib/format'
import { jobSummary } from '@/lib/jobs'
import { isJobDone } from '@/lib/stops'
import { createClient } from '@/lib/supabase/client'

const SHOWN = 10
const link = 'underline underline-offset-4'

/** Everything that happened on one day, and what comes next. */
export default function DailyReportPage() {
  const { profile, accountType } = useAuth()
  const { t, lang } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [day, setDay] = useState(() => reportDay(typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('day')))
  /** With the day it is for, so a slow answer never shows under another date. */
  const [loaded, setLoaded] = useState<{ day: string; report: DailyReport | null; tomorrow: ReportJob[] | null } | null>(null)
  const [tries, setTries] = useState(0)
  const [showAll, setShowAll] = useState(false)
  const [large, setLarge] = useState<string | null>(null)
  const companyId = profile?.company_id
  const unitsNow = useUnits(companyId)
  const base = accountType === 'solo' ? '/dashboard/solo' : '/dashboard'
  const today = localToday()
  const isToday = day === today

  useEffect(() => {
    if (!companyId) return
    let gone = false
    Promise.all([
      loadReport(supabase, companyId, day),
      day === localToday() ? loadJobsOn(supabase, companyId, shiftDay(day, 1)) : null,
    ]).then(([report, tomorrow]) => { if (!gone) setLoaded({ day, report, tomorrow }) })
    return () => { gone = true }
  }, [supabase, companyId, day, tries])

  function open(next: string) {
    const valid = reportDay(next)
    setDay(valid)
    setShowAll(false)
    window.history.replaceState(null, '', valid === today ? window.location.pathname : `?day=${valid}`)
  }

  const report = loaded?.day === day ? loaded.report : undefined
  const weekday = new Date(`${day}T12:00:00`).toLocaleDateString(lang === 'es' ? 'es-US' : 'en-US', { weekday: 'long' })
  const nameOf = (job: ReportJob) => job.clients?.name ?? job.client_name ?? t('stop.customer')
  const seeAll = (count: number) => !showAll && count > SHOWN && (
    <button type="button" onClick={() => setShowAll(true)} className={`${outlineButton} mt-3 w-full`}>{t('unit.seeAll').replace('{count}', String(count))}</button>
  )
  const some = <T,>(list: T[]) => (showAll ? list : list.slice(0, SHOWN))

  function content() {
    if (report === undefined) return <AppLoader />
    if (report === null) {
      return (
        <Card>
          <p className="mb-5 text-lg text-ink">{t('daily.loadError')}</p>
          <button onClick={() => { setLoaded(null); setTries(tries + 1) }} className={primaryButton}>{t('home.tryAgain')}</button>
        </Card>
      )
    }

    const { jobs, work, problems } = report
    const done = jobs.filter(isJobDone).length
    // Not done first: those need someone
    const sorted = [...jobs].sort((a, b) => Number(isJobDone(a)) - Number(isJobDone(b)))
    const numbers = [
      { label: t('daily.jobsDone'), value: jobs.length === 0 ? '0' : t('home.ofTotal').replace('{done}', String(done)).replace('{total}', String(jobs.length)) },
      { label: t('daily.serviced'), value: unitsWith(work, 'serviced') },
      { label: t('daily.dropped'), value: unitsWith(work, 'delivered') },
      { label: t('daily.pickedUp'), value: unitsWith(work, 'picked_up') },
    ]
    const due = isToday && unitsNow ? unitsNow.units.filter(unit => (unitsNow.clocks.get(unit.id)?.left ?? 9) <= 1).sort((a, b) => unitsNow.clocks.get(a.id)!.left - unitsNow.clocks.get(b.id)!.left) : []
    const next = loaded?.tomorrow

    return (
      <div className="space-y-4 lg:space-y-5">
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 lg:gap-4">
          {numbers.map(({ label, value }) => (
            <div key={label} className="rounded-card border border-line bg-white px-2 py-4 text-center lg:py-5">
              <span className="block text-[26px] font-bold leading-tight tracking-[-0.5px] text-ink lg:text-[34px]">{value}</span>
              <span className="block text-[14px] leading-snug text-muted">{label}</span>
            </div>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-5">
          <div className="min-w-0 space-y-4 lg:space-y-5">
            <Card title={t('daily.jobs')}>
              {jobs.length === 0 ? <p className="text-base text-muted">{t('daily.noJobs')}</p> : (
                <ul className="divide-y divide-line">
                  {some(sorted).map(job => {
                    const finished = isJobDone(job)
                    const who = job.dispatch_assignments.map(a => a.users?.full_name).filter(Boolean).join(', ')
                    return (
                      <li key={job.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="break-words text-base font-semibold text-ink">{nameOf(job)}</p>
                          <p className="break-words text-[15px] text-muted">{[jobSummary(job, t), formatTime(job.scheduled_time), who].filter(Boolean).join(' · ')}</p>
                        </div>
                        <span className={`${chip} ${finished ? 'bg-ok text-white' : isToday ? 'bg-ink text-white' : 'bg-alert text-white'}`}>{t(finished ? 'stop.done' : isToday ? 'daily.toDo' : 'daily.notDone')}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
              {seeAll(jobs.length)}
            </Card>

            <Card title={t('daily.problems')}>
              {problems.length === 0 ? <p className="text-base text-muted">{t('daily.noProblems')}</p> : (
                <ul className="divide-y divide-line">
                  {some(problems).map(problem => (
                    <li key={problem.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="break-words text-base font-semibold text-ink">
                          <Link href={`${base}/${problem.link}`} className={link}>{problem.name}</Link>{' · '}
                          {problem.kind === 'unit' ? t(`unit.state.${problem.what}`) : problem.kind === 'sticker' ? t(`report.${problem.what}`) : problem.kind === 'supplies' ? t('truck.missing').replace('{item}', problem.what) : problem.what}
                        </p>
                        {problem.note && <p className="break-words text-[15px] text-muted">{problem.note}</p>}
                      </div>
                      <span className={`${chip} ${problem.fixed ? 'bg-ok text-white' : 'bg-alert text-white'}`}>{t(problem.fixed ? 'daily.fixed' : 'daily.open')}</span>
                    </li>
                  ))}
                </ul>
              )}
              {seeAll(problems.length)}
            </Card>

            {isToday && next && unitsNow && (
              <Card title={t('daily.tomorrow')}>
                {next.length === 0 && due.length === 0 && <p className="text-base text-muted">{t('daily.nothingNext')}</p>}
                {next.length > 0 && (
                  <>
                    <p className="text-base font-semibold text-ink">{t(next.length === 1 ? 'daily.jobOne' : 'daily.jobMany').replace('{count}', String(next.length))}</p>
                    <ul className="mt-1 space-y-1">
                      {some(next).map(job => <li key={job.id} className="break-words text-[15px] text-muted">{[nameOf(job), jobSummary(job, t), formatTime(job.scheduled_time)].filter(Boolean).join(' · ')}</li>)}
                    </ul>
                    {seeAll(next.length)}
                  </>
                )}
                {due.length > 0 && (
                  <div className={next.length > 0 ? 'mt-4' : ''}>
                    <p className="text-base font-semibold text-ink">{t(due.length === 1 ? 'daily.dueOne' : 'daily.dueMany').replace('{count}', String(due.length))}</p>
                    <p className="mt-1 break-words text-[15px] text-muted">
                      {some(due).map((unit, i) => <span key={unit.id}>{i > 0 && ', '}<Link href={`${base}/units/${unit.id}`} className={link}>{unit.number}</Link></span>)}
                    </p>
                    {seeAll(due.length)}
                  </div>
                )}
              </Card>
            )}
          </div>

          <Card title={t('daily.units')}>
            {work.length === 0 ? <p className="text-base text-muted">{t('daily.noUnits')}</p> : (
              <ul className="divide-y divide-line">
                {some(work).map(item => (
                  <WorkRow key={item.id} item={item} base={base} when={new Date(item.created_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} allUnits={showAll} onPhoto={setLarge} />
                ))}
              </ul>
            )}
            {seeAll(work.length)}
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title={t('daily.title')}
        subtitle={`${weekday}, ${formatDate(day)}`}
        action={
          <div className="flex w-full items-center gap-2.5 sm:w-auto">
            <button type="button" onClick={() => open(shiftDay(day, -1))} aria-label={t('daily.before')} className={`${outlineButton} !px-3`}><ChevronLeft size={22} aria-hidden /></button>
            <input type="date" value={day} max={today} onChange={e => e.target.value && open(e.target.value)} aria-label={t('daily.pick')} className={`${field} min-w-0 flex-1 sm:!w-44`} />
            <button type="button" onClick={() => open(shiftDay(day, 1))} disabled={isToday} aria-label={t('daily.after')} className={`${outlineButton} !px-3`}><ChevronRight size={22} aria-hidden /></button>
          </div>
        }
      />
      {content()}
      <Lightbox src={large} onClose={() => setLarge(null)} />
    </div>
  )
}
