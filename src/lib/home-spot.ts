import type { serviceClient } from '@/lib/api-auth'
import { findAddress } from '@/lib/geocode'
import type { Spot } from '@/lib/units'

type Admin = ReturnType<typeof serviceClient>

/** Roughly where this business works: its yard, or else a unit already on the map, or else its own address. */
export async function homeOf(admin: Admin, companyId: string): Promise<Spot | null> {
  const [company, unit] = await Promise.all([
    admin.from('companies').select('yard_lat, yard_lng, yard_address, address').eq('id', companyId).single(),
    admin.from('units').select('lat, lng').eq('company_id', companyId).not('lat', 'is', null).order('out_since', { ascending: false }).limit(1),
  ])
  if (company.data && company.data.yard_lat !== null) return { lat: company.data.yard_lat, lng: company.data.yard_lng }
  if (unit.data?.[0]) return { lat: unit.data[0].lat, lng: unit.data[0].lng }
  for (const address of [company.data?.yard_address, company.data?.address]) {
    if (address?.includes(',')) {
      const spot = await findAddress(address)
      if (spot) return spot
    }
  }
  return null
}
