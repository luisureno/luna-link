'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, ScanLine } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { hasTrucking } from '@/lib/industry'
import { useLanguage } from '@/context/LanguageContext'
import { AppLoader } from '@/components/AppLoader'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { directionsTo } from '@/components/driver/StopList'
import { StopPhoto } from '@/components/photos/StopPhoto'
import { UnitPicker } from '@/components/units/UnitPicker'
import { formatTime } from '@/lib/format'
import { byRoute } from '@/lib/stops'
import { isMissingTable, loadTruckBoard, todayTruck } from '@/lib/trucks'
import { byNumber, currentSpot, isOut, loadUnits, recordUnits, undoUnits, unitsAtJob, type Unit, type UnitAction } from '@/lib/units'
import type { AssignmentStatus, Dispatch } from '@/types'

type StopJob = Dispatch & { clients: { name: string; contact_phone: string | null; address: string | null } | null }

const placeOf = (job: StopJob) => ({
  clientId: job.client_id,
  customer: job.clients?.name ?? job.client_name,
  address: job.job_site_address ?? job.clients?.address ?? null,
})

interface Stop {
  id: string
  status: AssignmentStatus
  route_order?: number | null
  dispatches: StopJob
}

/** What finishing each kind of job does to its units. Other jobs do not touch units. */
const UNIT_ACTIONS: Partial<Record<string, UnitAction>> = { delivery: 'delivered', service: 'serviced', pickup: 'picked_up' }

