'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Card } from '@/components/ui/Card'
import { smallButton } from '@/components/ui/buttons'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { formatDateTime } from '@/lib/format'
import { createClient } from '@/lib/supabase/client'
import type { UnitReport } from '@/lib/unit-reports'

const SHOWN = 5

interface ProblemReportsProps {
  /** Only this unit's reports. Without it, the whole company's. */
  unitId?: string
}

/** Problems people reported from a unit's sticker. Shows nothing when there are none. */
export function ProblemReports({ unitId }: ProblemReportsProps) {
  const { profile, accountType } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [reports, setReports] = useState<UnitReport[]>([])
  const [undoId, setUndoId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const companyId = profile?.company_id
  const base = accountType === 'solo' ? '/dashboard/solo/units' : '/dashboard/units'

  useEffect(() => {
    if (companyId) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, unitId])

  async function load() {
    let query = supabase.from('unit_reports').select('id, unit_id, kind, note, contact, created_at, units(number)').eq('company_id', companyId!).is('done_at', null)
    if (unitId) query = query.eq('unit_id', unitId)
    const { data, error } = await query.order('created_at', { ascending: false }).limit(50)
    if (!error) setReports(data as unknown as UnitReport[])
  }

  async function setDone(id: string, done: boolean) {
    const { data, error } = await supabase.from('unit_reports')
      .update(done ? { done_at: new Date().toISOString(), done_by: profile!.id } : { done_at: null, done_by: null }).eq('id', id).select('id')
    const saved = !error && data.length > 0
    setFailed(!saved)
    if (!saved) return
    setUndoId(done ? id : null)
    await load()
  }

  if (reports.length === 0 && !undoId) return null
  return (
    <Card title={t('report.title')}>
      {undoId && (
        <div role="status" className="mb-3 flex items-center justify-between gap-3 rounded-control bg-fill px-4 py-2">
          <p className="text-base font-semibold text-ink">{t('report.done')}</p>
          <button onClick={() => setDone(undoId, false)} className={smallButton}>{t('stop.undo')}</button>
        </div>
      )}
      {failed && <p role="alert" className="mb-3 text-[15px] font-semibold text-alert">{t('stop.saveError')}</p>}
      <ul className="divide-y divide-line">
        {reports.slice(0, SHOWN).map(report => (
          <li key={report.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="break-words text-base font-semibold text-ink">
                {!unitId && <><Link href={`${base}/${report.unit_id}`} className="underline underline-offset-4">{report.units?.number}</Link> · </>}
                {t(`report.${report.kind}`)}
              </p>
              {report.note && <p className="break-words text-base text-ink">{report.note}</p>}
              {report.contact && <p className="break-words text-[15px] text-muted">{t('report.from').replace('{contact}', report.contact)}</p>}
              <p className="text-[15px] text-muted">{formatDateTime(report.created_at)}</p>
            </div>
            <button onClick={() => setDone(report.id, true)} className={`${smallButton} shrink-0`}>{t('report.markDone')}</button>
          </li>
        ))}
      </ul>
      {reports.length > SHOWN && <p className="mt-3 text-[15px] text-muted">{t('report.more').replace('{count}', String(reports.length - SHOWN))}</p>}
    </Card>
  )
}
