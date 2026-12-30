'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Plus, QrCode } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { AppLoader } from '@/components/AppLoader'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { chip, field } from '@/components/trucks/styles'
import { StickerForm } from '@/components/stickers/StickerForm'
import { UnitForm, type UnitFormValues } from '@/components/units/UnitForm'
import { useSpots } from '@/components/units/useSpots'
import { UnitMap } from '@/components/units/UnitMap'
import { MAX_NEW_UNITS, inYard, isOut, loadUnits, unitState, unitStateChip, type Unit } from '@/lib/units'
import { daysOverdue, loadRepeats, type RepeatJob } from '@/lib/repeats'
import type { Client } from '@/types'

const FILTERS = ['all', 'out', 'yard', 'overdue', 'work'] as const
type Filter = (typeof FILTERS)[number]

const SHOWN = 25
const NONE: Unit[] = []

export default function UnitsPage() {
  const { profile, accountType } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [saved, setUnits] = useState<Unit[] | null>(null)
  const placed = useSpots(saved ?? NONE)
  const units = saved && placed
  const [repeats, setRepeats] = useState<RepeatJob[]>([])
  const [customers, setCustomers] = useState<Client[]>([])
  const [loadFailed, setLoadFailed] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [view, setView] = useState<'list' | 'map'>('list')
  /** How many new units the open form starts with. Null when it is closed. */
  const [adding, setAdding] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  /** The units to make QR stickers for, while that is open. */
  const [stickersFor, setStickersFor] = useState<Unit[] | null>(null)

  const companyId = profile?.company_id
  const base = accountType === 'solo' ? '/dashboard/solo/units' : '/dashboard/units'

  useEffect(() => {
    if (!companyId) return
    load()
    // Today links straight to the overdue ones, and to adding the units they said they have
    const query = new URLSearchParams(window.location.search)
    if (query.has('overdue')) setFilter('overdue')
    const add = Number(query.get('add'))
    if (Number.isInteger(add) && add > 0) setAdding(Math.min(add, MAX_NEW_UNITS))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId])

  async function load(): Promise<Unit[] | null> {
    const [loaded, people, loadedRepeats] = await Promise.all([
      loadUnits(supabase, companyId!),
      supabase.from('clients').select('*').eq('company_id', companyId!).order('name'),
      loadRepeats(supabase, companyId!),
    ])
    if (!loaded || people.error || !loadedRepeats) {
      setLoadFailed(true)
      return null
    }
    setLoadFailed(false)
    setUnits(loaded)
    setCustomers(people.data)
    setRepeats(loadedRepeats)
    return loaded
  }

  const overdue = useMemo(() => new Set((units ?? []).filter(u => daysOverdue(u, repeats) > 0).map(u => u.id)), [units, repeats])
  const fits: Record<Filter, (unit: Unit) => boolean> = {
    all: () => true,
    out: isOut,
    yard: inYard,
    overdue: unit => overdue.has(unit.id),
    work: unit => unit.condition !== 'ok',
  }

  async function addUnits({ numbers, kind, place, stickers }: UnitFormValues): Promise<'ok' | 'used' | 'failed'> {
    const { error } = await supabase.rpc('add_units', {
      p_numbers: numbers, p_kind: kind, p_customer: place?.customer ?? null, p_client: place?.clientId ?? null, p_address: place?.address ?? null,
    })
    if (error) return error.code === '23505' ? 'used' : 'failed'
    setAdding(null)
    setNotice(numbers.length === 1 ? t('unit.addedOne') : t('unit.added').replace('{count}', String(numbers.length)))
    const loaded = await load()
    const added = (loaded ?? []).filter(u => u.qr_token && numbers.includes(u.number))
    if (stickers && added.length > 0) setStickersFor(added)
    return 'ok'
  }

  if (loadFailed && !units) {
    return (
      <Card>
        <p className="mb-5 text-lg text-ink">{t('unit.loadError')}</p>
        <button onClick={load} className={primaryButton}>{t('home.tryAgain')}</button>
      </Card>
    )
  }
  if (!units) return <AppLoader />

  const wanted = search.trim().toLowerCase()
  const matches = units.filter(fits[filter]).filter(u => !wanted || [u.number, u.customer_name, u.address].some(text => text?.toLowerCase().includes(wanted)))
  const rows = showAll ? matches : matches.slice(0, SHOWN)
  const noSpot = matches.filter(u => isOut(u) && u.lat === null).length

  return (
    <div>
      <PageHeader
        title={t('units.title')}
        subtitle={t('units.subtitle')}
        action={
          <div className="flex flex-wrap gap-3">
            {units[0]?.qr_token && <button onClick={() => setStickersFor(units)} className={outlineButton}><QrCode size={20} aria-hidden /> {t('sticker.title')}</button>}
            <button onClick={() => { setNotice(''); setAdding(1) }} className={primaryButton}><Plus size={20} aria-hidden /> {t('unit.add')}</button>
          </div>
        }
      />

      {notice && <p role="status" className="mb-5 rounded-control border border-line bg-white px-4 py-4 text-base font-semibold text-ink">{notice}</p>}

      {units.length === 0 ? (
        <Card><p className="text-lg text-muted">{t('unit.empty')}</p></Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={t('unit.show')}>
            {FILTERS.map(value => (
              <button
                key={value} type="button" aria-pressed={filter === value} onClick={() => { setFilter(value); setShowAll(false) }}
                className={`min-h-11 rounded-full border px-4 text-[15px] font-semibold ${filter === value ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:bg-fill'}`}
              >
                {t(`unit.filter.${value}`)} {units.filter(fits[value]).length}
              </button>
            ))}
          </div>
          <div className="mb-5 flex gap-2.5">
            <input type="search" value={search} onChange={e => { setSearch(e.target.value); setShowAll(false) }} aria-label={t('unit.searchAll')} placeholder={t('unit.searchAll')} className={`${field} min-w-0`} />
            <button type="button" onClick={() => setView(view === 'list' ? 'map' : 'list')} className={`${outlineButton} shrink-0`}>{t(view === 'list' ? 'unit.map' : 'unit.list')}</button>
          </div>

          {view === 'map' && (
            <Card>
              {matches.some(u => u.lat !== null) ? <UnitMap units={matches} base={base} overdue={overdue} className="h-[60vh] min-h-[320px]" /> : <p className="text-base text-muted">{t('unit.noSpots')}</p>}
              {noSpot > 0 && <p className="mt-3 text-[15px] text-muted">{t(noSpot === 1 ? 'unit.noSpotOne' : 'unit.noSpotCount').replace('{count}', String(noSpot))}</p>}
            </Card>
          )}

          {view === 'list' && (
            <div className="fill-grid">
              {rows.length === 0 && <Card><p className="text-lg text-muted">{t('unit.noMatch')}</p></Card>}
              {rows.map(unit => {
                const state = unitState(unit)
                return (
                  <Link key={unit.id} href={`${base}/${unit.id}`} className="flex items-center gap-3 rounded-card border border-line bg-white p-4 hover:bg-fill/50">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-lg font-semibold leading-snug text-ink">{unit.number}</p>
                      <p className="break-words text-[15px] text-muted">{[t(`unit.${unit.kind}`), unit.customer_name].filter(Boolean).join(' · ')}</p>
                      {unit.address && <p className="break-words text-[15px] text-muted">{unit.address}</p>}
                    </div>
                    {state === 'out' && overdue.has(unit.id)
                      ? <span className={`${chip} bg-alert text-white`}>{t('unit.filter.overdue')}</span>
                      : <span className={`${chip} ${unitStateChip[state]}`}>{t(`unit.state.${state}`)}</span>}
                    <ChevronRight size={22} aria-hidden className="shrink-0 text-muted" />
                  </Link>
                )
              })}
              {rows.length < matches.length && <button type="button" onClick={() => setShowAll(true)} className={`${outlineButton} col-span-full`}>{t('unit.seeAll').replace('{count}', String(matches.length))}</button>}
            </div>
          )}
        </>
      )}

      {stickersFor && <StickerForm units={stickersFor} onClose={() => setStickersFor(null)} />}
      {adding !== null && <UnitForm startCount={adding} offerStickers={units.length === 0 || !!units[0].qr_token} customers={customers} onClose={() => setAdding(null)} onSave={addUnits} />}
    </div>
  )
}
