import type { SupabaseClient } from '@supabase/supabase-js'
import { accountTypeForPlan } from '@/lib/plan-limits'
import type { PublicPlanId } from '@/lib/plans-public'

interface NewCompany {
  plan: PublicPlanId
  name: string
  address?: string | null
  phone?: string | null
  owner: { fullName: string; email: string; password: string; phone?: string | null }
}

type Result =
  | { company: { id: string; invite_token: string }; error?: never }
  | { company?: never; error: string; emailTaken: boolean }

/** Makes a company and its owner's login. If any part fails, everything is taken back. Needs the service role client. */
export async function createCompany(admin: SupabaseClient, { plan, name, address, phone, owner }: NewCompany): Promise<Result> {
  const { data: company, error: companyError } = await admin
    .from('companies')
    .insert({ name, address: address || null, phone: phone || null, account_type: accountTypeForPlan(plan), plan_id: plan })
    .select('id, invite_token')
    .single()
  if (companyError || !company) return { error: `Company: ${companyError?.message}`, emailTaken: false }

  const { data: auth, error: authError } = await admin.auth.admin.createUser({ email: owner.email, password: owner.password, email_confirm: true })
  if (authError || !auth.user) {
    await admin.from('companies').delete().eq('id', company.id)
    return { error: `Auth: ${authError?.message ?? 'unknown'}`, emailTaken: authError?.code === 'email_exists' }
  }

  const { error: profileError } = await admin.from('users').insert({
    id: auth.user.id, company_id: company.id, full_name: owner.fullName, phone: owner.phone || null, role: 'owner', is_active: true,
  })
  if (profileError) {
    await admin.auth.admin.deleteUser(auth.user.id)
    await admin.from('companies').delete().eq('id', company.id)
    return { error: `Profile: ${profileError.message}`, emailTaken: false }
  }
  return { company }
}
