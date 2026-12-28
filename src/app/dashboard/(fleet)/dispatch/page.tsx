'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { AppLoader } from '@/components/AppLoader'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { outlineButton, primaryButton, smallButton } from '@/components/ui/buttons'
import { JobForm, findCustomer, type JobFormValues } from '@/components/jobs/JobForm'
import { formatDate, formatTime, localToday, mapsUrl } from '@/lib/format'
import { jobSummary } from '@/lib/jobs'
import { makeRepeatJobs, saveRepeat } from '@/lib/repeats'
import { byTime, isJobDone } from '@/lib/stops'
import { isMissingTable } from '@/lib/trucks'
import type { AssignmentStatus, Client, Dispatch, User } from '@/types'

type ListedJob = Dispatch & {
  /** Set when it came from repeat service. */
  repeat_id?: string | null
  clients: { name: string } | null
  dispatch_assignments: { status: AssignmentStatus; truck_id?: string | null; users: { full_name: string } | null }[]
}

type State = 'planned' | 'late' | 'done'

const chips: Record<State, string> = {
  planned: 'bg-fill text-ink',
  late: 'bg-alert text-white',
  done: 'bg-ok text-white',
}

/** How many days of coming jobs to show before "See all". */
const DAYS_SHOWN = 7

/** How far back to look for jobs nobody finished. */
const LATE_DAYS = 60

