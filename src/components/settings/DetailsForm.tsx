'use client'

import { useState } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { field, fieldLabel } from '@/components/trucks/styles'

export interface Detail {
  key: string
  label: string
  value: string
  type?: 'tel'
  autoComplete?: string
  /** What to say when it is left empty. Without it, it can be empty. */
  needed?: string
}

interface DetailsFormProps {
  title: string
  details: Detail[]
  onClose: () => void
  /** Returns false when it did not save. */
  onSave: (values: Record<string, string>) => Promise<boolean>
}

/** A few text boxes to change, opened over the page. */
export function DetailsForm({ title, details, onClose, onSave }: DetailsFormProps) {
  const { t } = useLanguage()
  const [values, setValues] = useState(() => Object.fromEntries(details.map(d => [d.key, d.value])))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const missing = details.find(d => d.needed && !values[d.key].trim())
    if (missing) return setMessage(missing.needed!)
    setMessage('')
    setSaving(true)
    if (await onSave(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()])))) return onClose()
    setMessage(t('stop.saveError'))
    setSaving(false)
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={save} noValidate className="space-y-5 p-5">
        {details.map(d => (
          <div key={d.key}>
            <label htmlFor={`detail-${d.key}`} className={fieldLabel}>{d.label}</label>
            <input id={`detail-${d.key}`} type={d.type ?? 'text'} autoComplete={d.autoComplete} maxLength={200} value={values[d.key]} onChange={e => setValues({ ...values, [d.key]: e.target.value })} className={field} />
          </div>
        ))}
        {message && <p role="alert" className="text-[15px] font-semibold text-alert">{message}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={`${outlineButton} flex-1`}>{t('job.close')}</button>
          <button type="submit" disabled={saving} className={`${primaryButton} flex-1`}>{t(saving ? 'stop.saving' : 'unit.save')}</button>
        </div>
      </form>
    </Modal>
  )
}
