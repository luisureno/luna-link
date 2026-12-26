'use client'

import { useEffect, useState } from 'react'
import { Card } from '@/components/ui/Card'
import { outlineButton, primaryButton, smallButton } from '@/components/ui/buttons'
import { chip, field, fieldLabel } from '@/components/trucks/styles'
import { formatDate } from '@/lib/format'
import { PUBLIC_PLANS, type PublicPlanId } from '@/lib/plans-public'

interface Invite {
  id: string
  label: string
  plan_id: string
  expires_at: string
  cancelled_at: string | null
  used_at: string | null
  companies: { name: string } | null
}

function stateOf(invite: Invite): { text: string; style: string; open?: boolean } {
  if (invite.used_at) return { text: 'Joined', style: 'bg-ok text-white' }
  if (invite.cancelled_at) return { text: 'Turned off', style: 'bg-fill text-ink' }
  if (new Date(invite.expires_at) < new Date()) return { text: 'Ran out', style: 'bg-fill text-ink' }
  return { text: 'Waiting', style: 'bg-ink text-white', open: true }
}

/** Makes one-time links that let a company set up its own account. */
export function InviteCompany() {
  const [invites, setInvites] = useState<Invite[]>([])
  const [label, setLabel] = useState('')
  const [plan, setPlan] = useState<PublicPlanId>('solo')
  const [link, setLink] = useState<{ url: string; label: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { load() }, [])

  async function send(method: string, body?: object) {
    const res = await fetch('/api/admin/invites', { method, ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) }).catch(() => null)
    const data = await res?.json().catch(() => null)
    if (res?.ok) return data
    setError(data?.error ?? 'Could not connect. Check your internet and try again.')
    return null
  }

  async function load() {
    const data = await send('GET')
    if (data) setInvites(data.invites)
  }

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSaving(true)
    const data = await send('POST', { label, plan })
    setSaving(false)
    if (!data) return
    setLink({ url: `${window.location.origin}/invite/${data.token}`, label: label.trim() })
    setCopied(false)
    setLabel('')
    load()
  }

  async function turnOff(invite: Invite) {
    if (!confirm(`Turn off the link for ${invite.label}? It will stop working.`)) return
    setError('')
    if (await send('PATCH', { id: invite.id })) load()
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link!.url)
      setCopied(true)
    } catch {
      setError('Copying did not work. Press and hold the link to copy it.')
    }
  }

  return (
    <Card title="Invite a company">
      <p className="mb-5 text-base text-muted">You get a link to send them. They pick their own password. It works once, for 7 days.</p>

      {link ? (
        <div role="status" className="space-y-3 rounded-control border border-line bg-fill p-4">
          <p className="text-base font-semibold text-ink">Link for {link.label}</p>
          <p className="select-all break-all text-[15px] text-ink">{link.url}</p>
          <p className="text-[15px] text-muted">Copy it now. You will not see it again, but you can always make a new one.</p>
          <div className="flex flex-wrap gap-3">
            <button onClick={copy} className={primaryButton}>{copied ? 'Copied' : 'Copy link'}</button>
            <button onClick={() => setLink(null)} className={outlineButton}>Done</button>
          </div>
        </div>
      ) : (
        <form onSubmit={create} className="space-y-4">
          <div>
            <label htmlFor="invite-label" className={fieldLabel}>Who is it for?</label>
            <input id="invite-label" required maxLength={120} autoComplete="off" placeholder="Business or person" className={field} value={label} onChange={e => setLabel(e.target.value)} />
          </div>
          <div>
            <label htmlFor="invite-plan" className={fieldLabel}>Plan</label>
            <select id="invite-plan" className={field} value={plan} onChange={e => setPlan(e.target.value as PublicPlanId)}>
              {PUBLIC_PLANS.map(p => <option key={p.id} value={p.id}>{p.name}: {p.includes[0]}</option>)}
            </select>
          </div>
          <button type="submit" disabled={saving} className={primaryButton}>{saving ? 'Making the link…' : 'Make a link'}</button>
        </form>
      )}
      {error && <p role="alert" className="mt-3 text-[15px] font-semibold text-alert">{error}</p>}

      {invites.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-t border-line">
          {invites.map(invite => {
            const state = stateOf(invite)
            return (
              <li key={invite.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="break-words text-base font-semibold text-ink">{invite.companies?.name ?? invite.label}</p>
                  <p className="text-[15px] text-muted">{[PUBLIC_PLANS.find(p => p.id === invite.plan_id)?.name, state.open && `good until ${formatDate(invite.expires_at)}`].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`${chip} ${state.style}`}>{state.text}</span>
                  {state.open && <button onClick={() => turnOff(invite)} className={smallButton}>Turn off</button>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
