export const dynamic = 'force-dynamic'

import { NextRequest } from 'next/server'
import { serviceClient } from '@/lib/api-auth'
import { hashInviteToken } from '@/lib/company-invites'
import { createCompany } from '@/lib/create-company'
import { isPublicPlan } from '@/lib/plans-public'

const NOT_VALID = 'This link has been used or has run out. Ask for a new one.'

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/** Is this link still good? Says nothing else about it. */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token') ?? ''
  const { data, error } = await serviceClient().from('company_invites').select('id')
    .eq('token_hash', hashInviteToken(token)).is('used_at', null).is('cancelled_at', null).gt('expires_at', new Date().toISOString()).maybeSingle()
  if (error) return Response.json({ error: 'Please try again' }, { status: 500 })
  return data ? Response.json({ ok: true }) : Response.json({ error: NOT_VALID }, { status: 404 })
}

/** Makes the company and its owner. Anyone with a link can call this, so every value is checked. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const token = text(body?.token, 100)
  const companyName = text(body?.company_name, 120)
  const fullName = text(body?.full_name, 120)
  const email = text(body?.email, 200).toLowerCase()
  const password = typeof body?.password === 'string' ? body.password : ''

  if (!companyName || !fullName) return Response.json({ error: 'Add your business name and your name' }, { status: 400 })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: 'Check your email address' }, { status: 400 })
  if (password.length < 8 || password.length > 72) return Response.json({ error: 'Use a password with 8 to 72 characters' }, { status: 400 })

  const admin = serviceClient()
  // Take the link first, so two people opening it at once cannot both use it
  const { data: invite, error } = await admin.from('company_invites').update({ used_at: new Date().toISOString() })
    .eq('token_hash', hashInviteToken(token)).is('used_at', null).is('cancelled_at', null).gt('expires_at', new Date().toISOString())
    .select('id, plan_id').maybeSingle()
  if (error) return Response.json({ error: 'That did not work. Please try again.' }, { status: 500 })
  if (!invite || !isPublicPlan(invite.plan_id)) return Response.json({ error: NOT_VALID }, { status: 404 })

  const result = await createCompany(admin, { plan: invite.plan_id, name: companyName, phone: text(body.phone, 40), owner: { fullName, email, password, phone: text(body.phone, 40) } })
  if (!result.company) {
    // Give the link back so they can try again
    await admin.from('company_invites').update({ used_at: null }).eq('id', invite.id)
    if (result.emailTaken) return Response.json({ error: 'That email already has an account. Use a different email.' }, { status: 400 })
    console.error('[invite] company not created:', result.error)
    return Response.json({ error: 'Your account was not made. Please try again.' }, { status: 500 })
  }

  await admin.from('company_invites').update({ company_id: result.company.id }).eq('id', invite.id)
  return Response.json({ ok: true })
}
