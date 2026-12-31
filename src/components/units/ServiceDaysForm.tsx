'use client'

import { useMemo, useState } from 'react'
import { choice, choiceOff, choiceOn, field, fieldLabel } from '@/components/trucks/styles'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { MAX_SERVICE_DAYS, everyText, saveUnitDays, saveUsualDays } from '@/lib/service-clock'
import { createClient } from '@/lib/supabase/client'

const COMMON = [7, 14, 28]

interface ServiceDaysFormProps {
  /** Own is true when it already has its own number. */
  unit: { id: string; own: boolean }
  /** What is used now. */
  days: number
  /** The company's usual. */
  usual: number
  onClose: () => void
  onSaved: () => void
}

/** Asks how many days can pass between services, for one unit or for all of them. */
export function ServiceDaysForm({ unit, days, usual, onClose, onSaved }: ServiceDaysFormProps) {
  const { profile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [picked, setPicked] = useState<number | 'other'>(COMMON.includes(days) ? days : 'other')
  const [other, setOther] = useState(COMMON.includes(days) ? '' : String(days))
  const [all, setAll] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  async function finish(save: () => Promise<boolean>) {
    setMessage('')
    setSaving(true)
    if (await save()) return onSaved()
    setMessage(t('stop.saveError'))
    setSaving(false)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const every = picked === 'other' ? (/^\d{1,2}$/.test(other.trim()) ? Number(other) : 0) : picked
    if (every < 1 || every > MAX_SERVICE_DAYS) return setMessage(t('clock.need'))
    finish(async () => {
      if (!all) return saveUnitDays(supabase, unit.id, every)
      // This unit follows the others again, so its own number has to go
      return (await saveUsualDays(supabase, profile!.company_id, every)) && (!unit.own || saveUnitDays(supabase, unit.id, null))
    })
  }

  return (
    <Modal title={t('clock.formTitle')} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-5 p-5">
        <fieldset>
          <legend className={fieldLabel}>{t('clock.ask')}</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {[...COMMON, 'other' as const].map(value => (
              <label key={value} className={`${choice} ${picked === value ? choiceOn : choiceOff}`}>
                <input type="radio" name="service-days" checked={picked === value} onChange={() => setPicked(value as number | 'other')} className="sr-only" />
                {value === 'other' ? t('clock.other') : everyText(value as number, t)}
              </label>
            ))}
          </div>
        </fieldset>
        {picked === 'other' && (
          <div>
            <label htmlFor="service-other" className={fieldLabel}>{t('clock.days')}</label>
            <input id="service-other" inputMode="numeric" autoComplete="off" maxLength={2} className={`${field} !w-28`} value={other} onChange={e => setOther(e.target.value)} />
          </div>
        )}
        <fieldset>
          <legend className={fieldLabel}>{t('unit.which')}</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {[false, true].map(value => (
              <label key={String(value)} className={`${choice} ${all === value ? choiceOn : choiceOff}`}>
                <input type="radio" name="service-which" checked={all === value} onChange={() => setAll(value)} className="sr-only" />
                {t(value ? 'clock.all' : 'clock.justThis')}
              </label>
            ))}
          </div>
        </fieldset>
        {all && <p className="!mt-2.5 text-[15px] text-muted">{t('clock.allNote')}</p>}
        {unit.own && !all && (
          <button type="button" disabled={saving} onClick={() => finish(() => saveUnitDays(supabase, unit.id, null))} className="min-h-11 text-left text-base font-semibold text-ink underline underline-offset-4">
            {t('clock.useUsual').replace('{every}', everyText(usual, t).toLowerCase())}
          </button>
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
