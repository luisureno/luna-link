'use client'

import { useState, useMemo  } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Logo } from '@/components/ui/Logo'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    setError('')
    setLoading(true)

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password })

      if (authError || !data.user) {
        setError(authError?.message ?? 'Invalid email or password')
        setLoading(false)
        return
      }

      let role: string | null = null
      try {
        const { data: profile } = await supabase.from('users').select('role').eq('id', data.user.id).single()
        role = (profile as { role?: string } | null)?.role ?? null
      } catch {
        // Profile fetch failed — default redirect is fine
      }

      // Hard redirect ensures the session cookie is fully committed before the
      // next page mounts — prevents mobile Safari from seeing a stale auth state.
      const next = new URLSearchParams(window.location.search).get('next') ?? ''
      // Only back to a scanned sticker, so a link cannot send people anywhere else
      const sticker = /^\/u\/[0-9a-f]{20}$/.test(next) ? next : null
      window.location.replace(sticker ?? (role === 'driver' ? '/driver' : '/dashboard'))
    } catch (err) {
      setError('Could not connect. Check your internet and try again.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-full flex items-center justify-center bg-[#F8F7F5]">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center justify-center gap-2 mb-1 hover:opacity-70 transition-opacity">
            <Logo className="text-4xl text-gray-900" />
          </Link>
          <p className="text-sm text-gray-500 mt-1">Sign in to your account</p>
        </div>

        <div className="bg-white border border-gray-200 rounded-card p-6">
          {error && (
            <div className="mb-4 px-3 py-2 bg-red-50 border border-red-200 rounded-control text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-control text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900"
                placeholder="you@company.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-control text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900"
                placeholder="••••••••"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-11 py-2 bg-ink text-white text-sm font-medium rounded-control hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
