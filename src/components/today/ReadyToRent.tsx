'use client'

import Link from 'next/link'
import { Card } from '@/components/ui/Card'
import { useLanguage } from '@/context/LanguageContext'
import { UNIT_KINDS, inYard, kindLetter, type Unit } from '@/lib/units'

/** How many of each kind could go out right now. Kinds this company does not have are left out. */
export function ReadyToRent({ units, base, className = '' }: { units: Unit[]; base: string; className?: string }) {
  const { t } = useLanguage()
  const kinds = UNIT_KINDS.filter(kind => units.some(unit => unit.kind === kind))
  if (kinds.length === 0) return null
  const yard = units.filter(inYard)
  const ready = yard.filter(unit => unit.condition === 'ok')
  const waiting = yard.length - ready.length
  return (
    <Card title={t('ready.title')} aside={<span className="text-right text-[15px] text-muted">{t('ready.text')}</span>} className={`flex flex-col ${className}`}>
      <div className="flex flex-1 flex-col gap-2.5">
        {kinds.map(kind => {
          const count = ready.filter(unit => unit.kind === kind).length
          return (
          <Link key={kind} href={`${base}/units?yard=1&kind=${kind}`} className={`flex min-h-16 flex-1 items-center gap-3 rounded-control px-4 py-2 hover:brightness-95 ${count > 0 ? 'bg-ok-soft' : 'bg-fill'}`}>
            <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[15px] font-bold ${count > 0 ? 'bg-ok text-white' : 'bg-white text-muted'}`}>{kindLetter[kind]}</span>
            <span className="min-w-0 flex-1 break-words text-base font-semibold text-ink">{t(`unit.${kind}`)}</span>
            <span className="text-[26px] font-bold leading-tight tracking-[-0.5px] text-ink">{count}</span>
          </Link>
          )
        })}
      </div>
      {waiting > 0 && <p className="mt-3 text-[15px] text-muted">{t(waiting === 1 ? 'ready.one' : 'ready.many').replace('{count}', String(waiting))}</p>}
    </Card>
  )
}
