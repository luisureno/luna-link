import type { AssignmentStatus, Dispatch } from '@/types'

export type StopState = 'onSite' | 'next' | 'later' | 'done'

type Schedulable = Pick<Dispatch, 'scheduled_date' | 'scheduled_time' | 'created_at'>

/** Earliest first. Stops with no time go last, in the order they were added. */
export function byTime(a: Schedulable, b: Schedulable): number {
  return (
    a.scheduled_date.localeCompare(b.scheduled_date) ||
    (a.scheduled_time ?? '99').localeCompare(b.scheduled_time ?? '99') ||
    a.created_at.localeCompare(b.created_at)
  )
}

/** The planned route first. Stops that are not on it yet go last, by time. */
export function byRoute(a: Schedulable & { route_order?: number | null }, b: Schedulable & { route_order?: number | null }): number {
  return a.scheduled_date.localeCompare(b.scheduled_date) || (a.route_order ?? 9999) - (b.route_order ?? 9999) || byTime(a, b)
}

/** A job is done when the office closed it, or when every driver on it is done. */
export function isJobDone(job: Pick<Dispatch, 'status'> & { dispatch_assignments: { status: AssignmentStatus }[] }): boolean {
  return job.status === 'completed' ||
    (job.dispatch_assignments.length > 0 && job.dispatch_assignments.every(a => a.status === 'completed'))
}

/** Label sorted stops: the first one nobody has started is "next", the rest are "later". */
export function labelStops<T>(stops: T[], isDone: (s: T) => boolean, isOnSite: (s: T) => boolean): { stop: T; state: StopState }[] {
  let nextTaken = false
  return stops.map(stop => {
    if (isDone(stop)) return { stop, state: 'done' }
    if (isOnSite(stop)) return { stop, state: 'onSite' }
    if (nextTaken) return { stop, state: 'later' }
    nextTaken = true
    return { stop, state: 'next' }
  })
}
