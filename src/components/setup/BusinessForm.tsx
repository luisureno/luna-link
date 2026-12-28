'use client'

import { useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { SpotPicker } from '@/components/setup/SpotPicker'
import { field, fieldLabel } from '@/components/trucks/styles'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { saveBusiness, type Business } from '@/lib/business'
import type { Spot } from '@/lib/units'

interface BusinessFormProps {
  business: Business
  onClose: () => void
}

/** Asks how big the business is and where its yard is. */
export function BusinessForm({ business, onClose }: BusinessFormProps) {
  const { profile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [trucks, setTrucks] = useState(business.truck_count?.toString() ?? '')
  const [units, setUnits] = useState(business.unit_count?.toString() ?? '')
  const [address, setAddress] = useState(business.yard_address ?? '')
  const [spot, setSpot] = useState<Spot | null>(business.yard_lat === null || business.yard_lng === null ? null : { lat: business.yard_lat, lng: business.yard_lng })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!/^\d{1,4}$/.test(trucks.trim()) || !/^\d{1,5}$/.test(units.trim())) return setMessage(t('business.needCounts'))
    setMessage('')
    setSaving(true)
    const saved = await saveBusiness(supabase, profile!.company_id, {
      truck_count: Number(trucks), unit_count: Number(units),
      yard_address: address.trim() || null, yard_lat: spot?.lat ?? null, yard_lng: spot?.lng ?? null,
    })
    if (saved) return onClose()
    setMessage(t('stop.saveError'))
    setSaving(false)
  }

  return (
    <Modal title={t('business.title')} onClose={onClose}>
      <form onSubmit={save} noValidate className="space-y-5 p-5">
        <div className="grid grid-cols-2 items-end gap-3">
          <div>
            <label htmlFor="business-trucks" className={fieldLabel}>{t('business.trucks')}</label>
            <input id="business-trucks" inputMode="numeric" maxLength={4} value={trucks} onChange={e => setTrucks(e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor="business-units" className={fieldLabel}>{t('business.units')}</label>
            <input id="business-units" inputMode="numeric" maxLength={5} value={units} onChange={e => setUnits(e.target.value)} className={field} />
          </div>
        </div>
        <p className="!mt-2 text-[15px] text-muted">{t('business.zero')}</p>
        <div className="space-y-2.5">
          <label htmlFor="business-yard" className={fieldLabel}>{t('business.yard')}</label>
          <input id="business-yard" maxLength={200} autoComplete="street-address" value={address} onChange={e => setAddress(e.target.value)} placeholder={t('business.address')} className={field} />
          <SpotPicker spot={spot} onChange={setSpot} />
        </div>
        {message && <p role="alert" className="text-[15px] font-semibold text-alert">{message}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={`${outlineButton} flex-1`}>{t('job.close')}</button>
          <button type="submit" disabled={saving} className={`${primaryButton} flex-1`}>{t(saving ? 'stop.saving' : 'unit.save')}</button>
        </div>
      </form>
    </Modal>
  )
}
