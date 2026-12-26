export const dynamic = 'force-dynamic'

import { createClient } from '@supabase/supabase-js'
import { NextRequest } from 'next/server'
import { isAdmin } from '@/lib/admin-auth'
import { createCompany } from '@/lib/create-company'
import { isPublicPlan } from '@/lib/plans-public'

function generateTempPassword() {
  return (
    Math.random().toString(36).slice(2, 8) +
    Math.random().toString(36).slice(2, 8).toUpperCase() +
    '!'
  )
}

export async function POST(request: NextRequest) {
  if (!(await isAdmin(request))) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const adminClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const body = await request.json()
  const {
    company_name,
    company_address,
    company_phone,
    owner_full_name,
    owner_email,
    owner_phone,
    plan,
    request_id, // optional — mark request as onboarded
  } = body

  if (!company_name || !owner_full_name || !owner_email) {
    return Response.json({ error: 'Missing required fields' }, { status: 400 })
  }
  if (!isPublicPlan(plan)) {
    return Response.json({ error: 'Pick a plan' }, { status: 400 })
  }

  const tempPassword = generateTempPassword()
  const { company, error } = await createCompany(adminClient, {
    plan,
    name: company_name,
    address: company_address,
    phone: company_phone,
    owner: { fullName: owner_full_name, email: owner_email, password: tempPassword, phone: owner_phone },
  })
  if (!company) return Response.json({ error }, { status: 400 })

  // Mark request onboarded if linked
  if (request_id) {
    await adminClient.from('company_requests').update({ status: 'onboarded' }).eq('id', request_id)
  }

  return Response.json({
    ok: true,
    company_id: company.id,
    owner_email,
    temp_password: tempPassword,
    invite_token: company.invite_token,
  })
}
