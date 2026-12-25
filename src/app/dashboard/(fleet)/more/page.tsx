'use client'

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { PageHeader } from '@/components/ui/PageHeader'
import { BRAND } from '@/lib/brand'

const row = 'flex w-full items-center justify-between gap-3 min-h-16 px-5 bg-white border border-line rounded-[18px] text-lg font-bold text-ink text-left'

export default function MorePage() {
  const { accountType, signOut } = useAuth()
  const { t } = useLanguage()

  const links = accountType === 'solo'
    ? [{ href: '/dashboard/solo/settings', label: t('nav.settings') }]
    : [
        { href: '/dashboard/tickets', label: t('sidebar.tickets') },
        { href: '/dashboard/drivers', label: t('sidebar.drivers') },
        { href: '/dashboard/activity', label: t('sidebar.activity') },
        { href: '/dashboard/timesheets', label: t('sidebar.timesheets') },
        { href: '/dashboard/payroll', label: t('sidebar.payroll') },
        { href: '/dashboard/fuel', label: t('sidebar.fuel') },
        { href: '/dashboard/settings', label: t('nav.settings') },
      ]

  return (
    <div>
      <PageHeader title={t('sidebar.more')} subtitle={t('more.subtitle')} />
      <div className="max-w-2xl space-y-3">
        {links.map(({ href, label }) => (
          <Link key={href} href={href} className={row}>
            {label}
            <ChevronRight size={22} aria-hidden className="text-muted" />
          </Link>
        ))}
        <a href={`mailto:${BRAND.supportEmail}?subject=${encodeURIComponent(`${BRAND.name} support`)}`} className={row}>
          {t('sidebar.contactSupport')}
        </a>
        <button onClick={signOut} className={row}>
          {t('sidebar.signOut')}
        </button>
      </div>
    </div>
  )
}
