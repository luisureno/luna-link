'use client'

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { User as SupabaseUser } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import type { User, Role, AccountType } from '@/types'
import type { Industry } from '@/lib/industry'

interface AuthContextValue {
  supabaseUser: SupabaseUser | null
  profile: User | null
  role: Role | null
  accountType: AccountType | null
  /** What kind of business it is. Decides if the trucking screens show. */
  industry: Industry | null
  loading: boolean
  /** Gets the name and company again after they were changed. */
  reloadProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue>({
  supabaseUser: null,
  profile: null,
  role: null,
  accountType: null,
  industry: null,
  loading: true,
  reloadProfile: async () => {},
  signOut: async () => {},
})

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [supabaseUser, setSupabaseUser] = useState<SupabaseUser | null>(null)
  const [profile, setProfile] = useState<User | null>(null)
  const [accountType, setAccountType] = useState<AccountType | null>(null)
  const [industry, setIndustry] = useState<Industry | null>(null)
  const [loading, setLoading] = useState(true)
  const supabase = useMemo(() => createClient(), [])
  /** Whose profile is loaded now. */
  const loadedUserId = useRef<string | null>(null)

  useEffect(() => {
    let settled = false

    // Bootstrap immediately from existing session — critical for mobile Safari
    // where onAuthStateChange can fire late after a soft navigation.
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (settled) return
      settled = true
      setSupabaseUser(session?.user ?? null)
      if (session?.user) {
        fetchProfile(session.user.id)
      } else {
        setLoading(false)
      }
    })

    // Never wait for a Supabase call inside this callback. It also runs each time someone
    // comes back to the tab, while the sign-in lock is held, and the call would wait on that
    // same lock: from then on nothing loads, saves or signs out.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      settled = true
      setSupabaseUser(session?.user ?? null)
      if (session?.user) {
        const userId = session.user.id
        // Coming back to the tab as the same person needs no new profile
        if (loadedUserId.current !== userId) setTimeout(() => fetchProfile(userId), 0)
      } else {
        loadedUserId.current = null
        setProfile(null)
        setAccountType(null)
        setIndustry(null)
        setLoading(false)
      }
    })

    return () => subscription.unsubscribe()
  }, [supabase])

  async function fetchProfile(userId: string) {
    const load = (columns: string) => supabase.from('users').select(`*, companies(${columns})`).eq('id', userId).single()
    let { data, error } = await load('account_type, name, industry, logo_url')
    // Migration 021 has not been run yet
    if (error?.code === '42703') ({ data, error } = await load('account_type, name, logo_url'))
    if (data) {
      loadedUserId.current = userId
      const loaded = data as unknown as User & { companies?: { account_type?: AccountType; industry?: Industry } }
      setProfile(loaded)
      setAccountType(loaded.companies?.account_type ?? null)
      setIndustry(loaded.companies?.industry ?? null)
    }
    setLoading(false)
  }

  async function signOut() {
    try {
      await supabase.auth.signOut()
    } catch {
      // ignore — always redirect regardless
    }
    window.location.replace('/login')
  }

  const value = useMemo<AuthContextValue>(
    () => ({ supabaseUser, profile, role: profile?.role ?? null, accountType, industry, loading, reloadProfile: async () => { if (supabaseUser) await fetchProfile(supabaseUser.id) }, signOut }),
    [supabaseUser, profile, accountType, industry, loading]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
