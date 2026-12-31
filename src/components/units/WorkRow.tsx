'use client'

import Link from 'next/link'
import { useLanguage } from '@/context/LanguageContext'
import type { UnitWork } from '@/lib/daily-report'

const SHOWN = 10

interface WorkRowProps {
  item: UnitWork
  /** Where the pages live: /dashboard or /dashboard/solo. */
  base: string
  when: string
  allUnits?: boolean
  onPhoto: (src: string) => void
}

/** One thing that was done to one or more units. Goes in a list. */
export function WorkRow({ item, base, when, allUnits = false, onPhoto }: WorkRowProps) {
  const { t } = useLanguage()
  const units = allUnits ? item.units : item.units.slice(0, SHOWN)
  return (
    <li className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="break-words text-base font-semibold text-ink">{[t(`unit.did.${item.action}`).replace(/\.$/, ''), item.customer_name].filter(Boolean).join(' · ')}</p>
        <p className="break-words text-[15px] text-ink">
          {units.map((unit, i) => <span key={unit.id}>{i > 0 && ', '}<Link href={`${base}/units/${unit.id}`} className="underline underline-offset-4">{unit.number}</Link></span>)}
          {item.units.length > units.length && ` +${item.units.length - units.length}`}
        </p>
        {item.address && <p className="break-words text-[15px] text-muted">{item.address}</p>}
        <p className="text-[15px] text-muted">{[when, item.users?.full_name].filter(Boolean).join(' · ')}</p>
      </div>
      {item.photo && (
        <button type="button" onClick={() => onPhoto(item.photo!)} aria-label={t('photo.open')} className="h-16 w-16 shrink-0 overflow-hidden rounded-control border border-line bg-fill">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.photo} alt="" className="h-full w-full object-cover" />
        </button>
      )}
    </li>
  )
}
