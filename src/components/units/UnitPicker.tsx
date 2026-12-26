'use client'

import { useState } from 'react'
import { choice, choiceOff, choiceOn, field } from '@/components/trucks/styles'
import { useLanguage } from '@/context/LanguageContext'
import type { Unit } from '@/lib/units'

interface UnitPickerProps {
  /** Shown first: the ones this job is most likely about. */
  likely: Unit[]
  all: Unit[]
  picked: string[]
  /** How many the job asks for. */
  wanted: number | null
  onChange: (ids: string[]) => void
}

const SHOWN = 12

/** Taps on or off which units a job was done on. */
export function UnitPicker({ likely, all, picked, wanted, onChange }: UnitPickerProps) {
  const { t } = useLanguage()
  const [search, setSearch] = useState('')
  const [everything, setEverything] = useState(likely.length === 0)

  const wantedText = search.trim().toLowerCase()
  const matches = (wantedText || everything ? all : likely).filter(u => !wantedText || u.number.toLowerCase().includes(wantedText))
  // Picked ones stay in view whatever is typed
  const rows = [...all.filter(u => picked.includes(u.id)), ...matches.filter(u => !picked.includes(u.id)).slice(0, SHOWN)]
  const hidden = matches.filter(u => !picked.includes(u.id)).length - SHOWN

  return (
    <section className="space-y-3 rounded-card border border-line bg-white p-4">
      <div>
        <h2 className="text-lg font-bold text-ink">{t('unit.which')}</h2>
        <p aria-live="polite" className="text-base text-muted">
          {wanted ? t('unit.pickedOf').replace('{count}', String(picked.length)).replace('{total}', String(wanted)) : t('unit.picked').replace('{count}', String(picked.length))}
        </p>
      </div>
      {all.length > SHOWN && <input type="search" inputMode="search" value={search} onChange={e => setSearch(e.target.value)} aria-label={t('unit.search')} placeholder={t('unit.search')} className={field} />}
      <div className="grid grid-cols-2 gap-2.5">
        {rows.map(unit => {
          const on = picked.includes(unit.id)
          return (
            <label key={unit.id} className={`${choice} gap-2.5 ${on ? choiceOn : choiceOff}`}>
              <input type="checkbox" checked={on} onChange={() => onChange(on ? picked.filter(id => id !== unit.id) : [...picked, unit.id])} className="h-5 w-5 shrink-0 accent-ink" />
              <span className="min-w-0">
                <span className="block break-words">{unit.number}</span>
                <span className="block break-words text-sm font-normal text-muted">{t(`unit.${unit.kind}`)}</span>
              </span>
            </label>
          )
        })}
      </div>
      {rows.length === 0 && <p className="text-base text-muted">{t('unit.noMatch')}</p>}
      {hidden > 0 && <p className="text-[15px] text-muted">{t('unit.moreHidden').replace('{count}', String(hidden))}</p>}
      {!everything && !wantedText && all.length > likely.length && (
        <button type="button" onClick={() => setEverything(true)} className="min-h-11 text-base font-semibold text-ink underline underline-offset-4">{t('unit.showAll')}</button>
      )}
    </section>
  )
}
