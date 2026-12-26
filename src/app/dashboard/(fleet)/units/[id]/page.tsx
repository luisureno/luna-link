'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { AppLoader } from '@/components/AppLoader'
import { Card } from '@/components/ui/Card'
import { outlineButton, primaryButton, smallButton } from '@/components/ui/buttons'
import { chip } from '@/components/trucks/styles'
import { PlaceForm } from '@/components/units/PlaceForm'
import { UnitForm, type UnitFormValues } from '@/components/units/UnitForm'
import { UnitMap } from '@/components/units/UnitMap'
import { formatDate, formatDateTime, mapsUrl } from '@/lib/format'
import { currentSpot, recordUnits, undoUnits, unitState, unitStateChip, type Place, type Spot, type Unit, type UnitAction } from '@/lib/units'
import { daysOverdue, loadRepeats, type RepeatJob } from '@/lib/repeats'
import type { Client } from '@/types'

interface UnitEvent {
  id: number
  action: UnitAction | 'added'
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
  const [unit, setUnit] = useState<Unit | null>(null)
  const [events, setEvents] = useState<UnitEvent[]>([])
  const [repeats, setRepeats] = useState<RepeatJob[]>([])
  const [customers, setCustomers] = useState<Client[]>([])
  const [loadFailed, setLoadFailed] = useState(false)
  const [open, setOpen] = useState<'edit' | 'place' | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null)

  const companyId = profile?.company_id
  const base = accountType === 'solo' ? '/dashboard/solo/units' : '/dashboard/units'
  const onMap = useMemo(() => (unit ? [unit] : []), [unit])

  useEffect(() => {
    if (companyId) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, id])

  async function load() {
    const [unitRes, eventsRes, customersRes, loadedRepeats] = await Promise.all([
      supabase.from('units').select('*').eq('company_id', companyId!).eq('id', id).single(),
      supabase.from('unit_events').select('id, action, customer_name, address, created_at, users(full_name)').eq('unit_id', id).order('id', { ascending: false }).limit(HISTORY),
      supabase.from('clients').select('*').eq('company_id', companyId!).order('name'),
      loadRepeats(supabase, companyId!),
    ])
    if (unitRes.error || eventsRes.error || customersRes.error || !loadedRepeats) {
      setLoadFailed(true)
      return
    }
    setLoadFailed(false)
    setUnit(unitRes.data as Unit)
    setEvents(eventsRes.data as unknown as UnitEvent[])
    setCustomers(customersRes.data)
    setRepeats(loadedRepeats)
  }

  async function record(action: UnitAction, more: { place?: Place; spot?: Spot } = {}): Promise<boolean> {
    const batch = crypto.randomUUID()
    setSaving(true)
    const saved = await recordUnits(supabase, { batch, unitIds: [id], action, ...more })
    if (saved) {
      setOpen(null)
      setNotice({ text: t(`unit.did.${action}`), undo: () => undo(batch) })
      await load()
    } else {
      setNotice({ text: t('stop.saveError') })
    }
    setSaving(false)
    return saved
  }

  async function undo(batch: string) {
    const result = await undoUnits(supabase, batch)
    if (result === 'failed') return setNotice({ text: t('stop.saveError'), undo: () => undo(batch) })
    setNotice({ text: t(result === 'ok' ? 'unit.undone' : 'unit.undoLate') })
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

  const backLink = <Link href={base} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1.5 px-2 text-base font-semibold text-ink"><ArrowLeft size={22} aria-hidden /> {t('units.title')}</Link>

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
  if (!unit) return <AppLoader />

  const state = unitState(unit)
  const out = !!unit.out_since
  const late = unit.is_active ? daysOverdue(unit, repeats) : 0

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
        <div role="status" className="mb-5 flex min-h-14 items-center justify-between gap-4 rounded-control border border-line bg-white px-4 py-2">
          <p className="text-base font-semibold text-ink">{notice.text}</p>
          {notice.undo && <button onClick={notice.undo} className={smallButton}>{t('stop.undo')}</button>}
        </div>
      )}

      <div className="space-y-4">
        <Card title={t('unit.whereNow')}>
          {out ? (
            <>
              <p className="break-words text-lg font-semibold text-ink">{unit.customer_name}</p>
              {unit.address && <a href={mapsUrl(unit.address)} target="_blank" rel="noopener noreferrer" className="inline-block break-words py-1 text-base text-ink underline underline-offset-2">{unit.address}</a>}
              <p className="text-base text-muted">{t('unit.since').replace('{date}', formatDate(unit.out_since))}</p>
            </>
          ) : <p className="text-lg text-ink">{t('unit.state.yard')}</p>}
          <p className="text-base text-muted">{unit.last_serviced_at ? t('unit.lastService').replace('{date}', formatDate(unit.last_serviced_at)) : t('unit.neverServiced')}</p>
          {late > 0 && <p className="text-base font-semibold text-alert">{t(late === 1 ? 'unit.lateOne' : 'unit.lateDays').replace('{count}', String(late))}</p>}
          {out && unit.lat !== null && <UnitMap units={onMap} base={base} className="mt-4 h-[240px]" />}
          {out && unit.is_active && (
            <div className="mt-4 flex flex-wrap gap-3">
              <button onClick={() => record('picked_up')} disabled={saving} className={outlineButton}>{t('unit.backToYard')}</button>
              <button onClick={() => setOpen('place')} disabled={saving} className={outlineButton}>{t('unit.move')}</button>
              <button onClick={saveSpot} disabled={saving} className={outlineButton}>{t('unit.useMySpot')}</button>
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

        <Card title={t('unit.history')}>
          <ul className="divide-y divide-line">
            {events.map(event => (
              <li key={event.id} className="py-2.5 first:pt-0 last:pb-0">
                <p className="break-words text-base font-semibold text-ink">{[t(`unit.did.${event.action}`).replace(/\.$/, ''), event.customer_name].filter(Boolean).join(' · ')}</p>
                {event.address && <p className="break-words text-[15px] text-muted">{event.address}</p>}
                <p className="text-[15px] text-muted">{[formatDateTime(event.created_at), event.users?.full_name].filter(Boolean).join(' · ')}</p>
              </li>
            ))}
          </ul>
        </Card>

        <div className="flex flex-wrap gap-3 pt-2">
          <button onClick={() => setOpen('edit')} className={outlineButton}>{t('unit.edit')}</button>
          <button onClick={() => setActive(!unit.is_active)} className={outlineButton}>{t(unit.is_active ? 'truck.remove' : 'truck.putBack')}</button>
        </div>
      </div>

      {open === 'edit' && <UnitForm unit={unit} customers={customers} onClose={() => setOpen(null)} onSave={saveEdit} />}
      {open === 'place' && <PlaceForm customers={customers} onClose={() => setOpen(null)} onSave={place => record('delivered', { place })} />}
    </div>
  )
}
