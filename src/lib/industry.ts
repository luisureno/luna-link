export type Industry = 'sanitation' | 'trucking'

/** Loads, load tickets and pay per load are only for trucking companies. The pages and data still exist for everyone else, just out of sight. */
export const hasTrucking = (industry: Industry | null) => industry === 'trucking'
