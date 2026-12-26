'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { daysOverdue, loadRepeats } from '@/lib/repeats'
import { loadUnits } from '@/lib/units'

/** Tells someone who works alone that service is late. Shows nothing when all is well. */
export function OverdueUnits() {
  const { profile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [count, setCount] = useState(0)
  const companyId = profile?.company_id

  useEffect(() => {
    if (!companyId) return
    Promise.all([loadUnits(supabase, companyId), loadRepeats(supabase, companyId)]).then(([units, repeats]) => {
      if (units && repeats) setCount(units.filter(u => daysOverdue(u, repeats) > 0).length)
    })
  }, [supabase, companyId])

  if (count === 0) return null
  return (
    <Link href="/dashboard/solo/units?overdue=1" className="flex min-h-14 items-center justify-between gap-3 rounded-card border border-line bg-white p-4">
      <span className="flex items-center gap-2.5 text-base font-semibold text-ink">
        <span aria-hidden className="h-3 w-3 shrink-0 rounded-full bg-alert" />
        {t(count === 1 ? 'unit.overdueOne' : 'unit.overdueMany').replace('{count}', String(count))}
      </span>
      <ChevronRight size={22} aria-hidden className="shrink-0 text-muted" />
    </Link>
  )
}
