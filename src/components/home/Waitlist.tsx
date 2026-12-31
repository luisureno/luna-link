'use client'

import { useState } from 'react'
import { PartyPopper } from 'lucide-react'
import type { PublicPlanId } from '@/lib/plans-public'

const field = 'mt-1.5 min-h-12 w-full rounded-control border border-[#B9B9B3] bg-white px-4 py-2 text-base font-normal text-ink focus:outline-none focus:ring-2 focus:ring-ink'

const FIELDS = [
  { name: 'contact_name', label: 'Your name', type: 'text', autoComplete: 'name', maxLength: 120 },
  { name: 'company_name', label: 'Business name', type: 'text', autoComplete: 'organization', maxLength: 120 },
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email', maxLength: 200 },
]

/** The plans, in everyday words. Driver limits must match PLAN_LIMITS in plan-limits.ts. */
const SIZES: { plan: PublicPlanId; label: string; detail: string }[] = [
  { plan: 'solo', label: 'Just me', detail: 'One login' },
  { plan: 'starter', label: 'A few drivers', detail: 'Up to 5' },
  { plan: 'fleet', label: 'Bigger crew', detail: 'Up to 20' },
]

/** Pick what fits, leave a name and email. Saved for the admin page; no account is made. */
export function Waitlist() {
  const [picked, setPicked] = useState<PublicPlanId | null>(null)
  const [status, setStatus] = useState<'idle' | 'sending'>('idle')
  const [error, setError] = useState('')
  const [joined, setJoined] = useState<{ name: string; email: string } | null>(null)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const body = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    if (!body.plan) return setError('Pick who drives first.')
    setStatus('sending')
    setError('')
    try {
      const res = await fetch('/api/request-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error)
      }
      setJoined({ name: body.contact_name.trim().split(/\s+/)[0], email: body.email.trim() })
    } catch (err) {
      setError((err instanceof Error && err.message) || 'That did not send. Please try again.')
    }
    setStatus('idle')
  }

  if (joined) {
    return (
      <div role="status" className="mx-auto max-w-xl fade-in rounded-sheet bg-white px-6 py-12 text-center text-ink">
        <PartyPopper size={44} aria-hidden className="mx-auto" />
        <h2 className="mt-5 break-words text-[28px] font-extrabold leading-tight tracking-[-0.03em]">You’re on the list, {joined.name}!</h2>
        <p className="mt-3 text-lg text-muted">You’ll be one of the first to get in, for free. When it’s your turn, we’ll write to <strong className="break-all text-ink">{joined.email}</strong>.</p>
      </div>
    )
  }

  return (
    <div>
      <h2 className="text-center text-[28px] font-extrabold leading-[1.1] tracking-[-0.02em] text-balance md:text-[38px]">Be first in line. Get in free.</h2>
      <p className="mx-auto mt-4 max-w-xl text-center text-white/80">We’re letting in a few businesses at a time. Join the waitlist and you’ll be one of the first, at no cost.</p>

      <form onSubmit={handleSubmit} className="mx-auto mt-8 max-w-xl rounded-sheet bg-white p-5 text-left text-ink md:p-8">
        <fieldset>
          <legend className="font-semibold">Who drives?</legend>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
            {SIZES.map(({ plan, label, detail }) => (
              <label key={plan} className={`flex min-h-14 cursor-pointer items-center justify-between gap-2 rounded-control border-2 px-4 py-2 transition-colors has-focus-visible:ring-4 has-focus-visible:ring-accent sm:flex-col sm:justify-center sm:gap-0 ${picked === plan ? 'border-ink bg-ink text-white' : 'border-line hover:bg-fill'}`}>
                <input type="radio" name="plan" value={plan} checked={picked === plan} onChange={() => { setPicked(plan); setError('') }} className="sr-only" />
                <span className="font-bold">{label}</span>
                <span className={`text-[15px] ${picked === plan ? 'text-white/80' : 'text-muted'}`}>{detail}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {FIELDS.map(({ label, ...input }) => (
          <label key={input.name} className="mt-4 block font-semibold">
            {label}
            <input {...input} required className={field} />
          </label>
        ))}
          {/* Hidden from people. Spam bots fill it in, and the server drops those. */}
          <div aria-hidden className="hidden">
            <input name="website" tabIndex={-1} autoComplete="off" />
          </div>
          {error && <p role="alert" className="mt-4 text-base font-semibold text-alert">{error}</p>}
          <button type="submit" disabled={status === 'sending'} className="mt-5 min-h-13 w-full rounded-control bg-accent px-7 text-lg font-bold text-ink hover:bg-[#E9773F] focus:outline-none focus-visible:ring-4 focus-visible:ring-ink disabled:opacity-60">
            {status === 'sending' ? 'Joining…' : 'Join the waitlist'}
          </button>
          <p className="mt-3 text-center text-base text-balance text-muted">No card needed. We only use your email to tell you about your spot.</p>
      </form>
    </div>
  )
}
