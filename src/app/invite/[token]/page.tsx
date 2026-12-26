'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { AppLoader } from '@/components/AppLoader'
import { Logo } from '@/components/ui/Logo'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { field, fieldLabel } from '@/components/trucks/styles'

type State = 'checking' | 'ready' | 'notValid' | 'offline' | 'made'

/** Where a new company makes its own account, from a link sent by the admin. */
export default function InvitePage() {
  const { token } = useParams<{ token: string }>()
  const supabase = useMemo(() => createClient(), [])
  const [state, setState] = useState<State>('checking')
  const [values, setValues] = useState({ company_name: '', full_name: '', email: '', phone: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    check()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function check() {
    setState('checking')
    const res = await fetch(`/api/invite?token=${encodeURIComponent(token)}`).catch(() => null)
    setState(res?.ok ? 'ready' : res?.status === 404 ? 'notValid' : 'offline')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (saving) return
    setError('')
    setSaving(true)
    const res = await fetch('/api/invite', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...values, token }),
    }).catch(() => null)
    if (!res?.ok) {
      setError((await res?.json().catch(() => null))?.error ?? 'Could not connect. Check your internet and try again.')
      setSaving(false)
      return
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: values.email.trim(), password: values.password })
    if (signInError) return setState('made')
    // A full page load, so the new session is in place before the app opens
    window.location.replace('/dashboard')
  }

  const input = (name: keyof typeof values, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={name} className={fieldLabel}>{label}</label>
      <input id={name} required maxLength={120} className={field} value={values[name]} onChange={e => setValues({ ...values, [name]: e.target.value })} {...props} />
    </div>
  )

  if (state === 'checking') return <AppLoader />

  return (
    <main className="flex min-h-full items-center justify-center bg-page p-4">
      <div className="w-full max-w-md py-6">
        <div className="mb-6 text-center">
          <Logo className="text-4xl text-ink" />
        </div>
        <div className="rounded-card border border-line bg-white p-6">
          {state === 'notValid' && (
            <>
              <h1 className="text-2xl font-bold text-ink">This link does not work anymore</h1>
              <p className="mt-2 text-base text-muted">It has been used or has run out. Ask the person who sent it for a new one.</p>
              <Link href="/login" className={`${outlineButton} mt-5 w-full`}>I already have an account</Link>
            </>
          )}
          {state === 'offline' && (
            <>
              <h1 className="text-2xl font-bold text-ink">We could not check your link</h1>
              <p className="mt-2 text-base text-muted">Check your internet and try again.</p>
              <button onClick={check} className={`${primaryButton} mt-5 w-full`}>Try again</button>
            </>
          )}
          {state === 'made' && (
            <>
              <h1 className="text-2xl font-bold text-ink">Your account is ready</h1>
              <p className="mt-2 text-base text-muted">Sign in with the email and password you just picked.</p>
              <Link href="/login" className={`${primaryButton} mt-5 w-full`}>Sign in</Link>
            </>
          )}
          {state === 'ready' && (
            <>
              <h1 className="text-2xl font-bold text-ink">Set up your business</h1>
              <p className="mt-1 text-base text-muted">This takes a minute.</p>
              <form onSubmit={submit} className="mt-5 space-y-4">
                {input('company_name', 'Business name', { autoComplete: 'organization' })}
                {input('full_name', 'Your name', { autoComplete: 'name' })}
                {input('email', 'Email', { type: 'email', autoComplete: 'username', maxLength: 200 })}
                {input('phone', 'Phone (optional)', { type: 'tel', autoComplete: 'tel', required: false, maxLength: 40 })}
                <div>
                  {input('password', 'Pick a password', { type: showPassword ? 'text' : 'password', autoComplete: 'new-password', minLength: 8, maxLength: 72 })}
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[15px] text-muted">At least 8 characters</p>
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="min-h-11 text-[15px] font-semibold text-ink underline underline-offset-4">{showPassword ? 'Hide' : 'Show'}</button>
                  </div>
                </div>
                {error && <p role="alert" className="text-[15px] font-semibold text-alert">{error}</p>}
                <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>{saving ? 'Setting up…' : 'Create my account'}</button>
              </form>
            </>
          )}
        </div>
      </div>
    </main>
  )
}
