'use client'

import { useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { SafeToDrive } from '@/components/trucks/SafeToDrive'
import { field, fieldLabel } from '@/components/trucks/styles'
import { useLanguage } from '@/context/LanguageContext'

interface ProblemFormProps {
  truckName: string
  onClose: () => void
  /** Returns false when it did not save. */
  onSave: (title: string, safe: boolean) => Promise<boolean>
}

export function ProblemForm({ truckName, onClose, onSave }: ProblemFormProps) {
  const { t } = useLanguage()
  const [text, setText] = useState('')
  const [safe, setSafe] = useState<boolean | null>(null)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim()) return setMessage(t('problem.needText'))
    if (safe === null) return setMessage(t('check.needSafe'))
    setMessage('')
    setSaving(true)
    const saved = await onSave(text.trim(), safe)
    if (!saved) {
      setSaving(false)
      setMessage(t('stop.saveError'))
    }
  }

  return (
    <Modal title={t('problem.title')} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5 p-5">
        <div>
          <label htmlFor="problem-text" className={fieldLabel}>{t('problem.what').replace('{truck}', truckName)}</label>
          <textarea id="problem-text" rows={3} maxLength={200} value={text} onChange={e => setText(e.target.value)} placeholder={t('problem.hint')} className={`${field} resize-none`} />
        </div>
        <SafeToDrive value={safe} onChange={setSafe} />
        {message && <p role="alert" className="text-[15px] font-semibold text-alert">{message}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={`${outlineButton} flex-1`}>{t('job.close')}</button>
          <button type="submit" disabled={saving} className={`${primaryButton} flex-1`}>{t(saving ? 'stop.saving' : 'problem.send')}</button>
        </div>
      </form>
    </Modal>
  )
}
