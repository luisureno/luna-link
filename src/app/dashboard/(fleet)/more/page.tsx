'use client'

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { BusinessCard } from '@/components/settings/BusinessCard'
import { ChangePassword } from '@/components/settings/ChangePassword'
import { ProfileCard } from '@/components/settings/ProfileCard'
import { YardCard } from '@/components/settings/YardCard'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { hasTrucking } from '@/lib/industry'
import { BRAND } from '@/lib/brand'

const row = 'flex w-full items-center justify-between gap-3 min-h-14 px-4 bg-white border border-line rounded-control text-base font-semibold text-ink text-left'

export default function MorePage() {
  const { accountType, industry, signOut } = useAuth()
  const { t, lang, setLang } = useLanguage()

  const trucking = hasTrucking(industry)
  const links = accountType === 'solo'
    ? [
        { href: '/dashboard/solo/how', label: t('how.title') },
        { href: '/dashboard/solo/trucks', label: t('truck.title') },
        ...(trucking ? [{ href: '/dashboard/solo/loads', label: t('job.loadHistory') }, { href: '/driver/history', label: t('nav.history') }, { href: '/dashboard/solo/settings', label: t('nav.settings') }] : []),
        { href: '/dashboard/solo/settings/billing', label: t('more.plan') },
      ]
    : [
        { href: '/dashboard/how', label: t('how.title') },
        ...(trucking ? [{ href: '/dashboard/tickets', label: t('sidebar.tickets') }] : []),
        { href: '/dashboard/drivers', label: t('sidebar.drivers') },
        { href: '/dashboard/trucks', label: t('truck.title') },
        ...(trucking ? [
          { href: '/dashboard/activity', label: t('sidebar.activity') },
          { href: '/dashboard/timesheets', label: t('sidebar.timesheets') },
          { href: '/dashboard/payroll', label: t('sidebar.payroll') },
          { href: '/dashboard/fuel', label: t('sidebar.fuel') },
        ] : []),
        trucking ? { href: '/dashboard/settings', label: t('nav.settings') } : { href: '/dashboard/settings?tab=Users', label: t('more.team') },
        { href: '/dashboard/settings/billing', label: t('more.plan') },
      ]

  return (
    <div>
      <PageHeader title={t('sidebar.more')} subtitle={t('more.subtitle')} />
      <div className="space-y-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0">
        <div className="min-w-0 space-y-3">
        <BusinessCard />
        {!trucking && <YardCard />}
        <ProfileCard />
        </div>
        <div className="min-w-0 space-y-3">
        {links.map(({ href, label }) => (
          <Link key={href} href={href} className={row}>
            {label}
            <ChevronRight size={22} aria-hidden className="text-muted" />
          </Link>
        ))}
        <Card title={t('settings.language')}>
          <div className="grid grid-cols-2 gap-2.5">
            {([['en', 'English'], ['es', 'Español']] as const).map(([value, name]) => (
              <button key={value} aria-pressed={lang === value} onClick={() => setLang(value)} className={`min-h-12 rounded-control border text-base font-semibold ${lang === value ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:bg-fill'}`}>{name}</button>
            ))}
          </div>
        </Card>
        <ChangePassword />
        <a href={`mailto:${BRAND.supportEmail}?subject=${encodeURIComponent(`${BRAND.name} support`)}`} className={row}>
          {t('sidebar.contactSupport')}
        </a>
        <button onClick={signOut} className={row}>
          {t('sidebar.signOut')}
        </button>
        </div>
      </div>
    </div>
  )
}
