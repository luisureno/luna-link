'use client'

import { useState } from 'react'
import { findCustomer } from '@/components/jobs/JobForm'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { PlaceFields } from '@/components/units/PlaceFields'
import { useLanguage } from '@/context/LanguageContext'
import type { Place } from '@/lib/units'
import type { Client } from '@/types'

interface PlaceFormProps {
  customers: Client[]
  onClose: () => void
  /** Returns false when it did not save. */
  onSave: (place: Place) => Promise<boolean>
}

/** Puts a unit at a customer without a job. */
export function PlaceForm({ customers, onClose, onSave }: PlaceFormProps) {
  const { t } = useLanguage()
  const [place, setPlace] = useState({ customer: '', address: '' })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!place.customer.trim()) return setMessage(t('job.needCustomer'))
    setMessage('')
    setSaving(true)
    if (!(await onSave({ customer: place.customer.trim(), address: place.address.trim(), clientId: findCustomer(customers, place.customer)?.id ?? null }))) {
      setMessage(t('stop.saveError'))
      setSaving(false)
    }
  }

  return (
    <Modal title={t('unit.place')} onClose={onClose}>
      <form onSubmit={save} noValidate className="space-y-5 p-5">
        <PlaceFields customers={customers} {...place} onChange={setPlace} />
        {message && <p role="alert" className="text-[15px] font-semibold text-alert">{message}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={`${outlineButton} flex-1`}>{t('job.close')}</button>
          <button type="submit" disabled={saving} className={`${primaryButton} flex-1`}>{t(saving ? 'stop.saving' : 'unit.save')}</button>
        </div>
      </form>
    </Modal>
  )
}
