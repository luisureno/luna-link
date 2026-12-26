import type { Dispatch, JobType } from '@/types'

/** The choices on the New job form, in order. */
export const JOB_CHOICES = ['delivery', 'service', 'pickup', 'special'] as const satisfies readonly JobType[]

type Translate = (key: string) => string

export function unitsLabel(count: number, t: Translate): string {
  return count === 1 ? t('job.oneUnit') : t('job.unitCount').replace('{count}', String(count))
}

/** "Service · 3 units". Trucking jobs show what they haul instead. */
export function jobSummary(job: Pick<Dispatch, 'job_type' | 'unit_count' | 'material_type'>, t: Translate): string {
  if (!job.job_type) return job.material_type ?? ''
  return [t(`job.${job.job_type}`), job.unit_count ? unitsLabel(job.unit_count, t) : ''].filter(Boolean).join(' · ')
}
