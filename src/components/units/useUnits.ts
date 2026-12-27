'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { daysOverdue, loadRepeats } from '@/lib/repeats'
import { loadUnits, type Unit } from '@/lib/units'

export interface UnitsNow {
  units: Unit[]
  /** Ids of units whose service is late. */
  overdue: Set<string>
}

/** Every unit and which ones are late. Null until loaded, or without a company. */
export function useUnits(companyId: string | null | undefined): UnitsNow | null {
  const supabase = useMemo(() => createClient(), [])
  const [now, setNow] = useState<UnitsNow | null>(null)

  useEffect(() => {
    if (!companyId) return
    Promise.all([loadUnits(supabase, companyId), loadRepeats(supabase, companyId)]).then(([units, repeats]) => {
      if (units && repeats) setNow({ units, overdue: new Set(units.filter(u => daysOverdue(u, repeats) > 0).map(u => u.id)) })
    })
  }, [supabase, companyId])

  return now
}
