'use client'

import { findCustomer } from '@/components/jobs/JobForm'
import { field, fieldLabel } from '@/components/trucks/styles'
import { useLanguage } from '@/context/LanguageContext'
import type { Client } from '@/types'

interface PlaceFieldsProps {
  customers: Client[]
  customer: string
  address: string
  onChange: (place: { customer: string; address: string }) => void
}

/** Which customer a unit is at. Picking a known customer fills in their address. */
export function PlaceFields({ customers, customer, address, onChange }: PlaceFieldsProps) {
  const { t } = useLanguage()
  return (
    <>
      <div>
        <label htmlFor="unit-customer" className={fieldLabel}>{t('job.customer')}</label>
        <input
          id="unit-customer" list="unit-customers" autoComplete="off" maxLength={200} placeholder={t('job.customerHint')} className={field} value={customer}
          onChange={e => onChange({ customer: e.target.value, address })}
          onBlur={() => { if (!address.trim()) onChange({ customer, address: findCustomer(customers, customer)?.address ?? '' }) }}
        />
        <datalist id="unit-customers">{customers.map(c => <option key={c.id} value={c.name} />)}</datalist>
      </div>
      <div>
        <label htmlFor="unit-address" className={fieldLabel}>{t('job.address')}</label>
        <input id="unit-address" autoComplete="off" maxLength={300} placeholder={t('job.addressHint')} className={field} value={address} onChange={e => onChange({ customer, address: e.target.value })} />
      </div>
    </>
  )
}
