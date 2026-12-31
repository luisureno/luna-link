'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { field } from '@/components/trucks/styles'
import { UnitMap, type UnitMapProps } from '@/components/units/UnitMap'
import { useCities } from '@/components/units/useCities'
import { useLanguage } from '@/context/LanguageContext'

const SHOWN = 20

/** The units map with a list of cities on top. Picking one moves the map there; zooming out goes back to all of them. */
export function CityMap({ units, base, ...rest }: Omit<UnitMapProps, 'cities' | 'city' | 'onCity'>) {
  const { t } = useLanguage()
  const cities = useCities(units)
  const [picked, setPicked] = useState<string | null>(null)
  const counts = useMemo(() => {
    const all = new Map<string, number>()
    for (const city of cities.values()) all.set(city, (all.get(city) ?? 0) + 1)
    return [...all].sort(([a], [b]) => a.localeCompare(b))
  }, [cities])
  // The last unit there may be gone by now
  const city = picked && counts.some(([name]) => name === picked) ? picked : null
  const here = city ? units.filter(unit => cities.get(unit.id) === city) : []

  return (
    <>
      {counts.length > 0 && (
        <select value={city ?? ''} onChange={e => setPicked(e.target.value || null)} aria-label={t('map.city')} className={`${field} mb-3 font-semibold sm:!w-auto sm:min-w-56`}>
          <option value="">{t('map.allCities')} ({units.filter(unit => unit.lat !== null).length})</option>
          {counts.map(([name, count]) => <option key={name} value={name}>{name} ({count})</option>)}
        </select>
      )}
      <UnitMap units={units} base={base} cities={cities} city={city} onCity={setPicked} {...rest} />
      {city && (
        <p aria-live="polite" className="mt-3 break-words text-base text-ink">
          <span className="font-semibold">{t(here.length === 1 ? 'map.unitOne' : 'map.unitMany').replace('{count}', String(here.length)).replace('{city}', city)}:</span>{' '}
          {here.slice(0, SHOWN).map((unit, i) => <span key={unit.id}>{i > 0 && ', '}<Link href={`${base}/${unit.id}`} className="underline underline-offset-4">{unit.number}</Link></span>)}
          {here.length > SHOWN && ` +${here.length - SHOWN}`}
        </p>
      )}
    </>
  )
}
