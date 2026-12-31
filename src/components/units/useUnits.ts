'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { loadRepeats } from '@/lib/repeats'
import { clocksOf, loadUsualDays, type Clocks } from '@/lib/service-clock'
import { loadUnits, type Unit } from '@/lib/units'

/** Sent on the window when someone, on any device, did something to a unit. */
export const UNITS_CHANGED = 'units-changed'

export interface UnitsNow {
  units: Unit[]
  /** When each unit that is out needs service. */
  clocks: Clocks
}

/** Every unit and when it needs service. Null until loaded, or without a company. */
export function useUnits(companyId: string | null | undefined): UnitsNow | null {
  const supabase = useMemo(() => createClient(), [])
  const [now, setNow] = useState<UnitsNow | null>(null)

  useEffect(() => {
    if (!companyId) return
    const load = () => Promise.all([loadUnits(supabase, companyId), loadRepeats(supabase, companyId), loadUsualDays(supabase, companyId)]).then(([units, repeats, usual]) => {
      if (units && repeats && usual) setNow({ units, clocks: clocksOf(units, repeats, usual.days) })
    })
    load()
    window.addEventListener(UNITS_CHANGED, load)
    return () => window.removeEventListener(UNITS_CHANGED, load)
  }, [supabase, companyId])

  return now
}
