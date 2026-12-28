'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Check, ChevronDown, ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { BusinessForm } from '@/components/setup/BusinessForm'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { BUSINESS_SAVED, loadBusiness, type Business } from '@/lib/business'
import { hasTrucking } from '@/lib/industry'
import { loadCheckLists } from '@/lib/trucks'
import { MAX_NEW_UNITS } from '@/lib/units'

interface Step {
  key: string
  /** Null for the questions about the business, which open right here. */
  href: string | null
  done: boolean
  /** How many they told us they have, and how many are added. Only when it is more than one. */
  progress?: { added: number; total: number }
}

/** The first things a new company needs to do. Ticks itself off, and goes away when everything is done. */
export function SetupGuide() {
  const { profile, accountType, industry } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [steps, setSteps] = useState<Step[] | null>(null)
  const [business, setBusiness] = useState<Business | null>(null)
  const [open, setOpen] = useState(false)
  const [asking, setAsking] = useState(false)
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
    if (localStorage.getItem(hiddenKey)) return setHidden(true)
    load()
    window.addEventListener(BUSINESS_SAVED, load)
    return () => window.removeEventListener(BUSINESS_SAVED, load)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, companyId])

  async function load() {
    const count = async (table: string, only: Record<string, string | boolean> = {}) => {
      const { count, error } = await supabase.from(table).select('id', { count: 'exact', head: true }).eq('company_id', companyId!).match(only)
      return error ? null : count ?? 0
    }
    const [about, trucks, lists, customers, jobs, units, drivers] = await Promise.all([
      loadBusiness(supabase, companyId!), count('trucks', { is_active: true }), loadCheckLists(supabase, companyId!), count('clients'), count('dispatches'), count('units', { is_active: true }), isSolo ? 1 : count('users', { role: 'driver' }),
    ])
    // Without a sure answer, show nothing: a wrong "to do" is worse than no list
    if (!about || trucks === null || !lists || customers === null || jobs === null || units === null || drivers === null) return
    const told = about === 'missing' ? null : about
    const truckGoal = told?.truck_count ?? 1
    const unitGoal = told?.unit_count ?? 1
    const unitsLeft = Math.min(unitGoal - units, MAX_NEW_UNITS)
    const progress = (added: number, total: number) => (total > 1 ? { added, total } : undefined)
    const loaded: Step[] = [
      ...(told ? [{ key: 'business', href: null, done: told.truck_count !== null }] : []),
      // They said they have none, so there is nothing to add yet
      ...(truckGoal === 0 && trucks === 0 ? [] : [
        { key: 'truck', href: `${base}/trucks`, done: trucks >= truckGoal, progress: progress(trucks, truckGoal) },
        { key: 'check', href: `${base}/trucks`, done: lists.truck !== null },
      ]),
      ...(isSolo ? [] : [{ key: 'driver', href: `${base}/drivers`, done: drivers > 0 }]),
      ...(unitGoal === 0 && units === 0 ? [] : [{ key: 'units', href: unitsLeft > 1 ? `${base}/units?add=${unitsLeft}` : `${base}/units`, done: units >= unitGoal, progress: progress(units, unitGoal) }]),
      { key: 'customer', href: `${base}/clients`, done: customers > 0 },
      { key: 'job', href: isSolo ? `${base}/jobs?new=1` : `${base}/dispatch?new=1`, done: jobs > 0 },
    ]
    setBusiness(told)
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
  const count = t('setup.count').replace('{done}', String(steps.filter(step => step.done).length)).replace('{total}', String(steps.length))
  const greeting = welcome && (
    <Modal title={t('setup.welcome').replace('{name}', profile!.full_name.split(' ')[0])} onClose={() => setWelcome(false)}>
      <div className="space-y-5 p-5">
        <p className="text-base text-ink">{t('setup.welcomeText')}</p>
        <div className="flex flex-col gap-3">
          <Link href={`${base}/how`} onClick={() => setWelcome(false)} className={`${primaryButton} w-full`}>{t('setup.watch')}</Link>
          <button onClick={() => { setWelcome(false); setOpen(true) }} className={`${outlineButton} w-full`}>{t('setup.start')}</button>
        </div>
      </div>
    </Modal>
  )

  // One thin line until someone opens it, so the day itself comes first
  if (!open) {
    return (
      <>
        <button type="button" aria-expanded={false} onClick={() => setOpen(true)} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-card border border-line bg-white px-5 py-2.5 text-left hover:bg-fill/50">
          <span className="min-w-0 text-base font-semibold text-ink">{t('setup.title')} <span className="whitespace-nowrap font-normal text-muted">· {count}</span></span>
          <ChevronDown size={22} aria-hidden className="shrink-0 text-muted" />
        </button>
        {greeting}
      </>
    )
  }

  return (
    <section aria-labelledby="setup-title" className="rounded-card border border-line bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="setup-title" className="text-xl font-bold tracking-[-0.3px] text-ink">{t('setup.title')}</h2>
          <p className="text-[15px] text-muted">{count}</p>
        </div>
        <button onClick={hide} className="min-h-11 shrink-0 text-[15px] font-semibold text-ink underline underline-offset-4">{t('setup.hide')}</button>
      </div>

      <ol className="fill-grid mt-3">
        {steps.map((step, i) => {
          const look = `flex min-h-14 w-full items-center gap-3 rounded-control border px-3.5 py-2.5 text-left hover:bg-fill/50 ${step === next ? 'border-ink' : 'border-line'}`
          const name = step.progress ? t(`setup.${step.key}Many`).replace('{total}', String(step.progress.total)) : t(`setup.${step.key}`)
          const note = step.progress ? t('setup.added').replace('{added}', String(step.progress.added)).replace('{total}', String(step.progress.total)) : t(`setup.${step.key}Text`)
          const inside = (
            <>
              <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[15px] font-bold ${step.done ? 'bg-ok text-white' : 'bg-fill text-ink'}`}>
                {step.done ? <Check size={16} strokeWidth={3} /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-base font-semibold ${step.done ? 'text-muted' : 'text-ink'}`}>{name}{step.done && <span className="sr-only"> ({t('stop.done')})</span>}</span>
                {!step.done && <span className="block text-[15px] text-muted">{note}</span>}
              </span>
              {!step.done && <ChevronRight size={20} aria-hidden className="shrink-0 text-muted" />}
            </>
          )
          return <li key={step.key}>{step.href ? <Link href={step.href} className={look}>{inside}</Link> : <button type="button" onClick={() => setAsking(true)} className={look}>{inside}</button>}</li>
        })}
      </ol>
      <button type="button" aria-expanded onClick={() => setOpen(false)} className="mt-1 min-h-11 text-[15px] font-semibold text-ink underline underline-offset-4">{t('setup.less')}</button>
      <Link href={`${base}/how`} className={`${outlineButton} mt-2 w-full`}>{t('setup.watch')}</Link>

      {asking && business && <BusinessForm business={business} onClose={() => setAsking(false)} />}
      {greeting}
    </section>
  )
}
