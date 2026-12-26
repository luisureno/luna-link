export type Industry = 'sanitation' | 'trucking'

/** Loads, load tickets, fuel, check-ins, timesheets and driver pay are only for trucking companies. The pages and data still exist for everyone else, just out of sight. */
export const hasTrucking = (industry: Industry | null) => industry === 'trucking'

const TRUCKING_PAGES = [
  '/driver/checkin', '/driver/fuel', '/driver/history', '/driver/inspection', '/driver/loads', '/driver/ticket', '/driver/timesheet',
  '/dashboard/activity', '/dashboard/fuel', '/dashboard/payroll', '/dashboard/tickets', '/dashboard/timesheets', '/dashboard/invoices/generate',
  '/dashboard/solo/loads', '/dashboard/solo/tickets', '/dashboard/solo/invoices/generate',
]

export const isTruckingPage = (pathname: string) => TRUCKING_PAGES.some(page => pathname === page || pathname.startsWith(`${page}/`))
