import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import type { Role } from '@/types'

export interface ApiUser {
  id: string
  company_id: string
  role: Role
}

type ApiAuthResult = { user: ApiUser; response?: never } | { user?: never; response: Response }

/**
 * Every route that uses the service role key must call this first: that key
 * bypasses RLS, and proxy.ts does not guard /api paths.
 * Take company_id from the returned user, never from the request.
 */
export async function requireUser(roles?: readonly Role[]): Promise<ApiAuthResult> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { response: Response.json({ error: 'Please sign in' }, { status: 401 }) }
  }

  const { data: profile } = await supabase
    .from('users')
    .select('id, company_id, role, is_active')
    .eq('id', user.id)
    .single()

  if (!profile?.company_id || profile.is_active === false) {
    return { response: Response.json({ error: 'No active account' }, { status: 403 }) }
  }
  if (roles && !roles.includes(profile.role as Role)) {
    return { response: Response.json({ error: 'You do not have access to this' }, { status: 403 }) }
  }

  return { user: { id: profile.id, company_id: profile.company_id, role: profile.role as Role } }
}

export const MANAGERS: readonly Role[] = ['owner', 'dispatcher']

/** Service role client. Bypasses RLS: call requireUser() first and filter by company_id. */
export function serviceClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}
