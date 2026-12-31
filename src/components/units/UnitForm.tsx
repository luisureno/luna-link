'use client'

import { useState } from 'react'
import { findCustomer } from '@/components/jobs/JobForm'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { choice, choiceOff, choiceOn, field, fieldLabel } from '@/components/trucks/styles'
import { PlaceFields } from '@/components/units/PlaceFields'
import { useLanguage } from '@/context/LanguageContext'
import { MAX_NEW_UNITS, UNIT_KINDS, kindOfNumber, numbersFrom, type Place, type Unit, type UnitKind } from '@/lib/units'
import type { Client } from '@/types'

export interface UnitFormValues {
  numbers: string[]
  kind: UnitKind
  /** Null when they are in the yard. */
  place: Place | null
  /** Make QR stickers for them next. */
  stickers: boolean
}

interface UnitFormProps {
  /** Given when changing one unit instead of adding new ones. */
  unit?: Unit
  /** How many to add, when that is already known. */
  startCount?: number
  /** Offer to make QR stickers for new units. */
  offerStickers?: boolean
  customers: Client[]
  onClose: () => void
  /** Says why when it did not save. */
  onSave: (values: UnitFormValues) => Promise<'ok' | 'used' | 'failed'>
}

export function UnitForm({ unit, startCount = 1, offerStickers = false, customers, onClose, onSave }: UnitFormProps) {
  const { t } = useLanguage()
  const [kind, setKind] = useState<UnitKind | null>(unit?.kind ?? null)
  /** They chose the kind themselves, so the number does not change it. */
  const [kindPicked, setKindPicked] = useState(!!unit)
  const [count, setCount] = useState(String(startCount))
  const [first, setFirst] = useState(unit?.number ?? '')
  const [out, setOut] = useState(false)
  const [stickers, setStickers] = useState(true)
  const [place, setPlace] = useState({ customer: '', address: '' })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  const howMany = /^\d{1,3}$/.test(count.trim()) ? Number(count) : 0
  const validCount = howMany >= 1 && howMany <= MAX_NEW_UNITS
  const numbers = first.trim() && validCount ? numbersFrom(first, howMany) : null

  function typeNumber(text: string) {
    setFirst(text)
    if (!kindPicked) setKind(kindOfNumber(text))
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!kind) return setMessage(t('unit.needKind'))
    if (!validCount) return setMessage(t('unit.needCount'))
    if (!first.trim()) return setMessage(t('unit.needNumber'))
    if (!numbers) return setMessage(t('unit.needDigits'))
    if (out && !place.customer.trim()) return setMessage(t('job.needCustomer'))
    setMessage('')
    setSaving(true)
    const result = await onSave({
      numbers, kind, stickers: offerStickers && stickers,
      place: out ? { customer: place.customer.trim(), address: place.address.trim(), clientId: findCustomer(customers, place.customer)?.id ?? null } : null,
    })
    if (result === 'ok') return
    setMessage(t(result === 'used' ? (numbers.length > 1 ? 'unit.usedSome' : 'unit.used') : 'stop.saveError'))
    setSaving(false)
  }

  return (
    <Modal title={t(unit ? 'unit.edit' : 'unit.add')} onClose={onClose}>
      <form onSubmit={save} noValidate className="space-y-5 p-5">
        {!unit && (
          <div>
            <label htmlFor="unit-count" className={fieldLabel}>{t('unit.howMany')}</label>
            <input id="unit-count" inputMode="numeric" autoComplete="off" maxLength={3} className={`${field} !w-28`} value={count} onChange={e => setCount(e.target.value)} onFocus={e => e.target.select()} />
          </div>
        )}
        <div>
          <label htmlFor="unit-number" className={fieldLabel}>{t(!unit && howMany > 1 ? 'unit.firstNumber' : 'unit.number')}</label>
          <input id="unit-number" autoComplete="off" maxLength={24} placeholder="101" className={field} value={first} onChange={e => typeNumber(e.target.value)} />
          {!unit && <p className="mt-1.5 text-[15px] text-muted">{t('unit.letters')}</p>}
          {numbers && numbers.length > 1 && <p className="mt-1.5 break-words text-[15px] text-muted">{t('unit.preview').replace('{first}', numbers[0]).replace('{last}', numbers[numbers.length - 1])}</p>}
        </div>
        <fieldset>
          <legend className={fieldLabel}>{t('unit.kind')}</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {UNIT_KINDS.map(value => (
              <label key={value} className={`${choice} ${kind === value ? choiceOn : choiceOff}`}>
                <input type="radio" name="unit-kind" checked={kind === value} onChange={() => { setKind(value); setKindPicked(true) }} className="sr-only" />
                {t(`unit.${value}`)}
              </label>
            ))}
          </div>
        </fieldset>
        {!unit && (
          <fieldset>
            <legend className={fieldLabel}>{t(howMany > 1 ? 'unit.whereMany' : 'unit.whereOne')}</legend>
            <div className="grid grid-cols-2 gap-2.5">
              {[false, true].map(value => (
                <label key={String(value)} className={`${choice} ${out === value ? choiceOn : choiceOff}`}>
                  <input type="radio" name="unit-where" checked={out === value} onChange={() => setOut(value)} className="sr-only" />
                  {t(value ? 'unit.atCustomer' : 'unit.state.yard')}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {out && <PlaceFields customers={customers} {...place} onChange={setPlace} />}
        {offerStickers && (
          <fieldset>
            <legend className={fieldLabel}>{t(howMany > 1 ? 'sticker.askMany' : 'sticker.askOne')}</legend>
            <div className="grid grid-cols-2 gap-2.5">
              {[true, false].map(value => (
                <label key={String(value)} className={`${choice} ${stickers === value ? choiceOn : choiceOff}`}>
                  <input type="radio" name="unit-stickers" checked={stickers === value} onChange={() => setStickers(value)} className="sr-only" />
                  {t(value ? 'sticker.yes' : 'sticker.notNow')}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {message && <p role="alert" className="text-[15px] font-semibold text-alert">{message}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={`${outlineButton} flex-1`}>{t('job.close')}</button>
          <button type="submit" disabled={saving} className={`${primaryButton} flex-1`}>{t(saving ? 'stop.saving' : 'unit.save')}</button>
        </div>
      </form>
    </Modal>
  )
}
