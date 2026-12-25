export const dynamic = 'force-dynamic'

import { randomBytes } from 'node:crypto'
import { NextRequest } from 'next/server'
import { MANAGERS, requireUser, serviceClient } from '@/lib/api-auth'
import type { Role } from '@/types'

const ROLES: readonly Role[] = ['owner', 'dispatcher', 'driver']

export async function POST(request: NextRequest) {
  const auth = await requireUser(MANAGERS)
  if (auth.response) return auth.response

  const { email, full_name, phone, role, truck_number } = await request.json()

  if (!email?.trim() || !full_name?.trim() || !ROLES.includes(role)) {
    return Response.json({ error: 'Name, email and role are required' }, { status: 400 })
  }
  if (role !== 'driver' && auth.user.role !== 'owner') {
    return Response.json({ error: 'Only the owner can add owners or dispatchers' }, { status: 403 })
  }

  const adminClient = serviceClient()
  const tempPassword = `${randomBytes(9).toString('base64url')}!7a`

  const { data, error } = await adminClient.auth.admin.createUser({
    email: email.trim(),
    password: tempPassword,
    email_confirm: true,
  })

  if (error || !data.user) {
    return Response.json({ error: error?.message ?? 'Failed to create user' }, { status: 400 })
  }

  const { error: profileError } = await adminClient.from('users').insert({
    id: data.user.id,
    company_id: auth.user.company_id,
    full_name: full_name.trim(),
    phone: phone || null,
    role,
    truck_number: truck_number || null,
  })

  if (profileError) {
    await adminClient.auth.admin.deleteUser(data.user.id)
    return Response.json({ error: profileError.message }, { status: 400 })
  }

  return Response.json({ userId: data.user.id, temp_password: tempPassword })
}
