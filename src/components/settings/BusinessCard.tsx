'use client'

import { useEffect, useMemo, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { DetailsForm } from '@/components/settings/DetailsForm'
import { Card } from '@/components/ui/Card'
import { smallButton } from '@/components/ui/buttons'
import { setLogo, uploadLogo } from '@/lib/logo'

interface CompanyDetails {
  name: string
  address: string | null
  phone: string | null
  logo_url: string | null
}

/** The business: its logo, name, phone and address. These go on invoices. */
export function BusinessCard() {
  const { profile, reloadProfile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [company, setCompany] = useState<CompanyDetails | null>(null)
  const [failed, setFailed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ text: string; bad?: boolean; undo?: () => void } | null>(null)
  const companyId = profile?.company_id

  useEffect(() => {
    if (companyId) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId])

  async function load() {
    const { data, error } = await supabase.from('companies').select('name, address, phone, logo_url').eq('id', companyId!).single()
    setFailed(!!error)
    if (!error) setCompany(data as CompanyDetails)
  }

  async function pickLogo(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // So picking the same picture again after a problem still counts
    event.target.value = ''
    if (!file || !company) return
    const before = company.logo_url
    setSaving(true)
    setNotice(null)
    const saved = await uploadLogo(supabase, companyId!, file)
    setSaving(false)
    if (typeof saved === 'string') return setNotice({ text: t(saved === 'unreadable' ? 'photo.unreadable' : 'photo.saveError'), bad: true })
    setCompany({ ...company, logo_url: saved.url })
    reloadProfile()
    setNotice({ text: t('business.logoSaved'), undo: () => changeLogo(before, t('unit.undone')) })
  }

  async function changeLogo(url: string | null, text: string, undo?: () => void) {
    setSaving(true)
    const saved = await setLogo(supabase, companyId!, url)
    setSaving(false)
    if (!saved) return setNotice({ text: t('stop.saveError'), bad: true })
    setCompany(now => now && { ...now, logo_url: url })
    reloadProfile()
    setNotice({ text, undo })
  }

  async function save(values: Record<string, string>) {
    const change = { name: values.name, phone: values.phone || null, address: values.address || null }
    const { data, error } = await supabase.from('companies').update(change).eq('id', companyId!).select('id')
    if (error || data.length === 0) return false
    setCompany(now => now && { ...now, ...change })
    setNotice({ text: t('more.saved') })
    await reloadProfile()
    return true
  }

  if (failed && !company) {
    return (
      <Card title={t('business.title')}>
        <p className="mb-3 text-base text-ink">{t('more.loadError')}</p>
        <button onClick={load} className={smallButton}>{t('home.tryAgain')}</button>
      </Card>
    )
  }

  const logo = company?.logo_url ?? null
  return (
    <Card title={t('business.title')} aside={company && <button onClick={() => setEditing(true)} className="shrink-0 py-1 text-base font-semibold text-ink underline underline-offset-4">{t('more.change')}</button>}>
      <div className="flex items-center gap-4">
        <label className={`flex h-24 w-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-card border border-line bg-fill text-muted focus-within:ring-2 focus-within:ring-ink ${saving || !company ? 'pointer-events-none opacity-60' : ''}`}>
          {logo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={logo} alt={t('business.logo')} className="h-full w-full bg-white object-contain p-1.5" />
            : <ImagePlus size={32} aria-hidden />}
          <input type="file" accept="image/*" aria-label={t(logo ? 'business.changeLogo' : 'business.addLogo')} onChange={pickLogo} disabled={saving || !company} className="sr-only" />
        </label>
        <div className="min-w-0">
          <p className="break-words text-lg font-bold leading-snug text-ink">{company?.name}</p>
          {company?.phone && <p className="text-[15px] text-muted">{company.phone}</p>}
          {company?.address && <p className="break-words text-[15px] text-muted">{company.address}</p>}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className={`${smallButton} cursor-pointer focus-within:ring-2 focus-within:ring-ink ${saving || !company ? 'pointer-events-none opacity-60' : ''}`}>
          {t(saving ? 'stop.saving' : logo ? 'business.changeLogo' : 'business.addLogo')}
          <input type="file" accept="image/*" onChange={pickLogo} disabled={saving || !company} className="sr-only" />
        </label>
        {logo && <button onClick={() => changeLogo(null, t('business.logoRemoved'), () => changeLogo(logo, t('unit.undone')))} disabled={saving} className="min-h-11 text-[15px] font-semibold text-ink underline underline-offset-4">{t('business.removeLogo')}</button>}
      </div>
      {notice ? (
        <div role="status" className="mt-3 flex flex-wrap items-center gap-x-4">
          <p className={`text-[15px] font-semibold ${notice.bad ? 'text-alert' : 'text-ink'}`}>{notice.text}</p>
          {notice.undo && <button onClick={notice.undo} disabled={saving} className="min-h-11 text-[15px] font-semibold text-ink underline underline-offset-4">{t('stop.undo')}</button>}
        </div>
      ) : <p className="mt-3 text-[15px] text-muted">{t('business.onInvoices')}</p>}
      {editing && company && (
        <DetailsForm
          title={t('business.title')}
          details={[
            { key: 'name', label: t('business.name'), value: company.name, autoComplete: 'organization', needed: t('business.needName') },
            { key: 'phone', label: t('settings.phone'), value: company.phone ?? '', type: 'tel', autoComplete: 'tel' },
            { key: 'address', label: t('job.address'), value: company.address ?? '', autoComplete: 'street-address' },
          ]}
          onClose={() => setEditing(false)}
          onSave={save}
        />
      )}
    </Card>
  )
}
