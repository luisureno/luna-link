'use client'

import { useState } from 'react'
import { SpotPicker } from '@/components/setup/SpotPicker'
import { AddressFields } from '@/components/ui/AddressFields'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { useLanguage } from '@/context/LanguageContext'
import { splitAddress } from '@/lib/address'
import type { Close } from '@/lib/geocode'
import type { Spot } from '@/lib/units'

interface SpotFormProps {
  title?: string
  name: string
  address: string | null
  /** Where it is now. Null when it is not on the map yet. */
  spot: Spot | null
  /** Where the map opens then. */
  near: Spot | null
  onClose: () => void
  /** Returns false when it did not save. */
  onSave: (spot: Spot) => Promise<boolean>
}

/** Puts one stop or unit where it really is: find its address, or tap the map. */
export function SpotForm({ title, name, address, spot, near, onClose, onSave }: SpotFormProps) {
  const { t } = useLanguage()
  const [picked, setPicked] = useState(spot)
  const [search, setSearch] = useState(address ?? '')
  /** Where the map opens. Each address found opens it again there. */
  const [start, setStart] = useState<{ at: Spot | null; look?: { at: Spot; zoom: number }; count: number }>({ at: spot, look: near ? { at: near, zoom: 11 } : undefined, count: 0 })
  const [finding, setFinding] = useState(false)
  /** What the search says when it did not find the house. */
  const [answer, setAnswer] = useState<'none' | 'street' | 'town' | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  const { city, state } = splitAddress(search)

  async function find(e: React.FormEvent) {
    e.preventDefault()
    if (!search.trim()) return
    setFinding(true)
    setAnswer(null)
    const found: { spot: Spot | null; close?: Close } | null = await fetch('/api/find-spot', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: search.trim() }) })
      .then(response => (response.ok ? response.json() : null)).catch(() => null)
    setFinding(false)
    const at = found?.spot
    if (!at) return setAnswer('none')
    if (found.close === 'street' || found.close === 'town') {
      // Close, but only a person can say which house
      setAnswer(found.close)
      setStart(now => ({ at: null, look: { at, zoom: found.close === 'street' ? 17 : 13 }, count: now.count + 1 }))
      return setPicked(null)
    }
    setStart(now => ({ at, count: now.count + 1 }))
    setPicked(at)
  }

  async function save() {
    setSaving(true)
    setFailed(false)
    if (await onSave(picked!)) return onClose()
    setFailed(true)
    setSaving(false)
  }

  return (
    <Modal title={title ?? t('route.where')} onClose={onClose}>
      <div className="space-y-4 p-5">
        <p className="break-words text-lg font-bold text-ink">{name}</p>
        <form onSubmit={find}>
          <AddressFields id="spot-address" label={t('spot.address')} value={search} onChange={value => { setSearch(value); setAnswer(null) }} />
          <button type="submit" disabled={finding || !search.trim()} className={`${picked ? outlineButton : primaryButton} mt-3 w-full`}>{t(finding ? 'spot.finding' : 'spot.find')}</button>
          {answer && <p role="alert" className={`mt-2 text-[15px] font-semibold ${answer === 'none' ? 'text-alert' : 'text-ink'}`}>{t(answer !== 'none' ? `spot.${answer}` : city && state ? 'spot.notFound' : 'spot.needCity')}</p>}
        </form>
        <SpotPicker key={start.count} spot={start.at} look={start.look} onChange={setPicked} hint={t(picked ? 'spot.hint' : 'spot.tap')} />
        {failed && <p role="alert" className="text-[15px] font-semibold text-alert">{t('stop.saveError')}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={`${outlineButton} flex-1`}>{t('job.close')}</button>
          <button type="button" onClick={save} disabled={!picked || saving} className={`${primaryButton} flex-1`}>{t(saving ? 'stop.saving' : 'unit.save')}</button>
        </div>
      </div>
    </Modal>
  )
}