/** Use a negative number for days from now. */
function daysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function JobsPage() {
  const { profile, accountType } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [jobs, setJobs] = useState<ListedJob[] | null>(null)
  const [customers, setCustomers] = useState<Client[]>([])
  const [drivers, setDrivers] = useState<User[]>([])
  const [truckNames, setTruckNames] = useState<Map<string, string>>(new Map())
  const [loadFailed, setLoadFailed] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [notice, setNotice] = useState<{ text: string; undoId?: string } | null>(null)

  const companyId = profile?.company_id
  const isSolo = accountType === 'solo'
  const today = localToday()

  useEffect(() => {
    if (!companyId) return
    load()
    // The "New job" button on Today opens the form straight away
    if (new URLSearchParams(window.location.search).has('new')) {
      setShowForm(true)
      window.history.replaceState(null, '', window.location.pathname)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId])

  async function load() {
    await makeRepeatJobs(supabase, companyId!)
    const [jobsRes, customersRes, driversRes, trucksRes] = await Promise.all([
      supabase.from('dispatches').select('*, clients(name), dispatch_assignments(*, users(full_name))').eq('company_id', companyId!).gte('scheduled_date', daysAgo(LATE_DAYS)).neq('status', 'cancelled'),
      supabase.from('clients').select('*').eq('company_id', companyId!).order('name'),
      supabase.from('users').select('*').eq('company_id', companyId!).eq('role', 'driver').eq('is_active', true).order('full_name'),
      supabase.from('trucks').select('id, name').eq('company_id', companyId!),
    ])
    if (jobsRes.error || customersRes.error || driversRes.error || (trucksRes.error && !isMissingTable(trucksRes.error))) {
      setLoadFailed(true)
      return
    }
    setLoadFailed(false)
    // Keep old jobs only when they still need doing. Trucking jobs were never marked done, so those stay hidden.
    setJobs(((jobsRes.data ?? []) as unknown as ListedJob[])
      .filter(job => job.scheduled_date >= today || (job.job_type && !isJobDone(job)))
      .sort(byTime))
    setCustomers(customersRes.data ?? [])
    setDrivers(driversRes.data ?? [])
    setTruckNames(new Map((trucksRes.data ?? []).map(truck => [truck.id, truck.name])))
  }

  async function saveJob(values: JobFormValues): Promise<boolean> {
    const customerName = values.customer.trim()
    const customer = findCustomer(customers, customerName)
    // Someone who works alone does every job themselves
    const driverIds = isSolo ? [profile!.id] : values.driverIds

    if (values.type === 'service' && values.every !== '0') {
      if (!(await saveRepeat(supabase, values, customer?.id ?? null, driverIds))) return false
      return saved(t('repeat.saved'))
    }

    const { data: job, error } = await supabase.from('dispatches').insert({
      company_id: companyId!,
      dispatcher_id: profile!.id,
      title: [customerName, t(`job.${values.type}`), formatDate(values.date)].join(' · '),
      client_id: customer?.id ?? null,
      client_name: customer ? null : customerName,
      job_site_address: values.address.trim(),
      scheduled_date: values.date,
      scheduled_time: values.time || null,
      job_type: values.type,
      unit_count: values.type === 'special' ? null : values.units,
      po_number: values.po.trim() || null,
      notes: values.notes.trim() || null,
      status: 'pending',
    }).select('id').single()
    if (error || !job) return false

    const { error: assignError } = await supabase.from('dispatch_assignments')
      .insert(driverIds.map(driver_id => ({ dispatch_id: job.id, driver_id, status: 'assigned' })))
    if (assignError) {
      // Nobody would see this job, so take it off the list and let them try again
      await supabase.from('dispatches').update({ status: 'cancelled' }).eq('id', job.id)
      return false
    }

    return saved(t('job.saved'))
  }

  async function saved(text: string): Promise<true> {
    setShowForm(false)
    // The new job may be later than the days shown
    setShowAll(true)
    setNotice({ text })
    await load()
    return true
  }

  async function setCancelled(id: string, cancelled: boolean, repeats = false) {
    if (cancelled && !confirm(t(repeats ? 'repeat.skipAsk' : 'job.cancelAsk'))) return
    const { data, error } = await supabase.from('dispatches').update({ status: cancelled ? 'cancelled' : 'pending' }).eq('id', id).select('id')
    if (error || !data?.length) {
      setNotice({ text: t('stop.saveError') })
      return
    }
    setNotice(cancelled ? { text: t('job.cancelled'), undoId: id } : { text: t('job.restored') })
    await load()
  }

  if (loadFailed && !jobs) {
    return (
      <Card>
        <p className="mb-5 text-lg text-ink">{t('job.loadError')}</p>
        <button onClick={load} className={primaryButton}>{t('home.tryAgain')}</button>
      </Card>
    )
  }
  if (!jobs || accountType === null) return <AppLoader />

  const late = jobs.filter(job => job.scheduled_date < today)
  const byDate = new Map<string, ListedJob[]>()
  const coming = jobs.filter(job => job.scheduled_date >= today)
  const shown = showAll ? coming : coming.filter(job => job.scheduled_date < daysAgo(-DAYS_SHOWN))
  for (const job of shown) {
    byDate.set(job.scheduled_date, [...(byDate.get(job.scheduled_date) ?? []), job])
  }
  const groups = [
    ...(late.length ? [{ key: 'late', title: t('job.lateTitle'), jobs: late }] : []),
    ...[...byDate].map(([date, items]) => ({ key: date, title: date === today ? `${t('nav.today')}, ${formatDate(date)}` : formatDate(date), jobs: items })),
  ]

  return (
    <div>
      <PageHeader
        title={t('sidebar.jobs')}
        subtitle={t(isSolo ? 'job.subtitleSolo' : 'job.subtitle')}
        action={
          <div className="flex flex-wrap gap-3">
            <Link href={isSolo ? '/dashboard/solo/jobs/repeat' : '/dashboard/dispatch/repeat'} className={outlineButton}>{t('repeat.title')}</Link>
            <button onClick={() => { setNotice(null); setShowForm(true) }} className={primaryButton}><Plus size={20} aria-hidden /> {t('home.newJob')}</button>
          </div>
        }
      />

      {notice && (
        <div role="status" className="mb-5 flex min-h-14 items-center justify-between gap-4 rounded-control border border-line bg-white px-4 py-2">
          <p className="text-base font-semibold text-ink">{notice.text}</p>
          {notice.undoId && <button onClick={() => setCancelled(notice.undoId!, false)} className={smallButton}>{t('stop.undo')}</button>}
        </div>
      )}

      {groups.length === 0 ? (
        <Card><p className="text-lg text-muted">{t(coming.length > 0 ? 'job.noneSoon' : 'job.empty')}</p></Card>
      ) : (
        <div className="space-y-7">
          {groups.map(group => (
            <section key={group.key} className="space-y-3">
              <h2 className="text-lg font-bold text-ink">{group.title}</h2>
              <div className="fill-grid">
              {group.jobs.map(job => {
                const state: State = isJobDone(job) ? 'done' : job.scheduled_date < today ? 'late' : 'planned'
                const customer = job.clients?.name ?? job.client_name ?? t('stop.customer')
                const when = [state === 'late' ? formatDate(job.scheduled_date) : '', formatTime(job.scheduled_time)]
                // "Sam · Truck 2" once it is done, just the name before that. Someone alone only needs the truck.
                const who = job.dispatch_assignments
                  .map(a => [isSolo ? '' : a.users?.full_name, a.truck_id && truckNames.get(a.truck_id)].filter(Boolean).join(' · '))
                  .filter(Boolean).join(', ')
                return (
                  <article key={job.id} className="rounded-card border border-line bg-white p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="break-words text-base font-semibold leading-snug text-ink">{customer}</h3>
                        <p className="text-[15px] text-muted">{[jobSummary(job, t), job.repeat_id ? t('repeat.tag') : '', ...when].filter(Boolean).join(' · ')}</p>
                        {who && <p className="text-[15px] text-muted">{who}</p>}
                        {job.job_site_address && (
                          <a href={mapsUrl(job.job_site_address)} target="_blank" rel="noopener noreferrer" className="inline-block break-words py-1 text-[15px] text-ink underline underline-offset-2">{job.job_site_address}</a>
                        )}
                      </div>
                      <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold ${chips[state]}`}>{t(state === 'done' ? 'stop.done' : `job.${state}`)}</span>
                    </div>
                    {(isSolo || state !== 'done') && (
                      <div className="mt-3 flex flex-wrap gap-2.5">
                        {isSolo && <Link href={`/driver/stop/${job.id}`} className={smallButton}>{t('job.open')}</Link>}
                        {state !== 'done' && <button onClick={() => setCancelled(job.id, true, !!job.repeat_id)} className={smallButton}>{t(job.repeat_id ? 'repeat.skip' : 'job.cancel')}</button>}
                      </div>
                    )}
                  </article>
                )
              })}
              </div>
            </section>
          ))}
        </div>
      )}

      {shown.length < coming.length && <button type="button" onClick={() => setShowAll(true)} className={`${outlineButton} mt-5 w-full`}>{t('job.seeAll').replace('{count}', String(coming.length))}</button>}

      {showForm && (
        <JobForm customers={customers} drivers={isSolo ? null : drivers} onClose={() => setShowForm(false)} onSave={saveJob} />
      )}
    </div>
  )
}
