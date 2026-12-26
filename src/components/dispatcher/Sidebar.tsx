'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, X } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { BRAND } from '@/lib/brand'
import { Logo } from '@/components/ui/Logo'

export function Sidebar() {
  const pathname = usePathname()
  const { profile, accountType } = useAuth()
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)

  const isSolo = accountType === 'solo'
  const base = isSolo ? '/dashboard/solo' : '/dashboard'
  const homeHref = isSolo ? '/driver' : '/dashboard'
  const moreHref = `${base}/more`

  const navItems = [
    { href: homeHref, label: t('sidebar.today') },
    { href: isSolo ? `${base}/jobs` : `${base}/dispatch`, label: t('sidebar.jobs') },
    { href: `${base}/clients`, label: t('sidebar.customers') },
    { href: `${base}/units`, label: t('sidebar.units') },
    { href: `${base}/invoices`, label: t('sidebar.billing') },
    { href: moreHref, label: t('sidebar.more') },
  ]

  // Pages without their own menu item (tickets, payroll, settings…) live under More.
  const activeHref =
    pathname === homeHref || (isSolo && pathname.startsWith('/driver'))
      ? homeHref
      : navItems.find(item => item.href !== homeHref && pathname.startsWith(item.href))?.href ?? moreHref

  return (
    <>
      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-[1500] bg-white h-14 flex items-center justify-between px-4 border-b border-line">
        <Link href={homeHref}>
          <Logo className="text-[28px] text-ink" />
        </Link>
        <button onClick={() => setOpen(true)} className="w-14 h-14 -mr-4 flex items-center justify-center text-ink" aria-label="Open menu">
          <Menu size={26} />
        </button>
      </div>

      {/* Backdrop */}
      {open && (
        <div
          className="md:hidden fixed inset-0 bg-black/50 z-[1900]"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={`w-[280px] md:w-(--sidebar) flex-shrink-0 bg-white border-r border-line overflow-y-auto pl-[calc(1rem+env(safe-area-inset-left))] pr-4 lg:pl-[calc(1.25rem+env(safe-area-inset-left))] lg:pr-5 pt-7 pb-[max(1.75rem,env(safe-area-inset-bottom))] flex flex-col h-dvh fixed left-0 top-0 z-[2000] transition-transform md:visible md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full invisible'
        }`}
      >
        <div className="px-2 pb-6 flex items-start justify-between">
          <Link href={homeHref} onClick={() => setOpen(false)}>
            <Logo className="text-[32px] text-ink" />
            <p className="mt-1.5 text-sm text-muted">{BRAND.tagline}</p>
          </Link>
          <button
            onClick={() => setOpen(false)}
            className="md:hidden w-11 h-11 -mr-3 flex items-center justify-center text-ink"
            aria-label="Close menu"
          >
            <X size={24} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto">
          {navItems.map(({ href, label }) => {
            const active = href === activeHref
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-3 px-3.5 min-h-12 md:min-h-11 rounded-control text-base font-semibold transition-colors ${
                  active ? 'bg-ink text-white' : 'text-ink hover:bg-fill'
                }`}
              >
                <span aria-hidden className={`w-2 h-2 rounded-full ${active ? 'bg-accent' : 'bg-[#BDBDB8]'}`} />
                {label}
              </Link>
            )
          })}
        </nav>

        <p className="px-2 pt-4 text-sm text-muted truncate">
          {(profile as any)?.companies?.name ?? ''}
        </p>
      </aside>
    </>
  )
}
