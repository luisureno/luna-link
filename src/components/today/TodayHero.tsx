'use client'

import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { formatDate } from '@/lib/format'

/** The one big button on the black card. */
export const heroButton = 'inline-flex min-h-12 items-center justify-center rounded-control bg-white px-4 text-center leading-tight sm:px-6 text-base font-bold text-ink hover:bg-fill'
export const heroSecond = 'inline-flex min-h-12 items-center justify-center rounded-control border border-white/40 px-4 text-center leading-tight sm:px-5 text-base font-semibold text-white hover:bg-white/10'

const big = 'text-[32px] font-bold leading-[1.1] tracking-[-0.8px] md:text-[38px] xl:text-[46px]'

interface TodayHeroProps {
  /** "3 stops today". Null when there is nothing to say: then the greeting is the big line. */
  headline: string | null
  /** Where to go first, or anything else worth one line. */
  detail?: React.ReactNode
  /** The buttons. */
  children?: React.ReactNode
}

/** The top of Today: whose business it is, how the day looks, and what to do first. */
export function TodayHero({ headline, detail, children }: TodayHeroProps) {
  const { profile } = useAuth()
  const { t, lang } = useLanguage()

  if (!profile) return null
  const company = (profile as { companies?: { name?: string } }).companies
  const hour = new Date().getHours()
  const greeting = t(hour < 12 ? 'greeting.morning' : hour < 17 ? 'greeting.afternoon' : 'greeting.evening')

  return (
    <section className="rounded-sheet bg-ink p-5 text-white md:p-7">
      <div className="lg:flex lg:items-end lg:justify-between lg:gap-10">
        <div className="min-w-0">
          <p className="break-words text-[15px] text-white/75">{[company?.name, `${new Date().toLocaleDateString(lang === 'es' ? 'es-US' : 'en-US', { weekday: 'long' })}, ${formatDate(new Date())}`].filter(Boolean).join(' · ')}</p>
          <h1 className={headline ? 'mt-1 text-[22px] font-semibold leading-tight tracking-[-0.3px]' : `mt-1.5 break-words ${big}`}>{greeting}, {profile.full_name.split(' ')[0]}</h1>
          {headline && <p className={`mt-2 ${big}`}>{headline}</p>}
          {detail && <div className="mt-2 text-base text-white/85">{detail}</div>}
        </div>
        {children && <div className="mt-5 flex shrink-0 flex-wrap gap-3 max-sm:[&>*]:flex-1 lg:mt-0">{children}</div>}
      </div>
    </section>
  )
}
