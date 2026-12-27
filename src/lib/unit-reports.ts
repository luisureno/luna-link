export const REPORT_KINDS = ['cleaning', 'paper', 'damaged', 'other'] as const
export type ReportKind = (typeof REPORT_KINDS)[number]

export interface UnitReport {
  id: string
  unit_id: string
  kind: ReportKind
  note: string | null
  contact: string | null
  created_at: string
  units: { number: string } | null
}
