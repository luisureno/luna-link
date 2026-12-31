export const dynamic = 'force-dynamic'
export const maxDuration = 20

import { NextRequest } from 'next/server'
import { requireUser, serviceClient } from '@/lib/api-auth'
import { streetIdeas } from '@/lib/address-ideas'
import { homeOf } from '@/lib/home-spot'
import type { Spot } from '@/lib/units'

const SHOWN = 5
const USED_SHOWN = 3
/** Someone typing asks many times in a row. Short, so a yard that was just set counts right away. */
const HOME_FOR = 60_000
const homes = new Map<string, { home: Promise<Spot | null>; until: number }>()

function homeFor(admin: ReturnType<typeof serviceClient>, companyId: string) {
  const known = homes.get(companyId)
  if (known && known.until > Date.now()) return known.home
  if (homes.size > 500) homes.clear()
  const home = homeOf(admin, companyId).catch(() => null)
  homes.set(companyId, { home, until: Date.now() + HOME_FOR })
  return home
}

const plain = (text: string) => text.toLowerCase().replace(/[.,#]/g, ' ').replace(/\s+/g, ' ').trim()

/** { text, town } answers with addresses this could be: ones this company used before, then streets nearby. */
export async function POST(request: NextRequest) {
  const auth = await requireUser()
  if (auth.response) return auth.response
  const companyId = auth.user.company_id
  const body = await request.json().catch(() => null)
  if (typeof body?.text !== 'string' || (body.town !== undefined && typeof body.town !== 'string')) return Response.json({ error: 'bad_request' }, { status: 400 })
  const text = body.text.trim().slice(0, 100)
  const town = (body.town ?? '').trim().slice(0, 80)
  if (text.length < 3) return Response.json({ ideas: [] })

  const admin = serviceClient()
  const [clients, units, jobs, streets] = await Promise.all([
    admin.from('clients').select('address').eq('company_id', companyId).not('address', 'is', null).limit(1000),
    admin.from('units').select('address').eq('company_id', companyId).not('address', 'is', null).limit(1000),
    admin.from('dispatches').select('job_site_address').eq('company_id', companyId).not('job_site_address', 'is', null).order('created_at', { ascending: false }).limit(300),
    homeFor(admin, companyId).then(home => streetIdeas(text, town, home)),
  ])
  const wanted = plain(text)
  const saved: string[] = [
    ...(clients.data ?? []).map(row => row.address), ...(units.data ?? []).map(row => row.address), ...(jobs.data ?? []).map(row => row.job_site_address),
  ]
  // "washington" finds "200 W Washington St" too
  const matching = saved.map(address => address.trim()).filter(address => plain(address).startsWith(wanted) || plain(address).includes(` ${wanted}`))
  const seen = new Set<string>()
  const fresh = (address: string) => !seen.has(plain(address)) && !!seen.add(plain(address))
  // The ones with a city first: those need no more typing
  const used = matching.sort((a, b) => Number(b.includes(',')) - Number(a.includes(','))).filter(fresh).slice(0, USED_SHOWN)
  const ideas = [...used.map(address => ({ address, used: true })), ...streets.filter(fresh).map(address => ({ address, used: false }))]
  return Response.json({ ideas: ideas.slice(0, SHOWN) })
}