export default function DriverStopPage() {
  const { id } = useParams<{ id: string }>()
  const { profile, industry } = useAuth()
  const trucking = hasTrucking(industry)
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  /** Every stop on the same day, in order. Null until loaded. */
  const [stops, setStops] = useState<Stop[] | null>(null)
  const [hasTicket, setHasTicket] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState('')
  const [units, setUnits] = useState<Unit[]>([])
  const [picked, setPicked] = useState<string[]>([])
  /** The units saved with this job, once they are. Its batch is what Undo takes back. */
  const [recorded, setRecorded] = useState<{ batch: string; numbers: string[] } | null>(null)
  /** The same id on every try, so trying again after a lost signal cannot save the units twice. */
  const batchId = useRef('')

  const driverId = profile?.id

  useEffect(() => {
    if (driverId) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driverId, id])

  async function load() {
    setLoadFailed(false)
    const [stopsRes, ticketRes, loadedUnits, savedRes] = await Promise.all([
      supabase
        .from('dispatch_assignments')
        .select('*, dispatches!inner(*, clients(name, contact_phone, address))')
        .eq('driver_id', driverId!)
        .in('dispatches.status', ['pending', 'active']),
      supabase.from('load_tickets').select('id').eq('driver_id', driverId!).eq('dispatch_id', id).limit(1),
      loadUnits(supabase, profile!.company_id),
      supabase.from('unit_events').select('batch, units(number)').eq('dispatch_id', id).eq('user_id', driverId!).order('id', { ascending: false }),
    ])
    if (stopsRes.error || ticketRes.error || !loadedUnits || (savedRes.error && !isMissingTable(savedRes.error))) {
      setLoadFailed(true)
      return
    }
    const all = (stopsRes.data ?? []) as unknown as Stop[]
    const date = all.find(s => s.dispatches.id === id)?.dispatches.scheduled_date
    setStops(all.filter(s => s.dispatches.scheduled_date === date).sort((a, b) => byRoute({ ...a.dispatches, route_order: a.route_order }, { ...b.dispatches, route_order: b.route_order })))
    setHasTicket((ticketRes.data ?? []).length > 0)
    setUnits(loadedUnits)
    const saved = (savedRes.data ?? []) as unknown as { batch: string; units: { number: string } | null }[]
    setRecorded(saved.length > 0 ? { batch: saved[0].batch, numbers: saved.filter(e => e.batch === saved[0].batch).map(e => e.units?.number ?? '') } : null)

    // Start with the units at this address when there are exactly as many as the job asks for
    const job = all.find(s => s.dispatches.id === id)?.dispatches
    const here = job && ['service', 'pickup'].includes(job.job_type ?? '') ? unitsAtJob(loadedUnits, placeOf(job)) : []
    setPicked(job && here.length === job.unit_count ? here.map(u => u.id) : [])
  }

  async function finish(stop: Stop) {
    const action = UNIT_ACTIONS[stop.dispatches.job_type ?? '']
    if (action && !recorded && choices.all.length > 0 && picked.length === 0 && !confirm(t('unit.noneAsk'))) return
    setSaving(true)
    setProblem('')
    if (action && !recorded && picked.length > 0) {
      batchId.current ||= crypto.randomUUID()
      const chosen = units.filter(u => picked.includes(u.id))
      const spot = action === 'delivered' || (action === 'serviced' && chosen.some(u => u.lat === null)) ? await currentSpot() : null
      if (!(await recordUnits(supabase, { batch: batchId.current, unitIds: picked, action, jobId: stop.dispatches.id, spot }))) {
        setProblem(t('stop.saveError'))
        setSaving(false)
        return
      }
      setRecorded({ batch: batchId.current, numbers: chosen.map(u => u.number) })
      batchId.current = ''
    }
    await saveStatus(stop, 'completed')
    setSaving(false)
  }

  async function undoFinish(stop: Stop) {
    setSaving(true)
    setProblem('')
    const result = recorded ? await undoUnits(supabase, recorded.batch) : 'ok'
    if (result === 'ok') {
      setRecorded(null)
      await saveStatus(stop, 'assigned')
    } else {
      setProblem(t(result === 'changed' ? 'unit.undoLate' : 'stop.saveError'))
    }
    setSaving(false)
  }

  async function saveStatus(stop: Stop, status: AssignmentStatus) {
    // Remember which truck did the job
    const board = await loadTruckBoard(supabase, profile!.company_id)
    const truck = board && todayTruck(board, profile!.id)
    const change = truck ? { status, truck_id: status === 'completed' ? truck.id : null } : { status }
    // Ask for the row back: an update that is not allowed changes nothing and gives no error
    const { data, error } = await supabase.from('dispatch_assignments').update(change).eq('id', stop.id).select('id')
    if (error || !data?.length) {
      setProblem(t('stop.saveError'))
      return
    }
    setStops(prev => prev?.map(s => (s.id === stop.id ? { ...s, status } : s)) ?? null)
  }

  const index = stops?.findIndex(s => s.dispatches.id === id) ?? -1
  const stop = stops?.[index]

  const choices = useMemo(() => {
    const job = stop?.dispatches
    if (!job) return { likely: [], all: [] }
    if (job.job_type === 'delivery') {
      const ready = units.filter(u => !u.out_since && u.condition !== 'repair' && u.condition !== 'lost')
      return { likely: ready, all: ready }
    }
    return { likely: unitsAtJob(units, placeOf(job)).sort(byNumber), all: units.filter(isOut) }
  }, [stop, units])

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
  const directions = directionsTo(job, address)
  const phone = job.clients?.contact_phone ?? null
  const done = stop.status === 'completed'
  const nextStop = stops.find((s, i) => i > index && s.status !== 'completed') ?? stops.find(s => s.id !== stop.id && s.status !== 'completed')

  const pickUnits = !done && !recorded && !!UNIT_ACTIONS[job.job_type ?? ''] && choices.all.length > 0

  const facts = [
    { label: t('job.whatFact'), value: job.job_type ? t(`job.${job.job_type}`) : null },
    { label: t('job.unitsFact'), value: job.unit_count },
    { label: t('stop.arrive'), value: formatTime(job.scheduled_time) },
    { label: t('stop.guaranteed'), value: job.hours_per_load ? t('stop.hours').replace('{count}', String(job.hours_per_load)) : null },
    { label: t('stop.po'), value: job.po_number },
    { label: t('unit.numbers'), value: recorded?.numbers.join(', ') },
  ].filter(fact => fact.value)

  return (
    <div className="flex min-h-dvh w-full flex-col bg-page">
      <header className="flex flex-col gap-1.5 border-b border-line bg-white px-5 lg:px-10 pb-[18px] pt-[max(12px,env(safe-area-inset-top))]">
        <Link href="/driver" className="-ml-2 inline-flex min-h-11 items-center gap-1.5 self-start px-2 text-base font-semibold text-ink">
          <ArrowLeft size={22} aria-hidden /> {t('stop.back')}
        </Link>
        <div className="flex items-center gap-2.5">
          <span aria-hidden className="h-1 w-5 rounded-full bg-accent" />
          <p className="text-[15px] font-semibold text-muted">
            {t('stop.position').replace('{n}', String(index + 1)).replace('{total}', String(stops.length))}
            {!job.job_type && job.material_type && ` · ${job.material_type}`}
          </p>
        </div>
        <h1 className="text-[26px] font-bold leading-[1.15] tracking-[-0.5px] text-ink">
          {job.clients?.name ?? job.client_name ?? t('stop.customer')}
        </h1>
        {address && <p className="text-base text-muted">{address}</p>}
      </header>

      <div className={`flex-1 space-y-4 px-5 py-[18px] lg:px-10 ${job.job_type ? 'lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0' : ''}`}>
        <div className="flex min-w-0 flex-col gap-4">
        {(directions || phone) && (
          <div className="flex gap-3">
            {directions && <a href={directions} target="_blank" rel="noopener noreferrer" className={`${outlineButton} min-h-12 flex-1 !px-3`}>{t('stop.directions')}</a>}
            {phone && <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className={`${outlineButton} min-h-12 flex-1 !px-3`}>{t('stop.call')}</a>}
          </div>
        )}

        {/* The load ticket is for trucking jobs */}
        {trucking && !job.job_type && (
          <Link href={`/driver/ticket?dispatch=${job.id}`} className="flex min-h-14 items-center justify-center gap-2.5 rounded-control bg-ink px-4 text-lg font-bold text-white">
            <ScanLine size={22} aria-hidden />
            {t(hasTicket ? 'stop.anotherTicket' : 'stop.fillTicket')}
          </Link>
        )}

        <section className="flex flex-col gap-3 rounded-card border border-line bg-white p-4">
          <h2 className="text-lg font-bold text-ink">{t('stop.about')}</h2>
          {trucking && !job.job_type && (
            <div className="flex min-h-8 items-center gap-3 text-base">
              <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-base font-extrabold ${hasTicket ? 'bg-ok text-white' : 'bg-fill'}`}>
                {hasTicket ? '✓' : ''}
              </span>
              <span className="font-semibold text-ink">{t('stop.ticket')}</span>
              <span className="ml-auto text-base text-muted">{t(hasTicket ? 'stop.done' : 'stop.toDo')}</span>
            </div>
          )}
          {facts.map(fact => (
            <div key={fact.label} className="flex min-h-8 items-center justify-between gap-4 text-base">
              <span className="shrink-0 font-semibold text-ink">{fact.label}</span>
              <span className="min-w-0 break-words text-right text-base text-muted">{fact.value}</span>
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

        <div className="flex min-w-0 flex-col gap-4">
        {pickUnits && <UnitPicker likely={choices.likely} all={choices.all} picked={picked} wanted={job.unit_count} onChange={setPicked} />}

        {job.job_type && profile && <StopPhoto key={job.id} jobId={job.id} userId={profile.id} />}
        </div>
      </div>

      <footer className="sticky bottom-0 space-y-3 border-t border-line bg-white px-5 pt-3.5 lg:px-10 pb-[max(24px,env(safe-area-inset-bottom))]">
        {problem && <p role="alert" className="text-center text-[17px] font-semibold text-alert">{problem}</p>}
        {done ? (
          <>
            <p role="status" className="text-center text-lg font-bold text-ok">✓ {t('stop.finished')}</p>
            <div className="flex gap-3">
              <button onClick={() => undoFinish(stop)} disabled={saving} className={`${outlineButton} min-h-12 flex-1 !px-3`}>{t('stop.undo')}</button>
              <Link href={nextStop ? `/driver/stop/${nextStop.dispatches.id}` : '/driver'} className={`${primaryButton} min-h-12 flex-1 !px-3`}>
                {t(nextStop ? 'stop.nextStop' : 'stop.backToday')}
              </Link>
            </div>
          </>
        ) : (
          <button
            onClick={() => finish(stop)}
            disabled={saving}
            className="flex min-h-14 w-full items-center justify-center rounded-control bg-accent px-4 text-lg font-bold text-ink disabled:opacity-60"
          >
            {t(saving ? 'stop.saving' : 'stop.finish')}
          </button>
        )}
      </footer>
    </div>
  )
}
