'use client'

import { StopRow } from '@/components/ui/StopRow'
import { useLanguage } from '@/context/LanguageContext'
import { formatTime, mapsUrl } from '@/lib/format'
import { byRoute, labelStops } from '@/lib/stops'
import { jobSummary } from '@/lib/jobs'
import type { AssignmentStatus, Dispatch } from '@/types'

export type DriverStop = Dispatch & {
  clients: { name: string; address?: string | null } | null
  assignment_status: AssignmentStatus
  /** Null when it is not on a planned route. Missing until migration 025 is run. */
  route_order?: number | null
}

/** Turns dispatch_assignments rows (with the dispatch inside) into stops. */
export function toDriverStops(rows: unknown[] | null): DriverStop[] {
  return ((rows ?? []) as { status: AssignmentStatus; route_order?: number | null; dispatches: Omit<DriverStop, 'assignment_status' | 'route_order'> }[])
    .map(row => ({ ...row.dispatches, assignment_status: row.status, route_order: row.route_order }))
    .sort(byRoute)
}

export const addressOf = (stop: DriverStop) => stop.job_site_address ?? stop.clients?.address ?? null

/** Where Directions should go: the pin when a person put one there, or the address. Null when neither is known. */
export function directionsTo(stop: Pick<Dispatch, 'lat' | 'lng' | 'spot_by_hand'>, address: string | null): string | null {
  const pin = stop.lat != null && stop.lng != null ? `${stop.lat},${stop.lng}` : null
  const to = stop.spot_by_hand ? pin : address || pin
  return to && mapsUrl(to)
}

/** One day of stops. Each row opens the stop. */
export function StopList({ stops }: { stops: DriverStop[] }) {
  const { t } = useLanguage()
  return (
    <div className="fill-grid">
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
