'use client'

import { StopRow } from '@/components/ui/StopRow'
import { useLanguage } from '@/context/LanguageContext'
import { formatTime } from '@/lib/format'
import { byTime, labelStops } from '@/lib/stops'
import { jobSummary } from '@/lib/jobs'
import type { AssignmentStatus, Dispatch } from '@/types'

export type DriverStop = Dispatch & {
  clients: { name: string } | null
  assignment_status: AssignmentStatus
}

/** Turns dispatch_assignments rows (with the dispatch inside) into stops. */
export function toDriverStops(rows: unknown[] | null): DriverStop[] {
  return ((rows ?? []) as { status: AssignmentStatus; dispatches: Omit<DriverStop, 'assignment_status'> }[])
    .map(row => ({ ...row.dispatches, assignment_status: row.status }))
    .sort(byTime)
}

/** One day of stops. Each row opens the stop. */
export function StopList({ stops }: { stops: DriverStop[] }) {
  const { t } = useLanguage()
  return (
    <div className="space-y-3">
      {labelStops(stops, s => s.assignment_status === 'completed', () => false).map(({ stop, state }) => (
        <StopRow
          key={stop.id}
          href={`/driver/stop/${stop.id}`}
          customer={stop.clients?.name ?? stop.client_name ?? t('stop.customer')}
          detail={[formatTime(stop.scheduled_time), jobSummary(stop, t), stop.job_site_address].filter(Boolean).join(' · ')}
          state={state}
        />
      ))}
    </div>
  )
}
