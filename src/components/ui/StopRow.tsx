'use client'

import Link from 'next/link'
import { useLanguage } from '@/context/LanguageContext'
import type { StopState } from '@/lib/stops'

const chips: Record<StopState, string> = {
  onSite: 'bg-ink text-white',
  next: 'bg-next text-next-ink',
  later: 'bg-fill text-ink',
  done: 'bg-ok text-white',
}

interface StopRowProps {
  customer: string
  detail: string
  state: StopState
  href?: string
}

export function StopRow({ customer, detail, state, href }: StopRowProps) {
  const { t } = useLanguage()
  const className = 'flex items-center gap-3.5 min-h-14 px-4 py-3 bg-white border border-line rounded-control'
  const content = (
    <>
      <div className="flex-1 min-w-0">
        <p className="text-base font-semibold leading-snug text-ink">{customer}</p>
        {detail && <p className="text-[15px] text-muted">{detail}</p>}
      </div>
      <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold ${chips[state]}`}>{t(`stop.${state}`)}</span>
    </>
  )
  return href ? <Link href={href} className={className}>{content}</Link> : <div className={className}>{content}</div>
}
