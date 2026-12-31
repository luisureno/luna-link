'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, MapPin, Plus, TriangleAlert, Truck, Warehouse, type LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Lightbox } from '@/components/ui/Lightbox'
import { Modal } from '@/components/ui/Modal'
import { outlineButton } from '@/components/ui/buttons'
import { WorkRow } from '@/components/units/WorkRow'
import { UNITS_CHANGED } from '@/components/units/useUnits'
import { useLanguage } from '@/context/LanguageContext'
import { loadLatestWork, type UnitWork } from '@/lib/daily-report'
import { formatDateTime } from '@/lib/format'
import { createClient } from '@/lib/supabase/client'
import type { Unit } from '@/lib/units'

/** On the card. The rest is in the pop-up. */
const SHOWN = 2
const MORE = 20
/** How often it looks for something new while the page is on the screen. */
const EVERY = 30_000

/** The same thing always has the same picture and color. */
const LOOK: Record<string, { icon: LucideIcon; row: string; dot: string }> = {
  serviced: { icon: Check, row: 'bg-ok-soft', dot: 'bg-ok text-white' },
  ok: { icon: Check, row: 'bg-ok-soft', dot: 'bg-ok text-white' },
  delivered: { icon: Truck, row: 'bg-next', dot: 'bg-accent text-ink' },
  picked_up: { icon: Warehouse, row: 'bg-blue-soft', dot: 'bg-blue-ink text-white' },
  added: { icon: Plus, row: 'bg-sand', dot: 'bg-ink text-white' },
  spot: { icon: MapPin, row: 'bg-sand', dot: 'bg-ink text-white' },
}
const TROUBLE = { icon: TriangleAlert, row: 'bg-alert-soft', dot: 'bg-alert text-white' }

interface LatestActivityProps {
  companyId: string
  base: string
  /** Looks again when these are loaded again. */
  units: Unit[]
  className?: string
}

/** The last two things done to units, by anyone in the company. Tap it for the rest. */
export function LatestActivity({ companyId, base, units, className = '' }: LatestActivityProps) {
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [work, setWork] = useState<UnitWork[] | 'failed' | null>(null)
  /** How many the pop-up asks for. 0 when it is closed. */
  const [open, setOpen] = useState(0)
  const [large, setLarge] = useState<string | null>(null)
  const newestRef = useRef<UnitWork['id'] | null | undefined>(undefined)
  /** Goes up with every question, so a slow old answer never replaces a newer one. */
  const askedRef = useRef(0)

  const load = useCallback(async () => {
    const asked = ++askedRef.current
    // One more than shown, to know if there are others
    const latest = await loadLatestWork(supabase, companyId, Math.max(SHOWN, open) + 1)
    if (asked !== askedRef.current) return
    // What is already on the screen stays when a later try fails
    setWork(before => latest ?? before ?? 'failed')
    if (!latest) return
    const newest = latest[0]?.id ?? null
    // Someone else did something: the map and the counts are old now too
    if (newestRef.current !== undefined && newestRef.current !== newest) window.dispatchEvent(new Event(UNITS_CHANGED))
    newestRef.current = newest
  }, [supabase, companyId, open])

  useEffect(() => { load() }, [load, units])

  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible') load() }
    const timer = setInterval(look, EVERY)
    document.addEventListener('visibilitychange', look)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look) }
  }, [load])

  const list = Array.isArray(work) ? work : []
  const seeAll = () => setOpen(MORE)
  const did = (item: UnitWork) => [t(`unit.did.${item.action}`).replace(/\.$/, ''), item.customer_name].filter(Boolean).join(' · ')
  const which = (item: UnitWork) => item.units[0].number + (item.units.length > 1 ? ` +${item.units.length - 1}` : '')

  return (
    <Card
      title={t('latest.title')}
      className={`flex flex-col ${className}`}
      aside={list.length > 0 && <button type="button" onClick={seeAll} className="shrink-0 py-1 text-base font-semibold text-ink underline underline-offset-4">{t('home.seeAll')}</button>}
    >
      {work === null ? <div className="h-[138px] animate-pulse rounded-control bg-fill" />
        : work === 'failed' ? <p className="text-base text-muted">{t('week.loadError')}</p>
        : list.length === 0 ? <p className="text-base text-muted">{t('latest.none')}</p>
        : (
          <div className="flex flex-1 flex-col gap-2.5">
            {list.slice(0, SHOWN).map(item => {
              const { icon: Icon, row, dot } = LOOK[item.action] ?? TROUBLE
              return (
              <button key={item.id} type="button" onClick={seeAll} className={`flex min-h-16 flex-1 items-center gap-3 rounded-control px-4 py-2 text-left hover:brightness-95 ${row}`}>
                <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${dot}`}><Icon size={18} /></span>
                <span className="min-w-0 flex-1">
                <span className="line-clamp-1 w-full break-all text-base font-semibold text-ink">{did(item)}</span>
                <span className="line-clamp-1 w-full break-all text-[15px] text-ink/75">{which(item)} · {formatDateTime(item.created_at)}</span>
                </span>
              </button>
              )
            })}
          </div>
        )}
      {open > 0 && (
        <Modal title={t('latest.title')} onClose={() => { if (!large) setOpen(0) }}>
          <div className="p-5">
            <ul className="divide-y divide-line">{list.slice(0, open).map(item => <WorkRow key={item.id} item={item} base={base} when={formatDateTime(item.created_at)} onPhoto={setLarge} />)}</ul>
            {list.length > open && <button type="button" onClick={() => setOpen(open + MORE)} className={`${outlineButton} mt-4 w-full`}>{t('latest.more')}</button>}
          </div>
        </Modal>
      )}
      <Lightbox src={large} onClose={() => setLarge(null)} />
    </Card>
  )
}
