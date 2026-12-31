'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { AppLoader } from '@/components/AppLoader'
import { addressOf, directionsTo, type DriverStop } from '@/components/driver/StopList'
import { AddUnits } from '@/components/route/AddUnits'
import { RouteMap } from '@/components/route/RouteMap'
import { SpotForm } from '@/components/route/SpotForm'
import { BusinessForm } from '@/components/setup/BusinessForm'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { outlineButton, primaryButton, smallButton } from '@/components/ui/buttons'
import { useUnits } from '@/components/units/useUnits'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { BUSINESS_SAVED, loadBusiness, type Business } from '@/lib/business'
import { addServiceStops, canPlan, cancelStops, clearRoute, isLeft, loadTodayStops, moveStop, needsPlan, planRoute, spotOf } from '@/lib/day-route'
import { formatTime } from '@/lib/format'
import { jobSummary } from '@/lib/jobs'
import { miles, routeMiles } from '@/lib/route'
import { byTime } from '@/lib/stops'
import { createClient } from '@/lib/supabase/client'
import { isOut, unitsAtJob, type Spot, type Unit } from '@/lib/units'

const milesText = (count: number) => (count < 10 ? count.toFixed(1) : String(Math.round(count)))

/** Today's stops in the best order, starting and ending at the yard. */
export default function RoutePage() {
  const { profile, accountType } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const isSolo = accountType === 'solo'
  const isOffice = !!profile && profile.role !== 'driver'
  const unitsNow = useUnits(isSolo ? profile?.company_id : null)
  const [stops, setStops] = useState<DriverStop[] | null>(null)
  const [business, setBusiness] = useState<Business | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ text: string; bad?: boolean; undo?: () => void } | null>(null)
  const [settingYard, setSettingYard] = useState(false)
  const [fixing, setFixing] = useState<DriverStop | null>(null)
  const [adding, setAdding] = useState(false)
  const started = useRef(false)

  useEffect(() => {
    if (!profile || started.current) return
    started.current = true
    load().then(loaded => {
      // "Plan my route" on Today leads here
      if (loaded?.yard && needsPlan(loaded.stops) && new URLSearchParams(window.location.search).has('plan')) plan()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id])

  useEffect(() => {
    const onSaved = () => load()
    window.addEventListener(BUSINESS_SAVED, onSaved)
    return () => window.removeEventListener(BUSINESS_SAVED, onSaved)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id])

  async function load() {
    const [loaded, about] = await Promise.all([loadTodayStops(supabase, profile!.id), loadBusiness(supabase, profile!.company_id)])
    setFailed(!loaded || !about)
    if (!loaded || !about) return null
    setStops(loaded)
    if (about !== 'missing') setBusiness(about)
    return { stops: loaded, yard: about !== 'missing' && about.yard_lat !== null }
  }

  async function plan(): Promise<boolean> {
    setBusy(true)
    setNotice(null)
    const result = await planRoute()
    if (result === 'ok') await load()
    else setNotice({ text: t(result === 'no_yard' ? 'route.needYard' : 'route.failed'), bad: true })
    setBusy(false)
    return result === 'ok'
  }

  async function backToTime() {
    setBusy(true)
    const saved = await clearRoute()
    if (saved) await load()
    setNotice(saved ? { text: t('route.byTime') } : { text: t('stop.saveError'), bad: true })
    setBusy(false)
  }

  async function fixSpot(stop: DriverStop, spot: Spot) {
    if (!(await moveStop(stop.id, spot))) return false
    await plan()
    return true
  }

  async function addUnits(units: Unit[]) {
    const ids = await addServiceStops(supabase, profile!, units, t('job.service'))
    if (!ids) return false
    if (await plan()) {
      setNotice({
        text: t(ids.length === 1 ? 'route.addedOne' : 'route.addedMany').replace('{count}', String(ids.length)),
        undo: async () => {
          const undone = await cancelStops(supabase, ids)
          if (undone) await plan()
          setNotice({ text: t(undone ? 'unit.undone' : 'stop.saveError'), bad: !undone })
        },
      })
    }
    await load()
    return true
  }

  const lat = business?.yard_lat ?? null
  const lng = business?.yard_lng ?? null
  const yard = useMemo(() => (lat === null || lng === null ? null : { lat, lng }), [lat, lng])
  const pins = useMemo(() => (stops ?? []).flatMap((stop, i) => {
    const spot = spotOf(stop)
    return spot ? [{ ...spot, number: i + 1, name: stop.clients?.name ?? stop.client_name ?? t('stop.customer'), done: !isLeft(stop) }] : []
  }), [stops, t])

  /** Units that are out and not already part of a stop today. */
  const canAdd = useMemo(() => {
    if (!unitsNow || !stops) return []
    const covered = new Set(stops.filter(stop => stop.job_type === 'service').flatMap(stop => unitsAtJob(unitsNow.units, { clientId: stop.client_id, customer: stop.clients?.name ?? stop.client_name, address: addressOf(stop) })).map(unit => unit.id))
    return unitsNow.units.filter(unit => isOut(unit) && !covered.has(unit.id))
  }, [unitsNow, stops])

  if (failed && !stops) {
    return (
      <div className="p-4"><Card>
        <p className="mb-5 text-lg text-ink">{t('home.loadError')}</p>
        <button onClick={load} className={primaryButton}>{t('home.tryAgain')}</button>
      </Card></div>
    )
  }
  if (!stops) return <AppLoader />

  const left = stops.filter(isLeft)
  const next = left[0]
  const planned = canPlan(stops) && left.length > 0 && left.every(stop => stop.route_order !== null)
  const missing = left.filter(stop => !spotOf(stop))
  const total = yard && pins.length > 0 ? routeMiles(yard, pins, yard) : null
  // Only worth saying before the first stop is done, when the whole day can still be compared
  const byClock = [...stops].sort(byTime).map(spotOf).filter(spot => spot !== null)
  const saves = planned && total !== null && left.length === stops.length ? routeMiles(yard!, byClock, yard!) - total : 0
  const go = next && (directionsTo(next, addressOf(next)) ?? `/driver/stop/${next.id}`)

  return (
    <div className="space-y-4 p-4 pb-28 md:p-6 md:pb-28 lg:px-10 lg:pt-9">
      <Link href="/driver" className="-ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-base font-semibold text-ink"><ArrowLeft size={22} aria-hidden /> {t('sidebar.today')}</Link>
      <PageHeader
        title={t('route.title')}
        subtitle={[t(stops.length === 1 ? 'route.stop' : 'route.stops').replace('{count}', String(stops.length)), planned && total !== null && t('route.miles').replace('{count}', milesText(total))].filter(Boolean).join(' · ')}
      />

      {notice && (
        <div role={notice.bad ? 'alert' : 'status'} className="flex items-center justify-between gap-3 rounded-control border border-line bg-white px-4 py-2.5">
          <p className={`text-base font-semibold ${notice.bad ? 'text-alert' : 'text-ink'}`}>{notice.text}</p>
          {notice.undo && <button onClick={notice.undo} disabled={busy} className={smallButton}>{t('stop.undo')}</button>}
        </div>
      )}
      {saves >= 0.5 && !busy && <p className="rounded-control bg-ok px-4 py-3 text-base font-semibold text-white">{t('route.saves').replace('{count}', milesText(saves))}</p>}

      <div className={yard ? 'space-y-4 lg:grid lg:grid-cols-[3fr_2fr] lg:items-start lg:gap-5 lg:space-y-0' : 'space-y-4'}>
      {yard && <div className="lg:sticky lg:top-6"><RouteMap yard={yard} pins={pins} /></div>}
      <div className="min-w-0 space-y-4">
      {!yard ? (
        <Card title={t('route.yardTitle')}>
          <p className="text-base text-ink">{t(isOffice ? 'route.yardText' : 'route.askOffice')}</p>
          {isOffice && business && <button onClick={() => setSettingYard(true)} className={`${primaryButton} mt-4 w-full`}>{t('home.setYard')}</button>}
        </Card>
      ) : (
        <>
          {planned && go && !busy
            ? go.startsWith('/') ? <Link href={go} className={`${primaryButton} min-h-12 w-full`}>{t('route.open')}</Link>
              : <a href={go} target="_blank" rel="noopener noreferrer" className={`${primaryButton} min-h-12 w-full`}>{t(left.length === stops.length ? 'route.start' : 'route.nextStop')}</a>
            : canPlan(stops) && left.length > 1 && <button onClick={plan} disabled={busy} className={`${primaryButton} min-h-12 w-full`}>{t(busy ? 'route.planning' : 'route.plan')}</button>}
        </>
      )}

      {planned && missing.length > 0 && <p className="text-base font-semibold text-alert">{t(missing.length === 1 ? 'route.missingOne' : 'route.missingMany').replace('{count}', String(missing.length))}</p>}

      {stops.length === 0 ? <p className="rounded-card border border-line bg-white p-5 text-base text-muted">{t('stop.noneToday')}</p> : (
        <ol className="overflow-hidden rounded-card border border-line bg-white">
          {stops.map((stop, i) => {
            const spot = spotOf(stop)
            const before = stops.slice(0, i).map(spotOf).filter(s => s !== null).at(-1) ?? yard
            const done = !isLeft(stop)
            return (
              <li key={stop.id} className="flex items-start gap-3 border-b border-line p-4 last:border-b-0">
                <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[15px] font-bold ${done ? 'bg-ok text-white' : spot ? 'bg-ink text-white' : 'bg-fill text-ink'}`}>{done ? '✓' : i + 1}</span>
                <div className="min-w-0 flex-1">
                  <Link href={`/driver/stop/${stop.id}`} className="block">
                    <span className={`block break-words text-base font-semibold ${done ? 'text-muted' : 'text-ink'}`}>{stop.clients?.name ?? stop.client_name ?? t('stop.customer')}{done && <span className="sr-only"> ({t('stop.done')})</span>}</span>
                    <span className="block break-words text-[15px] text-muted">{[jobSummary(stop, t), stop.scheduled_time && `${t('stop.arrive')} ${formatTime(stop.scheduled_time)}`].filter(Boolean).join(' · ')}</span>
                    {addressOf(stop) && <span className="block break-words text-[15px] text-muted">{addressOf(stop)}</span>}
                  </Link>
                  {!done && yard && canPlan(stops) && (spot || planned) && (
                    <button onClick={() => setFixing(stop)} disabled={busy} className={`min-h-9 text-[15px] font-semibold underline underline-offset-4 pointer-coarse:min-h-11 ${spot ? 'text-ink' : 'text-alert'}`}>{t(spot ? 'route.wrongSpot' : 'route.putOnMap')}</button>
                  )}
                </div>
                {spot && before && <span className="shrink-0 pt-1.5 text-[15px] text-muted">{milesText(miles(before, spot))} mi</span>}
              </li>
            )
          })}
        </ol>
      )}

      {yard && (stops.length === 0 || canPlan(stops)) && canAdd.length > 0 && <button onClick={() => setAdding(true)} disabled={busy} className={`${outlineButton} w-full`}>{t('route.add')}</button>}
      {planned && yard && (
        <div className="flex flex-wrap justify-center gap-x-6">
          {left.length > 1 && <button onClick={plan} disabled={busy} className="min-h-11 text-[15px] font-semibold text-ink underline underline-offset-4">{t(busy ? 'route.planning' : 'route.again')}</button>}
          <button onClick={backToTime} disabled={busy} className="min-h-11 text-[15px] font-semibold text-ink underline underline-offset-4">{t('route.useTime')}</button>
        </div>
      )}
      {total !== null && <p className="text-center text-[15px] text-muted">{t('route.note')}</p>}
      </div>
      </div>

      {settingYard && business && <BusinessForm yardOnly business={business} onClose={() => setSettingYard(false)} />}
      {fixing && yard && <SpotForm name={fixing.clients?.name ?? fixing.client_name ?? t('stop.customer')} address={addressOf(fixing)} spot={spotOf(fixing)} near={yard} onClose={() => setFixing(null)} onSave={spot => fixSpot(fixing, spot)} />}
      {adding && unitsNow && <AddUnits units={canAdd} clocks={unitsNow.clocks} onClose={() => setAdding(false)} onAdd={addUnits} />}
    </div>
  )
}
