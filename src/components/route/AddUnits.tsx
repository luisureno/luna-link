'use client'

import { useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { useLanguage } from '@/context/LanguageContext'
import { groupByPlace } from '@/lib/day-route'
import { clockChip, clockWord, worst, type Clocks } from '@/lib/service-clock'
import type { Unit } from '@/lib/units'

interface AddUnitsProps {
  units: Unit[]
  /** Units that are late or due soon start out picked. */
  clocks: Clocks
  onClose: () => void
  /** Returns false when it did not save. */
  onAdd: (units: Unit[]) => Promise<boolean>
}

/** Picks units that are out, to service on today's route. */
export function AddUnits({ units, clocks, onClose, onAdd }: AddUnitsProps) {
  const { t } = useLanguage()
  const [picked, setPicked] = useState(() => new Set(units.filter(unit => clocks.has(unit.id) && clocks.get(unit.id)!.state !== 'good').map(unit => unit.id)))
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  // The most urgent first
  const places = groupByPlace(units).map(here => ({ here, clock: worst(here, clocks) })).sort((a, b) => (a.clock?.left ?? Infinity) - (b.clock?.left ?? Infinity) || 0)

  function toggle(here: Unit[], on: boolean) {
    const next = new Set(picked)
    for (const unit of here) if (on) next.add(unit.id); else next.delete(unit.id)
    setPicked(next)
  }

  async function add() {
    setSaving(true)
    setFailed(false)
    if (await onAdd(units.filter(unit => picked.has(unit.id)))) return onClose()
    setFailed(true)
    setSaving(false)
  }

  return (
    <Modal title={t('route.addTitle')} onClose={onClose}>
      <div className="space-y-4 p-5">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base font-semibold text-ink">
          <input type="checkbox" checked={picked.size === units.length} onChange={e => toggle(units, e.target.checked)} className="h-5 w-5 shrink-0 accent-ink" />
          {t('route.pickAll').replace('{count}', String(units.length))}
        </label>
        <div className="max-h-[45dvh] space-y-2 overflow-y-auto">
          {places.map(({ here, clock }) => {
            const on = here.every(unit => picked.has(unit.id))
            return (
              <label key={here[0].id} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-control border px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-ink ${on ? 'border-ink bg-fill' : 'border-line bg-white'}`}>
                <input type="checkbox" checked={on} onChange={e => toggle(here, e.target.checked)} className="h-5 w-5 shrink-0 accent-ink" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-base font-semibold text-ink">{here[0].customer_name ?? t('stop.customer')}</span>
                  <span className="block break-words text-[15px] text-muted">{[here[0].address, here.map(unit => unit.number).join(', ')].filter(Boolean).join(' · ')}</span>
                </span>
                {clock && clock.state !== 'good' && <span className={`shrink-0 rounded-full px-2.5 py-1 text-[13px] font-semibold ${clockChip[clock.state]}`}>{t(clockWord[clock.state])}</span>}
              </label>
            )
          })}
        </div>
        {failed && <p role="alert" className="text-[15px] font-semibold text-alert">{t('stop.saveError')}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={`${outlineButton} flex-1`}>{t('job.close')}</button>
          <button type="button" onClick={add} disabled={picked.size === 0 || saving} className={`${primaryButton} flex-1`}>{t(saving ? 'route.planning' : 'route.addButton')}</button>
        </div>
      </div>
    </Modal>
  )
}
