'use client'

import { useState } from 'react'
import { StreetBox } from '@/components/ui/StreetBox'
import { field, fieldLabel } from '@/components/trucks/styles'
import { useLanguage } from '@/context/LanguageContext'
import { joinAddress, splitAddress, type Parts } from '@/lib/address'

interface AddressFieldsProps {
  /** Goes on the street box, with -city and -state on the others. */
  id: string
  label: string
  /** The whole address as one line, the way it is saved. */
  value: string
  onChange: (address: string) => void
}

/** Street, city and state, each in its own box, so nobody has to guess where the city goes. */
export function AddressFields({ id, label, value, onChange }: AddressFieldsProps) {
  const { t } = useLanguage()
  const [parts, setParts] = useState(() => splitAddress(value))
  const [last, setLast] = useState(value)
  // Filled in from outside, such as by picking a customer
  if (value !== last) {
    setLast(value)
    setParts(splitAddress(value))
  }

  function change(part: Partial<Parts>) {
    const next = { ...parts, ...part }
    const address = joinAddress(next)
    setParts(next)
    setLast(address)
    onChange(address)
  }

  function pick(address: string) {
    const { street, city, state } = splitAddress(address)
    // An older address may have no city. Then keep what they typed.
    change({ street, city: city || parts.city, state: state || parts.state })
  }

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={id} className={fieldLabel}>{label}</label>
        <StreetBox id={id} street={parts.street} town={[parts.city, parts.state].filter(Boolean).join(', ')} onType={street => change({ street })} onPick={pick} />
      </div>
      <div className="grid grid-cols-[3fr_2fr] gap-3">
        <div>
          <label htmlFor={`${id}-city`} className={fieldLabel}>{t('address.city')}</label>
          <input id={`${id}-city`} autoComplete="off" maxLength={60} className={field} value={parts.city} onChange={e => change({ city: e.target.value })} />
        </div>
        <div>
          <label htmlFor={`${id}-state`} className={fieldLabel}>{t('address.state')}</label>
          <input id={`${id}-state`} autoComplete="off" maxLength={25} className={field} value={parts.state} onChange={e => change({ state: e.target.value })} />
        </div>
      </div>
    </div>
  )
}
