'use client'

import { useState } from 'react'
import { Check } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { FREE_FOR_NOW, FREE_LABEL } from '@/lib/brand'
import { PUBLIC_PLANS, type PublicPlanId } from '@/lib/plans-public'

const field = 'mt-1 min-h-11 w-full rounded-control border border-[#D0D0CB] px-3.5 py-2 text-base text-ink focus:outline-none focus:ring-2 focus:ring-ink'

const FIELDS = [
  { name: 'company_name', label: 'Business name', type: 'text', autoComplete: 'organization', required: true, maxLength: 120 },
  { name: 'contact_name', label: 'Your name', type: 'text', autoComplete: 'name', required: true, maxLength: 120 },
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email', required: true, maxLength: 200 },
  { name: 'phone', label: 'Phone (optional)', type: 'tel', autoComplete: 'tel', required: false, maxLength: 40 },
]

export function Plans() {
  const [picked, setPicked] = useState<PublicPlanId | null>(null)
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState('')

  function open(plan: PublicPlanId) {
    setStatus('idle')
    setError('')
    setPicked(plan)
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const body = Object.fromEntries(new FormData(e.currentTarget))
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
      setStatus('sent')
    } catch (err) {
      setError((err instanceof Error && err.message) || 'That did not send. Please try again.')
      setStatus('idle')
    }
  }

  return (
    <section id="plans" className="scroll-mt-6">
      <h2 className="text-[28px] font-bold tracking-[-0.02em] md:text-[32px]">Pick what fits you</h2>
      <p className="mt-1 max-w-xl text-lg text-muted">
        {FREE_FOR_NOW && 'Every plan is free while we finish building. '}We’re letting in a few businesses at a time, so ask for access and we’ll get back to you.
      </p>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {PUBLIC_PLANS.map(plan => (
          <div key={plan.id} className="flex flex-col rounded-card border border-line bg-white p-6">
            <h3 className="text-2xl font-bold tracking-tight">{plan.name}</h3>
            <p className="mt-1 text-base text-muted">{plan.who}</p>
            {FREE_FOR_NOW && <p className="mt-4 text-xl font-bold">{FREE_LABEL}</p>}
            <ul className="mb-6 mt-5 space-y-2.5">
              {plan.includes.map(item => (
                <li key={item} className="flex items-start gap-2.5 text-base">
                  <Check size={20} aria-hidden className="mt-0.5 shrink-0 text-ok" />
                  {item}
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => open(plan.id)} aria-label={`Ask for access to ${plan.name}`} className={`${outlineButton} mt-auto w-full`}>
              Ask for access
            </button>
          </div>
        ))}
      </div>

      {picked && (
        <Modal title={status === 'sent' ? 'Thank you' : 'Ask for access'} onClose={() => setPicked(null)}>
          {status === 'sent' ? (
            <div className="space-y-5 p-5">
              <p role="status" className="text-lg">We got your request and will get back to you.</p>
              <button type="button" onClick={() => setPicked(null)} className={`${primaryButton} w-full`}>Close</button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <label className="block text-[15px] font-semibold">
                Plan
                <select name="plan" defaultValue={picked} className={field}>
                  {PUBLIC_PLANS.map(plan => <option key={plan.id} value={plan.id}>{plan.name}: {plan.includes[0]}</option>)}
                </select>
              </label>
              {FIELDS.map(({ label, ...input }) => (
                <label key={input.name} className="block text-[15px] font-semibold">
                  {label}
                  <input {...input} className={field} />
                </label>
              ))}
              {/* Hidden from people. Spam bots fill it in, and the server drops those. */}
              <div aria-hidden className="hidden">
                <input name="website" tabIndex={-1} autoComplete="off" />
              </div>
              {error && <p role="alert" className="text-base font-semibold text-alert">{error}</p>}
              <button type="submit" disabled={status === 'sending'} className={`${primaryButton} w-full`}>
                {status === 'sending' ? 'Sending…' : 'Send request'}
              </button>
            </form>
          )}
        </Modal>
      )}
    </section>
  )
}
