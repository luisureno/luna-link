'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { AppLoader } from '@/components/AppLoader'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { primaryButton, smallButton } from '@/components/ui/buttons'
import { chip } from '@/components/trucks/styles'
import { JobForm, findCustomer, type JobFormValues } from '@/components/jobs/JobForm'
import { formatTime, mapsUrl } from '@/lib/format'
import { unitsLabel } from '@/lib/jobs'
import { loadRepeats, repeatSummary, saveRepeat, setRepeatActive, type RepeatJob } from '@/lib/repeats'
import type { Client, User } from '@/types'

const nameOf = (repeat: RepeatJob) => repeat.clients?.name ?? repeat.client_name

function toForm(repeat: RepeatJob): JobFormValues {
  return {
    id: repeat.id, customer: nameOf(repeat), address: repeat.address, date: repeat.start_date, time: repeat.scheduled_time?.slice(0, 5) ?? '',
    type: 'service', units: repeat.unit_count, driverIds: repeat.driver_ids, notes: repeat.notes ?? '', po: repeat.po_number ?? '',
    every: String(repeat.every_weeks), days: repeat.days.map(String),
  }
}

export default function RepeatServicePage() {
  const { profile, accountType } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [repeats, setRepeats] = useState<RepeatJob[] | null>(null)
  const [customers, setCustomers] = useState<Client[]>([])
  const [drivers, setDrivers] = useState<User[]>([])
  const [loadFailed, setLoadFailed] = useState(false)
  const [open, setOpen] = useState<RepeatJob | 'new' | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null)

  const companyId = profile?.company_id
  const isSolo = accountType === 'solo'

  useEffect(() => {
    if (companyId) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId])

  async function load() {
    const [loaded, customersRes, driversRes] = await Promise.all([
      loadRepeats(supabase, companyId!),
      supabase.from('clients').select('*').eq('company_id', companyId!).order('name'),
      supabase.from('users').select('*').eq('company_id', companyId!).eq('role', 'driver').eq('is_active', true).order('full_name'),
    ])
    if (!loaded || customersRes.error || driversRes.error) {
      setLoadFailed(true)
      return
    }
    setLoadFailed(false)
    setRepeats(loaded)
    setCustomers(customersRes.data)
    setDrivers(driversRes.data)
  }

  async function save(values: JobFormValues): Promise<boolean> {
    const clientId = findCustomer(customers, values.customer)?.id ?? null
    if (!(await saveRepeat(supabase, values, clientId, isSolo ? [profile!.id] : values.driverIds))) return false
    setOpen(null)
    setNotice({ text: t('repeat.saved') })
    await load()
    return true
  }

  async function setActive(repeat: RepeatJob, active: boolean, ask = true) {
    if (!active && ask && !confirm(t('repeat.stopAsk').replace('{customer}', nameOf(repeat)))) return
    setSaving(true)
    const saved = await setRepeatActive(supabase, repeat.id, active)
    setNotice(saved
      ? { text: t(active ? 'repeat.started' : 'repeat.stoppedNow'), undo: () => setActive(repeat, !active, false) }
      : { text: t('stop.saveError') })
    if (saved) await load()
    setSaving(false)
  }

  if (loadFailed && !repeats) {
    return (
      <Card>
        <p className="mb-5 text-lg text-ink">{t('repeat.loadError')}</p>
        <button onClick={load} className={primaryButton}>{t('home.tryAgain')}</button>
      </Card>
    )
  }
  if (!repeats || accountType === null) return <AppLoader />

  // Stopped ones go last
  const rows = [...repeats].sort((a, b) => Number(b.is_active) - Number(a.is_active))

  return (
    <div>
      <Link href={isSolo ? '/dashboard/solo/jobs' : '/dashboard/dispatch'} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1.5 px-2 text-base font-semibold text-ink"><ArrowLeft size={22} aria-hidden /> {t('sidebar.jobs')}</Link>
      <PageHeader
        title={t('repeat.title')}
        subtitle={t('repeat.subtitle')}
        action={<button onClick={() => { setNotice(null); setOpen('new') }} className={primaryButton}><Plus size={20} aria-hidden /> {t('repeat.add')}</button>}
      />

      {notice && (
        <div role="status" className="mb-5 flex min-h-14 items-center justify-between gap-4 rounded-control border border-line bg-white px-4 py-2">
          <p className="text-base font-semibold text-ink">{notice.text}</p>
          {notice.undo && <button onClick={notice.undo} disabled={saving} className={smallButton}>{t('stop.undo')}</button>}
        </div>
      )}

      {rows.length === 0 ? <Card><p className="text-lg text-muted">{t('repeat.empty')}</p></Card> : (
        <div className="space-y-3">
          {rows.map(repeat => {
            const who = drivers.filter(d => repeat.driver_ids.includes(d.id)).map(d => d.full_name).join(', ')
            return (
              <article key={repeat.id} className="rounded-card border border-line bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="break-words text-lg font-semibold leading-snug text-ink">{nameOf(repeat)}</h2>
                    <p className="text-base font-semibold text-ink">{repeatSummary(repeat, t)}</p>
                    <p className="text-[15px] text-muted">{[unitsLabel(repeat.unit_count, t), formatTime(repeat.scheduled_time), who].filter(Boolean).join(' · ')}</p>
                    {!isSolo && !who && repeat.is_active && <p className="text-[15px] font-semibold text-alert">{t('repeat.nobody')}</p>}
                    <a href={mapsUrl(repeat.address)} target="_blank" rel="noopener noreferrer" className="inline-block break-words py-1 text-[15px] text-ink underline underline-offset-2">{repeat.address}</a>
                  </div>
                  {!repeat.is_active && <span className={`${chip} bg-fill text-ink`}>{t('repeat.stopped')}</span>}
                </div>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  {repeat.is_active && <button onClick={() => { setNotice(null); setOpen(repeat) }} disabled={saving} className={smallButton}>{t('repeat.change')}</button>}
                  <button onClick={() => setActive(repeat, !repeat.is_active)} disabled={saving} className={smallButton}>{t(repeat.is_active ? 'repeat.stop' : 'repeat.start')}</button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {open && (
        <JobForm
          repeatOnly initial={open === 'new' ? undefined : toForm(open)}
          customers={customers} drivers={isSolo ? null : drivers} onClose={() => setOpen(null)} onSave={save}
        />
      )}
    </div>
  )
}
