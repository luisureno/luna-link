'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import type { UnitsNow } from '@/components/units/useUnits'
import { useLanguage } from '@/context/LanguageContext'
import { localToday } from '@/lib/format'
import { createClient } from '@/lib/supabase/client'
import { countIn } from '@/lib/service-clock'
import { isOut } from '@/lib/units'

/** Three small numbers under the top card. Each one opens its list. */
export function DayNumbers({ companyId, unitsNow }: { companyId: string; unitsNow: UnitsNow | null }) {
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [jobs, setJobs] = useState<number | null>(null)

  useEffect(() => {
    const [y, m, d] = localToday().split('-').map(Number)
    const end = new Date(y, m - 1, d + 6)
    const last = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`
    supabase.from('dispatches').select('id', { count: 'exact', head: true }).eq('company_id', companyId).neq('status', 'cancelled').gte('scheduled_date', localToday()).lte('scheduled_date', last)
      .then(({ count, error }) => { if (!error) setJobs(count ?? 0) })
  }, [supabase, companyId])

  const late = unitsNow && countIn(unitsNow.clocks, 'late')
  const numbers = [
    { key: 'out', color: 'bg-blue-soft', value: unitsNow && unitsNow.units.filter(isOut).length, href: '/dashboard/solo/units' },
    { key: 'late', color: late ? 'bg-alert-soft' : 'bg-ok-soft', value: late, href: '/dashboard/solo/units?overdue=1' },
    { key: 'week', color: 'bg-next', value: jobs, href: '/dashboard/solo/jobs' },
  ]
  return (
    <div className="grid grid-cols-3 gap-2.5 lg:gap-4">
      {numbers.map(({ key, color, value, href }) => (
        <Link key={key} href={href} className={`rounded-card px-2 py-3.5 text-center hover:brightness-95 lg:py-5 ${color}`}>
          <span className={`block text-[26px] font-bold lg:text-[34px] leading-tight tracking-[-0.5px] ${key === 'late' && late ? 'text-alert' : 'text-ink'}`}>{value ?? '–'}</span>
          <span className="block text-[14px] leading-snug text-ink/75">{t(`today.${key}`)}</span>
        </Link>
      ))}
    </div>
  )
}
