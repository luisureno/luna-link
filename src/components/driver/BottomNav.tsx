'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Calendar, Settings, Send } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'

export function BottomNav() {
  const pathname = usePathname()
  const { accountType } = useAuth()
  const { t } = useLanguage()
  const isSolo = accountType === 'solo'

  const tabs = [
    { href: '/driver', label: t('nav.today'), icon: Home },
    ...(isSolo ? [] : [{ href: '/driver/dispatches', label: t('nav.dispatch'), icon: Send }]),
    { href: '/driver/history', label: t('nav.history'), icon: Calendar },
    { href: '/driver/settings', label: t('nav.settings'), icon: Settings },
  ]

  return (
    <nav className={`fixed bottom-0 right-0 bg-white border-t border-line pb-[env(safe-area-inset-bottom)] z-[1500] ${isSolo ? 'left-0 md:left-(--sidebar)' : 'left-0'}`}>
      <div className="flex">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = href === '/driver' ? pathname === href : pathname.startsWith(href)
          return (
            <Link
              key={href}
              href={href}
              className={`flex-1 flex flex-col items-center py-2 min-h-16 justify-center text-sm font-semibold ${
                active ? 'text-ink' : 'text-muted'
              }`}
            >
              <Icon size={24} strokeWidth={active ? 2.5 : 1.75} />
              <span className="mt-0.5 flex items-center gap-1.5">
                {active && <span aria-hidden className="w-1.5 h-1.5 rounded-full bg-accent" />}
                {label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
