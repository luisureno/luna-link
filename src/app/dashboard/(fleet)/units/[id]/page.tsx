'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, QrCode } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { AppLoader } from '@/components/AppLoader'
import { Card } from '@/components/ui/Card'
import { outlineButton, primaryButton, smallButton } from '@/components/ui/buttons'
import { chip } from '@/components/trucks/styles'
import { PhotoButton } from '@/components/photos/PhotoButton'
import { Lightbox } from '@/components/ui/Lightbox'
import { StickerForm } from '@/components/stickers/StickerForm'
import { ScanAsk, ScanDone } from '@/components/units/ScanSteps'
import { ProblemReports } from '@/components/units/ProblemReports'
import { PlaceForm } from '@/components/units/PlaceForm'
import { UnitForm, type UnitFormValues } from '@/components/units/UnitForm'
import { useSpots } from '@/components/units/useSpots'
import { SpotForm } from '@/components/route/SpotForm'
import { UnitMap } from '@/components/units/UnitMap'
import { formatDate, formatDateTime, mapsUrl } from '@/lib/format'
import { currentSpot, recordUnits, undoUnits, unitState, unitStateChip, type Place, type Spot, type Unit, type UnitAction } from '@/lib/units'
import { loadBusiness } from '@/lib/business'
import { loadRepeats, type RepeatJob } from '@/lib/repeats'
import { clocksOf, loadUsualDays, type UsualDays } from '@/lib/service-clock'
import { ClockCard } from '@/components/units/ClockCard'
import { ServiceDaysForm } from '@/components/units/ServiceDaysForm'
import { PHOTO_COLUMNS, photoLinks, removePhotos, type ServicePhoto } from '@/lib/photos'
import type { Client } from '@/types'

interface UnitEvent {
  id: number
  action: UnitAction | 'added'
  batch: string
  dispatch_id: string | null
  customer_name: string | null
  address: string | null
  created_at: string
  users: { full_name: string } | null
}

const HISTORY = 30

