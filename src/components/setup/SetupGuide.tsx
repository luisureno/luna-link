'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { hasTrucking } from '@/lib/industry'
import { loadCheckLists } from '@/lib/trucks'

interface Step {
  key: string
  href: string
  done: boolean
}

/** The first things a new company needs to do. Ticks itself off, and goes away when everything is done. */
export function SetupGuide() {
  const { profile, accountType, industry } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [steps, setSteps] = useState<Step[] | null>(null)
  const [hidden, setHidden] = useState(false)
  const [welcome, setWelcome] = useState(false)

  const isSolo = accountType === 'solo'
  const base = isSolo ? '/dashboard/solo' : '/dashboard'
  const companyId = profile?.company_id
  const show = !!profile && profile.role !== 'driver' && !hasTrucking(industry)
  const hiddenKey = `setup_hidden_${companyId}`
  const welcomeKey = `welcome_seen_${profile?.id}`

  useEffect(() => {
    if (!show) return
    if (localStorage.getItem(hiddenKey)) setHidden(true)
    else load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, companyId])

  async function load() {
    const has = async (table: string, role?: string) => {
      let query = supabase.from(table).select('id', { count: 'exact', head: true }).eq('company_id', companyId!)
      if (role) query = query.eq('role', role)
      const { count, error } = await query
      return error ? null : (count ?? 0) > 0
    }
    const [truck, lists, customer, job, units, driver] = await Promise.all([
      has('trucks'), loadCheckLists(supabase, companyId!), has('clients'), has('dispatches'), has('units'), isSolo || has('users', 'driver'),
    ])
    // Without a sure answer, show nothing: a wrong "to do" is worse than no list
    if (truck === null || !lists || customer === null || job === null || units === null || driver === null) return
    const loaded: Step[] = [
      { key: 'truck', href: `${base}/trucks`, done: truck },
      { key: 'check', href: `${base}/trucks`, done: lists.truck !== null },
      ...(isSolo ? [] : [{ key: 'driver', href: `${base}/drivers`, done: driver }]),
      { key: 'units', href: `${base}/units`, done: units },
      { key: 'customer', href: `${base}/clients`, done: customer },
      { key: 'job', href: isSolo ? `${base}/jobs?new=1` : `${base}/dispatch?new=1`, done: job },
    ]
    setSteps(loaded)
    if (loaded.some(step => !step.done)) await welcomeOnce()
  }

  /** Once per person, on any device. It counts as seen when it opens, so leaving without closing it does not bring it back. */
  async function welcomeOnce() {
    if (localStorage.getItem(welcomeKey)) return
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    localStorage.setItem(welcomeKey, '1')
    if (user.user_metadata?.welcome_seen) return
    setWelcome(true)
    await supabase.auth.updateUser({ data: { welcome_seen: true } })
  }

  function hide() {
    localStorage.setItem(hiddenKey, '1')
    setHidden(true)
  }

  if (!show || hidden || !steps || steps.every(step => step.done)) return null
  const next = steps.find(step => !step.done)

  return (
    <section aria-labelledby="setup-title" className="rounded-card border border-line bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="setup-title" className="text-xl font-bold tracking-[-0.3px] text-ink">{t('setup.title')}</h2>
          <p className="text-[15px] text-muted">{t('setup.count').replace('{done}', String(steps.filter(step => step.done).length)).replace('{total}', String(steps.length))}</p>
        </div>
        <button onClick={hide} className="min-h-11 shrink-0 text-[15px] font-semibold text-ink underline underline-offset-4">{t('setup.hide')}</button>
      </div>

      <ol className="mt-3 space-y-2">
        {steps.map((step, i) => (
          <li key={step.key}>
            <Link href={step.href} className={`flex min-h-14 items-center gap-3 rounded-control border px-3.5 py-2.5 hover:bg-fill/50 ${step === next ? 'border-ink' : 'border-line'}`}>
              <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[15px] font-bold ${step.done ? 'bg-ok text-white' : 'bg-fill text-ink'}`}>
                {step.done ? <Check size={16} strokeWidth={3} /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-base font-semibold ${step.done ? 'text-muted' : 'text-ink'}`}>{t(`setup.${step.key}`)}{step.done && <span className="sr-only"> ({t('stop.done')})</span>}</span>
                {!step.done && <span className="block text-[15px] text-muted">{t(`setup.${step.key}Text`)}</span>}
              </span>
              {!step.done && <ChevronRight size={20} aria-hidden className="shrink-0 text-muted" />}
            </Link>
          </li>
        ))}
      </ol>
      <Link href={`${base}/how`} className={`${outlineButton} mt-4 w-full`}>{t('setup.watch')}</Link>

      {welcome && (
        <Modal title={t('setup.welcome').replace('{name}', profile!.full_name.split(' ')[0])} onClose={() => setWelcome(false)}>
          <div className="space-y-5 p-5">
            <p className="text-base text-ink">{t('setup.welcomeText')}</p>
            <div className="flex flex-col gap-3">
              <Link href={`${base}/how`} onClick={() => setWelcome(false)} className={`${primaryButton} w-full`}>{t('setup.watch')}</Link>
              <button onClick={() => setWelcome(false)} className={`${outlineButton} w-full`}>{t('setup.start')}</button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  )
}
