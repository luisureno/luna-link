'use client'

import { useState } from 'react'
import { Check } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { choice, choiceOff, choiceOn, field, fieldLabel } from '@/components/trucks/styles'
import { useLanguage } from '@/context/LanguageContext'
import { CHECK_IDEAS, SUPPLY_IDEAS, englishText, itemKey, type CheckLists } from '@/lib/trucks'

const MAX_ITEMS = 30

interface SectionProps {
  title: string
  prefix: 'check' | 'supply'
  ideas: string[]
  picked: string[]
  onPick: (items: string[]) => void
  typed: string
  onType: (text: string) => void
}

/** The list with whatever is typed in the box added, skipping repeats. Typing one of the ideas picks that idea. */
function withTyped(items: string[], typed: string, ideas: string[]): string[] {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  const text = typed.trim()
  const name = ideas.find(idea => same(idea, text)) ?? text
  if (!name || items.length >= MAX_ITEMS || items.some(i => same(i, name))) return items
  return [...items, name]
}

const ideaTexts = (prefix: 'check' | 'supply', keys: string[]) => keys.map(key => englishText(`${prefix}.${key}`))

/** Ideas to tap on or off, and a box to add your own. */
function Section({ title, prefix, ideas, picked, onPick, typed, onType }: SectionProps) {
  const { t } = useLanguage()
  const ideaNames = ideaTexts(prefix, ideas)
  // Added items stay in view after they are tapped off, so a wrong tap is easy to undo
  const [own, setOwn] = useState(picked.filter(item => !ideaNames.includes(item)))
  const rows = [...ideaNames, ...own]

  function add() {
    const next = withTyped(picked, typed, rows)
    const added = next.filter(item => !picked.includes(item) && !rows.includes(item))
    setOwn([...own, ...added])
    onPick(next)
    onType('')
  }

  return (
    <section>
      <h3 className="mb-3 text-lg font-bold text-ink">{title}</h3>
      <div className="space-y-2">
        {rows.map(item => {
          const on = picked.includes(item)
          const key = itemKey(prefix, item)
          return (
            <label key={item} className={`${choice} gap-3 ${on ? choiceOn : choiceOff}`}>
              <input type="checkbox" checked={on} onChange={() => onPick(on ? picked.filter(i => i !== item) : [...picked, item])} className="sr-only" />
              <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 ${on ? 'border-ink bg-ink text-white' : 'border-[#D0D0CB]'}`}>{on && <Check size={16} />}</span>
              <span className="min-w-0 break-words">{key ? t(`${prefix}.${key}`) : item}</span>
            </label>
          )
        })}
      </div>
      <form onSubmit={e => { e.preventDefault(); add() }} className="mt-4">
        <label htmlFor={`add-${prefix}`} className={fieldLabel}>{t('list.add')}</label>
        <div className="flex gap-2.5">
          <input id={`add-${prefix}`} value={typed} onChange={e => onType(e.target.value)} maxLength={60} autoComplete="off" className={`${field} min-w-0`} />
          <button type="submit" className={outlineButton}>{t('list.addButton')}</button>
        </div>
      </form>
    </section>
  )
}

interface CheckListFormProps {
  lists: CheckLists
  onClose: () => void
  /** Returns false when it did not save. */
  onSave: (truck: string[], supplies: string[]) => Promise<boolean>
}

/** Where a company picks what gets checked before driving. Nothing is picked for them. */
export function CheckListForm({ lists, onClose, onSave }: CheckListFormProps) {
  const { t } = useLanguage()
  const [truck, setTruck] = useState(lists.truck ?? [])
  const [supplies, setSupplies] = useState(lists.supplies ?? [])
  const [truckText, setTruckText] = useState('')
  const [supplyText, setSupplyText] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  async function save() {
    const allTruck = withTyped(truck, truckText, ideaTexts('check', CHECK_IDEAS))
    const allSupplies = withTyped(supplies, supplyText, ideaTexts('supply', SUPPLY_IDEAS))
    if (allTruck.length + allSupplies.length === 0) return setMessage(t('list.needOne'))
    setMessage('')
    setSaving(true)
    if (!(await onSave(allTruck, allSupplies))) {
      setMessage(t('stop.saveError'))
      setSaving(false)
    }
  }

  return (
    <Modal title={t('list.title')} onClose={onClose}>
      <div className="space-y-7 p-5">
        <p className="text-base text-muted">{t('list.about')}</p>
        <Section title={t('list.truck')} prefix="check" ideas={CHECK_IDEAS} picked={truck} onPick={setTruck} typed={truckText} onType={setTruckText} />
        <Section title={t('check.suppliesTitle')} prefix="supply" ideas={SUPPLY_IDEAS} picked={supplies} onPick={setSupplies} typed={supplyText} onType={setSupplyText} />
        <div className="space-y-3">
          {message && <p role="alert" className="text-[15px] font-semibold text-alert">{message}</p>}
          <div className="flex gap-3">
            <button type="button" onClick={onClose} className={`${outlineButton} flex-1`}>{t('job.close')}</button>
            <button type="button" onClick={save} disabled={saving} className={`${primaryButton} flex-1`}>{t(saving ? 'stop.saving' : 'list.save')}</button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
