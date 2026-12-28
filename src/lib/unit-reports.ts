export type ReportKind = 'cleaning' | 'paper' | 'damaged' | 'other'

export interface UnitReport {
  id: string
  unit_id: string
  kind: ReportKind
  note: string | null
  contact: string | null
  created_at: string
  units: { number: string } | null
}
