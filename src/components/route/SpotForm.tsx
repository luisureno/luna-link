'use client'

import { useState } from 'react'
import { SpotPicker } from '@/components/setup/SpotPicker'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { useLanguage } from '@/context/LanguageContext'
import type { Spot } from '@/lib/units'

interface SpotFormProps {
  name: string
  address: string | null
  /** Where it is now. Null when it is not on the map yet. */
  spot: Spot | null
  /** Where the map opens then. */
  near: Spot
  onClose: () => void
  /** Returns false when it did not save. */
  onSave: (spot: Spot) => Promise<boolean>
}

/** Puts one stop where it really is. */
export function SpotForm({ name, address, spot, near, onClose, onSave }: SpotFormProps) {
  const { t } = useLanguage()
  const [picked, setPicked] = useState(spot)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  async function save() {
    setSaving(true)
    setFailed(false)
    if (await onSave(picked!)) return onClose()
    setFailed(true)
    setSaving(false)
  }

  return (
    <Modal title={t('route.where')} onClose={onClose}>
      <div className="space-y-4 p-5">
        <div>
          <p className="break-words text-lg font-bold text-ink">{name}</p>
          {address && <p className="break-words text-base text-muted">{address}</p>}
        </div>
        <SpotPicker spot={spot ?? near} onChange={setPicked} />
        {failed && <p role="alert" className="text-[15px] font-semibold text-alert">{t('stop.saveError')}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={`${outlineButton} flex-1`}>{t('job.close')}</button>
          <button type="button" onClick={save} disabled={!picked || saving} className={`${primaryButton} flex-1`}>{t(saving ? 'stop.saving' : 'unit.save')}</button>
        </div>
      </div>
    </Modal>
  )
}
