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
import { CityMap } from '@/components/units/CityMap'
import { MAX_NEW_UNITS, UNIT_KINDS, inYard, isOut, loadUnits, unitState, unitStateChip, type Unit, type UnitKind } from '@/lib/units'
import { loadRepeats, type RepeatJob } from '@/lib/repeats'
import { clockChip, clockText, clockWord, clocksOf, loadUsualDays, type UsualDays } from '@/lib/service-clock'
import type { Client } from '@/types'

const FILTERS = ['all', 'out', 'yard', 'soon', 'overdue', 'work'] as const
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
  const [usual, setUsual] = useState<UsualDays | null>(null)
  const [repeats, setRepeats] = useState<RepeatJob[]>([])
  const [customers, setCustomers] = useState<Client[]>([])
  const [loadFailed, setLoadFailed] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [kind, setKind] = useState<UnitKind | 'all'>('all')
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
    // Today links straight to the overdue ones, to one kind in the yard, and to adding the units they said they have
    const query = new URLSearchParams(window.location.search)
    if (query.has('overdue')) setFilter('overdue')
    if (query.has('yard')) setFilter('yard')
    const wantedKind = UNIT_KINDS.find(value => value === query.get('kind'))
    if (wantedKind) setKind(wantedKind)
    const add = Number(query.get('add'))
    if (Number.isInteger(add) && add > 0) setAdding(Math.min(add, MAX_NEW_UNITS))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId])

  async function load(): Promise<Unit[] | null> {
    const [loaded, people, loadedRepeats, days] = await Promise.all([
      loadUnits(supabase, companyId!),
      supabase.from('clients').select('*').eq('company_id', companyId!).order('name'),
      loadRepeats(supabase, companyId!),
      loadUsualDays(supabase, companyId!),
    ])
    if (!loaded || people.error || !loadedRepeats || !days) {
      setLoadFailed(true)
      return null
    }
    setLoadFailed(false)
    setUnits(loaded)
    setCustomers(people.data)
    setRepeats(loadedRepeats)
    setUsual(days)
    return loaded
  }

  const clocks = useMemo(() => clocksOf(units ?? [], repeats, usual?.days ?? 0), [units, repeats, usual])
  const fits: Record<Filter, (unit: Unit) => boolean> = {
    all: () => true,
    out: isOut,
    yard: inYard,
    soon: unit => clocks.get(unit.id)?.state === 'soon',
    overdue: unit => clocks.get(unit.id)?.state === 'late',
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
  if (!units || !usual) return <AppLoader />

  const wanted = search.trim().toLowerCase()
  // A kind that is all gone would leave an empty page
  const kinds = UNIT_KINDS.filter(value => units.some(unit => unit.kind === value))
  const ofKind = kind === 'all' || !kinds.includes(kind) ? units : units.filter(unit => unit.kind === kind)
  const matches = ofKind.filter(fits[filter]).filter(u => !wanted || [u.number, u.customer_name, u.address].some(text => text?.toLowerCase().includes(wanted)))
  // The one that waited longest is the one to do first
  if (filter === 'soon' || filter === 'overdue') matches.sort((a, b) => clocks.get(a.id)!.left - clocks.get(b.id)!.left)
  const shown = (list: Unit[]) => (showAll ? list : list.slice(0, SHOWN))
  const lost = matches.filter(unit => unit.condition === 'lost')
  const columns = [
    { key: 'out', label: t('unit.filter.out'), list: matches.filter(isOut) },
    { key: 'yard', label: t('unit.filter.yard'), list: matches.filter(inYard) },
    ...(lost.length > 0 ? [{ key: 'lost', label: t('unit.state.lost'), list: lost }] : []),
  ]
  const noSpot = matches.filter(u => isOut(u) && u.lat === null).length

  function row(unit: Unit) {
    const clock = clocks.get(unit.id)
    const state = unitState(unit)
    return (
      <Link key={unit.id} href={`${base}/${unit.id}`} className="flex items-center gap-3 rounded-control border border-line bg-white p-4 hover:bg-fill/50">
        <div className="min-w-0 flex-1">
          <p className="break-words text-lg font-semibold leading-snug text-ink">{unit.number}</p>
          <p className="break-words text-[15px] text-muted">{[t(`unit.${unit.kind}`), unit.customer_name].filter(Boolean).join(' · ')}</p>
          {unit.address && <p className="break-words text-[15px] text-muted">{unit.address}</p>}
          {clock && <p className={`text-[15px] font-semibold ${clock.state === 'late' ? 'text-alert' : 'text-ink'}`}>{clockText(clock, t)}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {clock && clock.state !== 'good' && <span className={`${chip} ${clockChip[clock.state]}`}>{t(clockWord[clock.state])}</span>}
          {unit.condition !== 'ok' && <span className={`${chip} ${unitStateChip[state]}`}>{t(`unit.state.${state}`)}</span>}
        </div>
        <ChevronRight size={22} aria-hidden className="shrink-0 text-muted" />
      </Link>
    )
  }

  const seeAll = (list: Unit[], className: string) => !showAll && list.length > SHOWN && (
    <button type="button" onClick={() => setShowAll(true)} className={`${outlineButton} ${className}`}>{t('unit.seeAll').replace('{count}', String(list.length))}</button>
  )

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
                {t(`unit.filter.${value}`)} {ofKind.filter(fits[value]).length}
              </button>
            ))}
          </div>
          <div className="mb-5 flex flex-wrap gap-2.5">
            <input type="search" value={search} onChange={e => { setSearch(e.target.value); setShowAll(false) }} aria-label={t('unit.searchAll')} placeholder={t('unit.searchAll')} className={`${field} !w-auto min-w-0 flex-[1_1_100%] sm:flex-1`} />
            <select value={kinds.includes(kind as UnitKind) ? kind : 'all'} onChange={e => { setKind(e.target.value as UnitKind | 'all'); setShowAll(false) }} aria-label={t('unit.kind')} className={`${field} !w-auto min-w-0 flex-1 font-semibold sm:flex-none`}>
              <option value="all">{t('unit.allKinds')}</option>
              {kinds.map(value => <option key={value} value={value}>{t(`unit.${value}`)} ({units.filter(unit => unit.kind === value).length})</option>)}
            </select>
            <button type="button" onClick={() => setView(view === 'list' ? 'map' : 'list')} className={`${outlineButton} shrink-0`}>{t(view === 'list' ? 'unit.map' : 'unit.list')}</button>
          </div>

          {view === 'map' && (
            <Card>
              {matches.some(u => u.lat !== null) ? <CityMap units={matches} base={base} clocks={clocks} className="h-[60vh] min-h-[320px]" /> : <p className="text-base text-muted">{t('unit.noSpots')}</p>}
              {noSpot > 0 && <p className="mt-3 text-[15px] text-muted">{t(noSpot === 1 ? 'unit.noSpotOne' : 'unit.noSpotCount').replace('{count}', String(noSpot))}</p>}
            </Card>
          )}

          {view === 'list' && (matches.length === 0 ? <Card><p className="text-lg text-muted">{t('unit.noMatch')}</p></Card> : filter === 'all' ? (
            <div className={`grid gap-4 md:grid-cols-2 md:items-start lg:gap-5 ${columns.length > 2 ? 'xl:grid-cols-3' : ''}`}>
              {columns.map(({ key, label, list }) => (
                <Card key={key} title={label} aside={<span className="text-base font-semibold text-muted">{list.length}</span>}>
                  {list.length === 0 ? <p className="text-base text-muted">{t('unit.noneHere')}</p> : <div className="space-y-2.5">{shown(list).map(row)}</div>}
                  {seeAll(list, 'mt-3 w-full')}
                </Card>
              ))}
            </div>
          ) : (
            <div className="fill-grid">
              {shown(matches).map(row)}
              {seeAll(matches, 'col-span-full')}
            </div>
          ))}
        </>
      )}

      {stickersFor && <StickerForm units={stickersFor} onClose={() => setStickersFor(null)} />}
      {adding !== null && <UnitForm startCount={adding} offerStickers={units.length === 0 || !!units[0].qr_token} customers={customers} onClose={() => setAdding(null)} onSave={addUnits} />}
    </div>
  )
}