export default function UnitPage() {
  const { id } = useParams<{ id: string }>()
  const { profile, accountType } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [saved, setUnit] = useState<Unit | null>(null)
  const onMap = useSpots(useMemo(() => (saved ? [saved] : []), [saved]))
  const unit: Unit | null = onMap[0] ?? null
  const [events, setEvents] = useState<UnitEvent[]>([])
  const [usual, setUsual] = useState<UsualDays | null>(null)
  const [repeats, setRepeats] = useState<RepeatJob[]>([])
  const [customers, setCustomers] = useState<Client[]>([])
  const [loadFailed, setLoadFailed] = useState(false)
  const [open, setOpen] = useState<'edit' | 'place' | 'sticker' | 'pin' | 'days' | null>(() => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('pin') ? 'pin' : null))
  const [yard, setYard] = useState<Spot | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ text: string; bad?: boolean; undo?: () => void; photoFor?: string } | null>(null)
  /** Null until photos are set up in the database. */
  const [photos, setPhotos] = useState<ServicePhoto[] | null>(null)
  const [links, setLinks] = useState<Record<string, string>>({})
  /** Someone who scanned the sticker is standing at the unit. Null for everyone else, and once they open the full page. */
  const [scan, setScan] = useState<'ask' | 'done' | null>(() => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('scanned') ? 'ask' : null))
  const [large, setLarge] = useState<string | null>(null)

  const companyId = profile?.company_id
  const isDriver = profile?.role === 'driver'
  const base = isDriver ? '/driver/units' : accountType === 'solo' ? '/dashboard/solo/units' : '/dashboard/units'
  const out = !!unit?.out_since
  const clocks = useMemo(() => clocksOf(onMap, repeats, usual?.days ?? 0), [onMap, repeats, usual])

  useEffect(() => {
    if (!companyId) return
    load()
    // Loading the page again should not open the map again
    if (new URLSearchParams(window.location.search).has('pin')) window.history.replaceState(null, '', window.location.pathname)
    loadBusiness(supabase, companyId).then(b => { if (b && b !== 'missing' && b.yard_lat !== null && b.yard_lng !== null) setYard({ lat: b.yard_lat, lng: b.yard_lng }) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, id])

  async function load() {
    const [unitRes, eventsRes, customersRes, loadedRepeats, days] = await Promise.all([
      supabase.from('units').select('*').eq('company_id', companyId!).eq('id', id).single(),
      supabase.from('unit_events').select('id, action, batch, dispatch_id, customer_name, address, created_at, users(full_name)').eq('unit_id', id).order('id', { ascending: false }).limit(HISTORY),
      supabase.from('clients').select('*').eq('company_id', companyId!).order('name'),
      loadRepeats(supabase, companyId!),
      loadUsualDays(supabase, companyId!),
    ])
    if (unitRes.error || eventsRes.error || customersRes.error || !loadedRepeats || !days) {
      setLoadFailed(true)
      return
    }
    setLoadFailed(false)
    setUnit(unitRes.data as Unit)
    setEvents(eventsRes.data as unknown as UnitEvent[])
    await loadPhotos(eventsRes.data as unknown as UnitEvent[])
    setCustomers(customersRes.data)
    setRepeats(loadedRepeats)
    setUsual(days)
  }

  async function loadPhotos(history: UnitEvent[]) {
    if (history.length === 0) return
    const jobIds = [...new Set(history.flatMap(e => e.dispatch_id ?? []))]
    const mine = [`batch.in.(${history.map(e => e.batch).join(',')})`, ...(jobIds.length > 0 ? [`dispatch_id.in.(${jobIds.join(',')})`] : [])]
    const { data, error } = await supabase.from('service_photos').select(PHOTO_COLUMNS).or(mine.join(',')).order('created_at', { ascending: false })
    if (error) return
    setPhotos(data as ServicePhoto[])
    setLinks(await photoLinks(supabase, data as ServicePhoto[]))
  }

  /** A link to the photo taken with this piece of work, if there is one. */
  function photoOf(event: UnitEvent | undefined) {
    const photo = event && photos?.find(p => p.batch === event.batch || (!!event.dispatch_id && p.dispatch_id === event.dispatch_id))
    return photo ? links[photo.path] : undefined
  }

  async function record(action: UnitAction, more: { place?: Place; spot?: Spot } = {}): Promise<boolean> {
    const batch = crypto.randomUUID()
    setSaving(true)
    // They are standing at the unit, so this is where it is
    const needsSpot = !!scan && (action === 'delivered' || (action === 'serviced' && out && unit?.lat === null))
    const spot = more.spot ?? (needsSpot ? await currentSpot() : null)
    const saved = await recordUnits(supabase, { batch, unitIds: [id], action, place: more.place, spot })
    if (saved) {
      setOpen(null)
      setNotice({ text: t(`unit.did.${action}`), undo: () => undo(batch), photoFor: action === 'serviced' || scan ? batch : undefined })
      if (scan) {
        setScan('done')
        // Loading the page again should not ask again
        window.history.replaceState(null, '', window.location.pathname)
      }
      await load()
    } else {
      setNotice({ text: t('stop.saveError') })
    }
    setSaving(false)
    return saved
  }

  async function undo(batch: string) {
    const result = await undoUnits(supabase, batch)
    if (result === 'failed') return setNotice({ text: t('stop.saveError'), bad: true, undo: () => undo(batch) })
    if (result === 'ok') {
      const { data } = await supabase.from('service_photos').select(PHOTO_COLUMNS).eq('batch', batch)
      await removePhotos(supabase, (data ?? []) as ServicePhoto[])
    }
    setNotice({ text: t(result === 'ok' ? 'unit.undone' : 'unit.undoLate') })
    if (scan) setScan('ask')
    await load()
  }

  async function saveSpot() {
    setSaving(true)
    const spot = await currentSpot()
    setSaving(false)
    if (!spot) return setNotice({ text: t('unit.noLocation') })
    await record('spot', { spot })
  }

  async function update(change: Partial<Pick<Unit, 'number' | 'kind' | 'is_active'>>, text: string): Promise<'ok' | 'used' | 'failed'> {
    // Ask for the row back: an update that is not allowed changes nothing and gives no error
    const { data, error } = await supabase.from('units').update(change).eq('id', id).select('id')
    if (error?.code === '23505') return 'used'
    if (error || !data?.length) return 'failed'
    setNotice({ text })
    await load()
    return 'ok'
  }

  async function saveEdit({ numbers, kind }: UnitFormValues) {
    const result = await update({ number: numbers[0], kind }, t('unit.saved'))
    if (result === 'ok') setOpen(null)
    return result
  }

  async function setActive(active: boolean) {
    if (!active && !confirm(t('unit.removeAsk'))) return
    const result = await update({ is_active: active }, t(active ? 'unit.backOnList' : 'unit.removedNow'))
    if (result !== 'ok') setNotice({ text: t(result === 'used' ? 'unit.used' : 'stop.saveError') })
  }

  const backLink = <Link href={isDriver ? '/driver' : base} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1.5 px-2 text-base font-semibold text-ink"><ArrowLeft size={22} aria-hidden /> {t(isDriver ? 'sidebar.today' : 'units.title')}</Link>

  if (loadFailed && !unit) {
    return (
      <div>
        {backLink}
        <Card>
          <p className="mb-5 text-lg text-ink">{t('unit.loadError')}</p>
          <button onClick={load} className={primaryButton}>{t('home.tryAgain')}</button>
        </Card>
      </div>
    )
  }
  if (!unit || !usual) return <AppLoader />

  const placeForm = open === 'place' && <PlaceForm customers={customers} onClose={() => setOpen(null)} onSave={place => record('delivered', { place })} />

  function seeUnit() {
    setScan(null)
    setNotice(null)
  }

  if (scan && unit.is_active) {
    return (
      <div className="py-2">
        {scan === 'done' && notice ? (
          <ScanDone
            unit={unit}
            message={notice.text}
            bad={notice.bad}
            photoFor={photos ? notice.photoFor : undefined}
            onPhoto={async () => { setNotice({ text: t('photo.saved'), undo: notice.undo }); await load() }}
            onUndo={notice.undo}
            onSeeUnit={seeUnit}
          />
        ) : <ScanAsk unit={unit} saving={saving} message={notice?.text} onPick={record} onDropOff={() => setOpen('place')} onSeeUnit={seeUnit} />}
        {placeForm}
      </div>
    )
  }

  const state = unitState(unit)
  const servicePhoto = photoOf(events.find(e => e.action === 'serviced'))
  const clock = clocks.get(unit.id)

  return (
    <div>
      {backLink}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words text-[28px] font-bold leading-[1.1] tracking-[-0.6px] text-ink md:text-[32px]">{unit.number}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-2.5 text-base text-muted">
            <span className={`${chip} ${unit.is_active ? unitStateChip[state] : 'bg-fill text-ink'}`}>{t(unit.is_active ? `unit.state.${state}` : 'truck.removed')}</span>
            {t(`unit.${unit.kind}`)}
          </p>
        </div>
        {unit.is_active && (out
          ? <button onClick={() => record('serviced')} disabled={saving} className={primaryButton}>{t('unit.markServiced')}</button>
          : <button onClick={() => setOpen('place')} disabled={saving} className={primaryButton}>{t('unit.place')}</button>)}
      </div>

      {notice && (
        <div role="status" className="mb-5 flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-control border border-line bg-white px-4 py-2">
          <p className="text-base font-semibold text-ink">{notice.text}</p>
          <div className="flex flex-wrap gap-2">
            {photos && notice.photoFor && (
              <PhotoButton
                of={{ batch: notice.photoFor }}
                label={t('photo.add')}
                className={smallButton}
                onSaved={async () => { setNotice({ text: t('photo.saved'), undo: notice.undo }); await load() }}
                onProblem={text => text && setNotice({ ...notice, text })}
              />
            )}
            {notice.undo && <button onClick={notice.undo} className={smallButton}>{t('stop.undo')}</button>}
          </div>
        </div>
      )}

      <div className="space-y-4">
        <ProblemReports unitId={id} />
        <div className="space-y-4 lg:grid lg:grid-cols-[3fr_2fr] lg:items-start lg:gap-4 lg:space-y-0">
        <div className="min-w-0 space-y-4">
        {clock && <ClockCard clock={clock} onChange={!isDriver && usual.canChange ? () => setOpen('days') : undefined} />}
        <Card title={t('unit.whereNow')}>
          {out ? (
            <>
              <p className="break-words text-lg font-semibold text-ink">{unit.customer_name}</p>
              {unit.address && <a href={mapsUrl(unit.address)} target="_blank" rel="noopener noreferrer" className="inline-block break-words py-1 text-base text-ink underline underline-offset-2">{unit.address}</a>}
              <p className="text-base text-muted">{t('unit.since').replace('{date}', formatDate(unit.out_since))}</p>
            </>
          ) : <p className="text-lg text-ink">{t('unit.state.yard')}</p>}
          <p className="text-base text-muted">{unit.last_serviced_at ? t('unit.lastService').replace('{date}', formatDateTime(unit.last_serviced_at)) : t('unit.neverServiced')}</p>
          {servicePhoto && (
            <button type="button" onClick={() => setLarge(servicePhoto)} className="mt-3 block w-full max-w-sm overflow-hidden rounded-control border border-line bg-fill">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={servicePhoto} alt={t('photo.last')} className="h-52 w-full object-cover" />
            </button>
          )}
          {out && unit.lat === null && <p className="mt-2 text-base font-semibold text-ink">{t('spot.none')}</p>}
          {out && unit.lat !== null && <UnitMap units={onMap} base={base} clocks={clocks} className="mt-4 h-[240px] lg:h-[clamp(240px,40dvh,560px)]" />}
          {out && unit.is_active && (
            <div className="mt-4 flex flex-wrap gap-3">
              <button onClick={() => record('picked_up')} disabled={saving} className={outlineButton}>{t('unit.backToYard')}</button>
              <button onClick={() => setOpen('place')} disabled={saving} className={outlineButton}>{t('unit.move')}</button>
              <button onClick={saveSpot} disabled={saving} className={outlineButton}>{t('unit.useMySpot')}</button>
              <button onClick={() => setOpen('pin')} disabled={saving} className={outlineButton}>{t(unit.lat === null ? 'route.putOnMap' : 'route.wrongSpot')}</button>
            </div>
          )}
        </Card>

        {unit.is_active && (
          <Card title={t('unit.condition')}>
            <div className="flex flex-wrap gap-3">
              {unit.condition !== 'ok' && <button onClick={() => record('ok')} disabled={saving} className={outlineButton}>{t(`unit.clear.${unit.condition}`)}</button>}
              {(['cleaning', 'repair', 'lost'] as const).filter(c => c !== unit.condition).map(c => (
                <button key={c} onClick={() => record(c)} disabled={saving} className={outlineButton}>{t(`unit.state.${c}`)}</button>
              ))}
            </div>
          </Card>
        )}
        </div>

        <Card title={t('unit.history')}>
          <ul className="divide-y divide-line">
            {events.map(event => {
              const photo = photoOf(event)
              return (
                <li key={event.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="break-words text-base font-semibold text-ink">{[t(`unit.did.${event.action}`).replace(/\.$/, ''), event.customer_name].filter(Boolean).join(' · ')}</p>
                    {event.address && <p className="break-words text-[15px] text-muted">{event.address}</p>}
                    <p className="text-[15px] text-muted">{[formatDateTime(event.created_at), event.users?.full_name].filter(Boolean).join(' · ')}</p>
                  </div>
                  {photo && (
                    <button type="button" onClick={() => setLarge(photo)} aria-label={t('photo.open')} className="h-16 w-16 shrink-0 overflow-hidden rounded-control border border-line bg-fill">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo} alt="" className="h-full w-full object-cover" />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>
        </div>

        {!isDriver && (
          <div className="flex flex-wrap gap-3 pt-2">
            {unit.is_active && unit.qr_token && <button onClick={() => setOpen('sticker')} className={outlineButton}><QrCode size={20} aria-hidden /> {t('sticker.one')}</button>}
            <button onClick={() => setOpen('edit')} className={outlineButton}>{t('unit.edit')}</button>
            <button onClick={() => setActive(!unit.is_active)} className={outlineButton}>{t(unit.is_active ? 'truck.remove' : 'truck.putBack')}</button>
          </div>
        )}
      </div>

      <Lightbox src={large} onClose={() => setLarge(null)} />
      {open === 'sticker' && <StickerForm units={onMap} onClose={() => setOpen(null)} />}
      {open === 'edit' && <UnitForm unit={unit} customers={customers} onClose={() => setOpen(null)} onSave={saveEdit} />}
      {placeForm}
      {open === 'days' && clock && <ServiceDaysForm unit={{ id, own: clock.from === 'unit' }} days={clock.every} usual={usual.days} onClose={() => setOpen(null)} onSaved={async () => { setOpen(null); setNotice({ text: t('unit.saved') }); await load() }} />}
      {open === 'pin' && out && <SpotForm title={t('unit.whereOne')} name={[unit.number, unit.customer_name].filter(Boolean).join(' · ')} address={unit.address} spot={unit.lat === null || unit.lng === null ? null : { lat: unit.lat, lng: unit.lng }} near={yard} onClose={() => setOpen(null)} onSave={spot => record('spot', { spot })} />}
    </div>
  )
}
