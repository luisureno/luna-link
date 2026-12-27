'use client'

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { useLanguage } from '@/context/LanguageContext'

/** Tells someone who works alone that service is late. Shows nothing when all is well. */
export function OverdueUnits({ count }: { count: number }) {
  const { t } = useLanguage()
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
