'use client'

import { Card } from '@/components/ui/Card'
import { useLanguage } from '@/context/LanguageContext'
import { formatDate } from '@/lib/format'
import { clockText, everyText, type Clock, type ClockState } from '@/lib/service-clock'

const bar: Record<ClockState, string> = { good: 'bg-ok', soon: 'bg-accent', late: 'bg-alert' }

/** When this unit needs service next, and how much of the wait is used up. */
export function ClockCard({ clock, onChange }: { clock: Clock; onChange?: () => void }) {
  const { t } = useLanguage()
  const used = Math.min(100, Math.max(4, ((clock.every - clock.left) / clock.every) * 100))
  return (
    <Card title={t('clock.title')} aside={onChange && <button type="button" onClick={onChange} className="shrink-0 py-1 text-base font-semibold text-ink underline underline-offset-4">{t('clock.change')}</button>}>
      <p className={`text-xl font-bold ${clock.state === 'late' ? 'text-alert' : 'text-ink'}`}>{clockText(clock, t)}</p>
      <div aria-hidden className="mt-3 h-2.5 overflow-hidden rounded-full bg-fill"><div className={`h-full rounded-full ${bar[clock.state]}`} style={{ width: `${used}%` }} /></div>
      <p className="mt-3 text-base text-muted">{[formatDate(clock.due), everyText(clock.every, t), clock.from === 'repeat' && t('clock.fromRepeat')].filter(Boolean).join(' · ')}</p>
    </Card>
  )
}
