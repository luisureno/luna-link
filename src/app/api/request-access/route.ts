export const dynamic = 'force-dynamic'

import { createClient } from '@supabase/supabase-js'
import { NextRequest } from 'next/server'
import { ACCEPTS_REQUESTS } from '@/lib/brand'
import { PUBLIC_PLANS } from '@/lib/plans-public'

/** Anyone can call this without signing in, so every value is checked and cut to size. */
function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export async function POST(request: NextRequest) {
  if (!ACCEPTS_REQUESTS) return Response.json({ error: 'We are not taking requests right now' }, { status: 403 })

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return Response.json({ error: 'Please fill in the form' }, { status: 400 })

  // Spam trap: people never see this field
  if (body.website) return Response.json({ ok: true })

  const plan = PUBLIC_PLANS.find(p => p.id === body.plan)
  const company_name = text(body.company_name, 120)
  const contact_name = text(body.contact_name, 120)
  const email = text(body.email, 200).toLowerCase()

  if (!plan) return Response.json({ error: 'Pick who drives first.' }, { status: 400 })
  if (!company_name || !contact_name) return Response.json({ error: 'Please add your name and business name' }, { status: 400 })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: 'Please check your email address' }, { status: 400 })

  const adminClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
  // Joining twice keeps the first spot. The answer is the same, so nobody can check who is on the list.
  const { data: already, error: lookupError } = await adminClient.from('company_requests').select('id').eq('email', email).eq('status', 'new').limit(1)
  if (!lookupError && already.length > 0) return Response.json({ ok: true })

  const { error } = await adminClient.from('company_requests').insert({
    company_name,
    contact_name,
    email,
    phone: text(body.phone, 40) || null,
    // The plan they picked. The admin page reads this back when it creates the account.
    fleet_size: plan.name,
  })

  if (error) {
    console.error('[request-access] insert failed:', error)
    return Response.json({ error: 'That did not send. Please try again.' }, { status: 500 })
  }

  return Response.json({ ok: true })
}
