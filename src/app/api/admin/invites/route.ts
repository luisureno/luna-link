export const dynamic = 'force-dynamic'

import { NextRequest } from 'next/server'
import { isAdmin } from '@/lib/admin-auth'
import { serviceClient } from '@/lib/api-auth'
import { INVITE_DAYS, hashInviteToken, newInviteToken } from '@/lib/company-invites'
import { isPublicPlan } from '@/lib/plans-public'

const COLUMNS = 'id, label, plan_id, expires_at, cancelled_at, used_at, created_at, companies(name)'

export async function GET(request: NextRequest) {
  if (!(await isAdmin(request))) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const { data, error } = await serviceClient().from('company_invites').select(COLUMNS).order('created_at', { ascending: false }).limit(50)
  if (error) return Response.json({ error: 'The invites did not load' }, { status: 500 })
  return Response.json({ invites: data })
}

export async function POST(request: NextRequest) {
  if (!(await isAdmin(request))) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const label = typeof body?.label === 'string' ? body.label.trim().slice(0, 120) : ''
  if (!label) return Response.json({ error: 'Type who the link is for' }, { status: 400 })
  if (!isPublicPlan(body.plan)) return Response.json({ error: 'Pick a plan' }, { status: 400 })

  const token = newInviteToken()
  const { error } = await serviceClient().from('company_invites').insert({
    token_hash: hashInviteToken(token),
    label,
    plan_id: body.plan,
    expires_at: new Date(Date.now() + INVITE_DAYS * 86400000).toISOString(),
  })
  if (error) {
    console.error('[admin/invites] insert failed:', error)
    return Response.json({ error: 'The link was not made. Please try again.' }, { status: 500 })
  }
  // The only time the link can be seen
  return Response.json({ token })
}

/** Turns off a link that has not been used. */
export async function PATCH(request: NextRequest) {
  if (!(await isAdmin(request))) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const { data, error } = await serviceClient().from('company_invites')
    .update({ cancelled_at: new Date().toISOString() }).eq('id', String(body?.id)).is('used_at', null).select('id')
  if (error || !data.length) return Response.json({ error: 'That did not save. It may have just been used.' }, { status: 400 })
  return Response.json({ ok: true })
}
