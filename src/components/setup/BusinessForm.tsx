'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { SpotPicker } from '@/components/setup/SpotPicker'
import { field, fieldLabel } from '@/components/trucks/styles'
import { AddressFields } from '@/components/ui/AddressFields'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { saveBusiness, type Business } from '@/lib/business'
import { findSpot } from '@/lib/find-spot'
import type { Spot } from '@/lib/units'

interface BusinessFormProps {
  business: Business
  /** Leaves out how many trucks and units they have. */
  yardOnly?: boolean
  onClose: () => void
  onSaved?: () => void
}

/** Asks how big the business is and where its yard is. */
export function BusinessForm({ business, yardOnly = false, onClose, onSaved }: BusinessFormProps) {
  const { profile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [trucks, setTrucks] = useState(business.truck_count?.toString() ?? '')
  const [units, setUnits] = useState(business.unit_count?.toString() ?? '')
  const [address, setAddress] = useState(business.yard_address ?? '')
  const [spot, setSpot] = useState<Spot | null>(business.yard_lat === null || business.yard_lng === null ? null : { lat: business.yard_lat, lng: business.yard_lng })
  /** The address the pin was put there for. A pin they put there themselves is never moved for them. */
  const [spotFor, setSpotFor] = useState(business.yard_address?.trim() ?? '')
  const [byHand, setByHand] = useState(false)
  /** The address nobody could find. Saving it once more saves it without a pin. */
  const [lost, setLost] = useState<string | null>(null)
  /** Where the map opens. Each address found opens it again there. */
  const [start, setStart] = useState<{ at: Spot | null; look?: { at: Spot; zoom: number }; count: number }>({ at: spot, count: 0 })
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  /** Puts the pin at the address. The pin is null when only a person can say where it goes. */
  async function locate(): Promise<{ spot: Spot | null; sure: boolean }> {
    const found = await findSpot(address)
    setSpotFor(address.trim())
    if (!found || found.close === 'town') {
      setSpot(null)
      setLost(address.trim())
      setStart(now => ({ at: null, look: found ? { at: found.spot, zoom: 13 } : undefined, count: now.count + 1 }))
      setNote(t('business.lost'))
      return { spot: null, sure: false }
    }
    setSpot(found.spot)
    setLost(null)
    setStart(now => ({ at: found.spot, count: now.count + 1 }))
    setNote(t(found.close === 'house' ? 'business.found' : 'business.foundStreet'))
    return { spot: found.spot, sure: found.close === 'house' }
  }

  // Saved before without a pin: find it now, so they only have to say it is right
  useEffect(() => {
    if (business.yard_address?.trim() && business.yard_lat === null) locate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function tapped(at: Spot) {
    setSpot(at)
    setByHand(true)
    setNote('')
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!yardOnly && (!/^\d{1,4}$/.test(trucks.trim()) || !/^\d{1,5}$/.test(units.trim()))) return setMessage(t('business.needCounts'))
    setMessage('')
    setSaving(true)
    let pin = spot
    const typed = address.trim()
    if (typed && !byHand && lost !== typed && (!pin || spotFor !== typed)) {
      const found = await locate()
      if (!found.sure) return setSaving(false)
      pin = found.spot
    }
    const saved = await saveBusiness(supabase, profile!.company_id, {
      truck_count: yardOnly ? business.truck_count : Number(trucks), unit_count: yardOnly ? business.unit_count : Number(units),
      yard_address: address.trim() || null, yard_lat: pin?.lat ?? null, yard_lng: pin?.lng ?? null,
    })
    if (saved) {
      onSaved?.()
      return onClose()
    }
    setMessage(t('stop.saveError'))
    setSaving(false)
  }

  return (
    <Modal title={t(yardOnly ? 'home.yard' : 'business.title')} onClose={onClose}>
      <form onSubmit={save} noValidate className="space-y-5 p-5">
        {!yardOnly && <><div className="grid grid-cols-2 items-end gap-3">
          <div>
            <label htmlFor="business-trucks" className={fieldLabel}>{t('business.trucks')}</label>
            <input id="business-trucks" inputMode="numeric" maxLength={4} value={trucks} onChange={e => setTrucks(e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor="business-units" className={fieldLabel}>{t('business.units')}</label>
            <input id="business-units" inputMode="numeric" maxLength={5} value={units} onChange={e => setUnits(e.target.value)} className={field} />
          </div>
        </div>
        <p className="!mt-2 text-[15px] text-muted">{t('business.zero')}</p></>}
        <div className="space-y-2.5">
          <AddressFields id="business-yard" label={t('business.yard')} value={address} onChange={value => { setAddress(value); setNote('') }} />
          {note && <p role="status" className="text-[15px] font-semibold text-ink">{note}</p>}
          <SpotPicker key={start.count} spot={start.at} look={start.look} onChange={tapped} />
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
