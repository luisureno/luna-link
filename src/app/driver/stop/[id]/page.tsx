'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, ScanLine } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { AppLoader } from '@/components/AppLoader'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { formatTime, mapsUrl } from '@/lib/format'
import { byTime } from '@/lib/stops'
import type { AssignmentStatus, Dispatch } from '@/types'

type Job = Dispatch & { clients: { name: string; contact_phone: string | null; address: string | null } | null }

interface Stop {
  id: string
  status: AssignmentStatus
  dispatches: Job
}

export default function DriverStopPage() {
  const { id } = useParams<{ id: string }>()
  const { profile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  /** Every stop on the same day, in order. Null until loaded. */
  const [stops, setStops] = useState<Stop[] | null>(null)
  const [hasTicket, setHasTicket] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)

  const driverId = profile?.id

  useEffect(() => {
    if (driverId) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driverId, id])

  async function load() {
    setLoadFailed(false)
    const [stopsRes, ticketRes] = await Promise.all([
      supabase
        .from('dispatch_assignments')
        .select('id, status, dispatches!inner(*, clients(name, contact_phone, address))')
        .eq('driver_id', driverId!)
        .in('dispatches.status', ['pending', 'active']),
      supabase.from('load_tickets').select('id').eq('driver_id', driverId!).eq('dispatch_id', id).limit(1),
    ])
    if (stopsRes.error || ticketRes.error) {
      setLoadFailed(true)
      return
    }
    const all = (stopsRes.data ?? []) as unknown as Stop[]
    const date = all.find(s => s.dispatches.id === id)?.dispatches.scheduled_date
    setStops(all.filter(s => s.dispatches.scheduled_date === date).sort((a, b) => byTime(a.dispatches, b.dispatches)))
    setHasTicket((ticketRes.data ?? []).length > 0)
  }

  async function saveStatus(stop: Stop, status: AssignmentStatus) {
    setSaving(true)
    setSaveFailed(false)
    // Ask for the row back: an update that is not allowed changes nothing and gives no error
    const { data, error } = await supabase.from('dispatch_assignments').update({ status }).eq('id', stop.id).select('id')
    setSaving(false)
    if (error || !data?.length) {
      setSaveFailed(true)
      return
    }
    setStops(prev => prev?.map(s => (s.id === stop.id ? { ...s, status } : s)) ?? null)
  }

  const index = stops?.findIndex(s => s.dispatches.id === id) ?? -1
  const stop = stops?.[index]

  if (!stops && !loadFailed) return <AppLoader />

  if (!stop || !stops) {
    return (
      <div className="mx-auto max-w-lg space-y-5 p-5 pt-12 text-center">
        <p className="text-xl font-bold text-ink">{t(loadFailed ? 'home.loadError' : 'stop.notFound')}</p>
        {loadFailed && <button onClick={load} className={`${primaryButton} w-full`}>{t('home.tryAgain')}</button>}
        <Link href="/driver" className={`${outlineButton} w-full`}>{t('stop.backToday')}</Link>
      </div>
    )
  }

  const job = stop.dispatches
  const address = job.job_site_address ?? job.clients?.address ?? null
  const phone = job.clients?.contact_phone ?? null
  const done = stop.status === 'completed'
  const nextStop = stops.find((s, i) => i > index && s.status !== 'completed') ?? stops.find(s => s.id !== stop.id && s.status !== 'completed')

  const facts = [
    { label: t('stop.arrive'), value: formatTime(job.scheduled_time) },
    { label: t('stop.guaranteed'), value: job.hours_per_load ? t('stop.hours').replace('{count}', String(job.hours_per_load)) : null },
    { label: t('stop.po'), value: job.po_number },
  ].filter(fact => fact.value)

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-page">
      <header className="flex flex-col gap-1.5 border-b border-line bg-white px-5 pb-[18px] pt-[max(12px,env(safe-area-inset-top))]">
        <Link href="/driver" className="-ml-2 inline-flex min-h-11 items-center gap-1.5 self-start px-2 text-base font-semibold text-ink">
          <ArrowLeft size={22} aria-hidden /> {t('stop.back')}
        </Link>
        <div className="flex items-center gap-2.5">
          <span aria-hidden className="h-[5px] w-7 rounded-[3px] bg-accent" />
          <p className="text-[15px] font-semibold text-muted">
            {t('stop.position').replace('{n}', String(index + 1)).replace('{total}', String(stops.length))}
            {job.material_type && ` · ${job.material_type}`}
          </p>
        </div>
        <h1 className="text-[30px] font-extrabold leading-[1.1] tracking-[-0.8px] text-ink">
          {job.clients?.name ?? job.client_name ?? t('stop.customer')}
        </h1>
        {address && <p className="text-base text-muted">{address}</p>}
      </header>

      <div className="flex flex-1 flex-col gap-4 px-5 py-[18px]">
        {(address || phone) && (
          <div className="flex gap-3">
            {address && <a href={mapsUrl(address)} target="_blank" rel="noopener noreferrer" className={`${outlineButton} flex-1 !px-3`}>{t('stop.directions')}</a>}
            {phone && <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className={`${outlineButton} flex-1 !px-3`}>{t('stop.call')}</a>}
          </div>
        )}

        <Link href={`/driver/ticket?dispatch=${job.id}`} className="flex min-h-[72px] items-center justify-center gap-3 rounded-[22px] bg-ink px-4 text-[22px] font-extrabold text-white">
          <ScanLine size={28} aria-hidden />
          {t(hasTicket ? 'stop.anotherTicket' : 'stop.fillTicket')}
        </Link>

        <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-white p-[18px]">
          <h2 className="text-xl font-extrabold text-ink">{t('stop.about')}</h2>
          <div className="flex min-h-8 items-center gap-3 text-lg">
            <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-base font-extrabold ${hasTicket ? 'bg-ok text-white' : 'bg-fill'}`}>
              {hasTicket ? '✓' : ''}
            </span>
            <span className="font-bold text-ink">{t('stop.ticket')}</span>
            <span className="ml-auto text-base text-muted">{t(hasTicket ? 'stop.done' : 'stop.toDo')}</span>
          </div>
          {facts.map(fact => (
            <div key={fact.label} className="flex min-h-8 items-center justify-between gap-4 text-lg">
              <span className="font-bold text-ink">{fact.label}</span>
              <span className="text-right text-base text-muted">{fact.value}</span>
            </div>
          ))}
          {job.notes && (
            <div className="border-t border-line pt-3">
              <p className="text-lg font-bold text-ink">{t('stop.notes')}</p>
              <p className="whitespace-pre-line text-[17px] text-ink">{job.notes}</p>
            </div>
          )}
        </section>
      </div>

      <footer className="sticky bottom-0 space-y-3 border-t border-line bg-white px-5 pt-3.5 pb-[max(24px,env(safe-area-inset-bottom))]">
        {saveFailed && <p role="alert" className="text-center text-[17px] font-semibold text-alert">{t('stop.saveError')}</p>}
        {done ? (
          <>
            <p role="status" className="text-center text-lg font-bold text-ok">✓ {t('stop.finished')}</p>
            <div className="flex gap-3">
              <button onClick={() => saveStatus(stop, 'assigned')} disabled={saving} className={`${outlineButton} flex-1 !px-3`}>{t('stop.undo')}</button>
              <Link href={nextStop ? `/driver/stop/${nextStop.dispatches.id}` : '/driver'} className={`${primaryButton} flex-1 !px-3`}>
                {t(nextStop ? 'stop.nextStop' : 'stop.backToday')}
              </Link>
            </div>
          </>
        ) : (
          <button
            onClick={() => saveStatus(stop, 'completed')}
            disabled={saving}
            className="flex min-h-16 w-full items-center justify-center rounded-[20px] bg-accent px-4 text-[22px] font-extrabold text-ink disabled:opacity-60"
          >
            {t(saving ? 'stop.saving' : 'stop.finish')}
          </button>
        )}
      </footer>
    </div>
  )
}
