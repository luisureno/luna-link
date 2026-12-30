'use client'

import { useEffect, useMemo, useState } from 'react'
import { BUSINESS_SAVED } from '@/lib/business'
import { isOut, type Spot, type Unit } from '@/lib/units'

const AT_MOST = 50

const keyOf = (unit: Unit) => `${unit.id}|${unit.address}`
/** Looked up already since the app was opened, so an address nobody can find is not asked for on every page. */
const tried = new Set<string>()

/** The same units, with a spot for the ones that only had a typed address. They get it a moment after the page opens. */
export function useSpots(units: Unit[]): Unit[] {
  const [found, setFound] = useState<Record<string, Spot>>({})
  /** Goes up when the yard changes: that can make an address findable. */
  const [round, setRound] = useState(0)

  useEffect(() => {
    const again = () => { tried.clear(); setRound(r => r + 1) }
    window.addEventListener(BUSINESS_SAVED, again)
    return () => window.removeEventListener(BUSINESS_SAVED, again)
  }, [])

  useEffect(() => {
    const missing = units.filter(u => isOut(u) && u.lat === null && u.address?.trim() && !tried.has(keyOf(u))).slice(0, AT_MOST)
    if (missing.length === 0) return
    missing.forEach(u => tried.add(keyOf(u)))
    fetch('/api/find-spot', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ units: missing.map(u => u.id) }) })
      .then(response => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then(({ spots }: { spots: Record<string, Spot> }) => {
        const mine = missing.filter(u => spots[u.id]).map(u => [keyOf(u), spots[u.id]] as const)
        if (mine.length > 0) setFound(before => ({ ...before, ...Object.fromEntries(mine) }))
      })
      // No signal: try again on the next page
      .catch(() => missing.forEach(u => tried.delete(keyOf(u))))
  }, [units, round])

  return useMemo(() => units.map(u => (u.lat === null && found[keyOf(u)] ? { ...u, ...found[keyOf(u)] } : u)), [units, found])
}
