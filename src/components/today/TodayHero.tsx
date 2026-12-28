'use client'

import { useMemo, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { formatDate } from '@/lib/format'
import { setLogo, uploadLogo } from '@/lib/logo'
import { createClient } from '@/lib/supabase/client'

/** The one big button on the black card. */
export const heroButton = 'inline-flex min-h-12 items-center justify-center rounded-control bg-white px-6 text-base font-bold text-ink hover:bg-fill'
export const heroSecond = 'inline-flex min-h-12 items-center justify-center rounded-control border border-white/40 px-5 text-base font-semibold text-white hover:bg-white/10'

interface TodayHeroProps {
  /** "3 stops today" */
  headline: string
  /** Where to go first, or anything else worth one line. */
  detail?: React.ReactNode
  /** The buttons. */
  children?: React.ReactNode
}

/** The top of Today: whose business it is, how the day looks, and what to do first. */
export function TodayHero({ headline, detail, children }: TodayHeroProps) {
  const { profile, reloadProfile } = useAuth()
  const { t, lang } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null)

  if (!profile) return null
  const company = (profile as { companies?: { name?: string; logo_url?: string | null } }).companies
  const logo = company?.logo_url ?? null
  const canChange = profile.role !== 'driver'
  const hour = new Date().getHours()
  const greeting = t(hour < 12 ? 'greeting.morning' : hour < 17 ? 'greeting.afternoon' : 'greeting.evening')

  async function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // So picking the same picture again after a problem still counts
    event.target.value = ''
    if (!file) return
    setSaving(true)
    setNotice(null)
    const saved = await uploadLogo(supabase, profile!.company_id, file)
    if (typeof saved === 'string') setNotice({ text: t(saved === 'unreadable' ? 'photo.unreadable' : 'photo.saveError') })
    else {
      await reloadProfile()
      setNotice({ text: t('business.logoSaved'), undo: () => putBack(logo) })
    }
    setSaving(false)
  }

  async function putBack(url: string | null) {
    setSaving(true)
    const saved = await setLogo(supabase, profile!.company_id, url)
    if (saved) await reloadProfile()
    setNotice({ text: t(saved ? 'unit.undone' : 'stop.saveError') })
    setSaving(false)
  }

  return (
    <section className="rounded-sheet bg-ink p-5 text-white md:p-7">
      {logo ? (
        <div className="mb-5 flex min-h-12 items-center justify-between gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} alt={company?.name ?? ''} className="h-14 max-w-[60%] rounded-control bg-white object-contain p-2 md:h-16" />
          {canChange && (
            <label className={`shrink-0 cursor-pointer rounded-control py-2 text-[15px] font-semibold text-white underline underline-offset-4 focus-within:ring-2 focus-within:ring-white ${saving ? 'pointer-events-none opacity-60' : ''}`}>
              {t(saving ? 'stop.saving' : 'business.changeLogo')}
              <input type="file" accept="image/*" onChange={pick} disabled={saving} className="sr-only" />
            </label>
          )}
        </div>
      ) : canChange && (
        <label title={t('business.addLogo')} className={`mb-5 flex h-20 w-20 cursor-pointer items-center justify-center rounded-control border-2 border-dashed border-white/50 text-white/80 hover:border-white hover:text-white focus-within:ring-2 focus-within:ring-white ${saving ? 'pointer-events-none animate-pulse' : ''}`}>
          <ImagePlus size={30} aria-hidden />
          <input type="file" accept="image/*" aria-label={t('business.addLogo')} onChange={pick} disabled={saving} className="sr-only" />
        </label>
      )}
      {notice && (
        <p role="status" className="mb-4 text-[15px] font-semibold">
          {notice.text}{notice.undo && <button onClick={notice.undo} disabled={saving} className="ml-3 min-h-9 underline underline-offset-4">{t('stop.undo')}</button>}
        </p>
      )}

      <div className="lg:flex lg:items-end lg:justify-between lg:gap-10">
        <div className="min-w-0">
          <p className="break-words text-[15px] text-white/75">{[company?.name, `${new Date().toLocaleDateString(lang === 'es' ? 'es-US' : 'en-US', { weekday: 'long' })}, ${formatDate(new Date())}`].filter(Boolean).join(' · ')}</p>
          <h1 className="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.3px]">{greeting}, {profile.full_name.split(' ')[0]}</h1>
          <p className="mt-2 text-[32px] font-bold leading-[1.1] tracking-[-0.8px] md:text-[38px] xl:text-[46px]">{headline}</p>
          {detail && <div className="mt-2 text-base text-white/85">{detail}</div>}
        </div>
        {children && <div className="mt-5 flex shrink-0 flex-wrap gap-3 max-sm:[&>*]:flex-1 lg:mt-0">{children}</div>}
      </div>
    </section>
  )
}
