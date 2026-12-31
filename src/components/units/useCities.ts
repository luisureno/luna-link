'use client'

import { useEffect, useMemo, useState } from 'react'
import { splitAddress, townName } from '@/lib/address'
import type { Unit } from '@/lib/units'

const AT_MOST = 50

/** Found from the pin already since the app was opened. Empty when a spot is outside any town. */
const found = new Map<string, string>()
const asked = new Set<string>()
const keyOf = (unit: Unit) => `${unit.id}|${unit.lat}|${unit.lng}`

function typedCity(unit: Unit): string {
  const { city, state } = splitAddress(unit.address ?? '')
  return townName(city, state)
}

/** The city each unit on the map is in, by unit id: from its address, or else from where its pin is. */
export function useCities(units: Unit[]): Map<string, string> {
  const [round, setRound] = useState(0)

  useEffect(() => {
    const missing = units.filter(unit => unit.lat !== null && !typedCity(unit) && !asked.has(keyOf(unit))).slice(0, AT_MOST)
    if (missing.length === 0) return
    missing.forEach(unit => asked.add(keyOf(unit)))
    fetch('/api/unit-towns', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ units: missing.map(unit => unit.id) }) })
      .then(response => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then(({ towns }: { towns: Record<string, string> }) => {
        for (const unit of missing) if (unit.id in towns) found.set(keyOf(unit), towns[unit.id])
        setRound(r => r + 1)
      })
      // No signal: try again on the next page
      .catch(() => missing.forEach(unit => asked.delete(keyOf(unit))))
  }, [units, round])

  return useMemo(() => {
    const cities = new Map<string, string>()
    for (const unit of units) {
      const city = unit.lat === null ? '' : typedCity(unit) || found.get(keyOf(unit))
      if (city) cities.set(unit.id, city)
    }
    // "Phoenix" typed without a state is the same place as "Phoenix, AZ"
    const full = [...new Set(cities.values())].filter(city => city.includes(', '))
    for (const [id, city] of cities) {
      const same = city.toLowerCase()
      cities.set(id, full.find(other => other.toLowerCase() === same || other.toLowerCase().startsWith(`${same}, `)) ?? city)
    }
    return cities
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [units, round])
}
