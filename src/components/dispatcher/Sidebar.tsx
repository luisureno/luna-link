'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ClipboardList, Ellipsis, House, ReceiptText, Toilet, Users } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { BRAND } from '@/lib/brand'
import { BrandMark } from '@/components/ui/BrandMark'
import { Logo } from '@/components/ui/Logo'

/** Words that only show while the strip is open. It opens over the page. */
const whenOpen = 'whitespace-nowrap opacity-0 transition-opacity group-hover/menu:opacity-100 group-has-focus-visible/menu:opacity-100'

/**
 * The main menu. Phones: a bar at the bottom. Computers: a strip of icons that opens with names while the mouse or keyboard is on it.
 * Tablets cannot hover, so their icons keep a small name underneath.
 */
export function Sidebar() {
  const pathname = usePathname()
  const { profile, accountType } = useAuth()
  const { t } = useLanguage()

  const isSolo = accountType === 'solo'
  const base = isSolo ? '/dashboard/solo' : '/dashboard'
  const homeHref = isSolo ? '/driver' : '/dashboard'
  const moreHref = `${base}/more`

  const navItems = [
    { href: homeHref, label: t('sidebar.today'), icon: House },
    { href: isSolo ? `${base}/jobs` : `${base}/dispatch`, label: t('sidebar.jobs'), icon: ClipboardList },
    { href: `${base}/clients`, label: t('sidebar.customers'), icon: Users },
    { href: `${base}/units`, label: t('sidebar.units'), icon: Toilet },
    { href: `${base}/invoices`, label: t('sidebar.billing'), icon: ReceiptText },
    { href: moreHref, label: t('sidebar.more'), icon: Ellipsis },
  ]

  // Pages without their own menu item (tickets, payroll, settings…) live under More.
  const activeHref =
    pathname === homeHref || (isSolo && pathname.startsWith('/driver'))
      ? homeHref
      : navItems.find(item => item.href !== homeHref && pathname.startsWith(item.href))?.href ?? moreHref

  return (
    <>
      {/* Phones: the logo on top, the menu at the bottom */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-[1500] bg-white h-14 flex items-center px-4 border-b border-line">
        <Link href={homeHref}>
          <Logo className="text-[28px] text-ink" />
        </Link>
      </div>
      <nav className="md:hidden fixed inset-x-0 bottom-0 z-[1500] flex bg-white border-t border-line px-1 pb-[env(safe-area-inset-bottom)]">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = href === activeHref
          return (
            <Link key={href} href={href} aria-current={active ? 'page' : undefined} className="flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold text-ink">
              <span className={`flex h-8 w-12 items-center justify-center rounded-full ${active ? 'bg-ink text-white' : ''}`}><Icon size={24} aria-hidden /></span>
              {label}
            </Link>
          )
        })}
      </nav>

      <aside className="group/menu hidden md:flex w-(--sidebar) hover:w-(--sidebar-open) has-focus-visible:w-(--sidebar-open) hover:shadow-xl has-focus-visible:shadow-xl flex-shrink-0 bg-black text-white overflow-x-hidden overflow-y-auto pl-[calc(0.75rem+env(safe-area-inset-left))] pr-3 pt-7 pb-[max(1.75rem,env(safe-area-inset-bottom))] flex-col h-dvh fixed left-0 top-0 z-[2000] transition-[width] duration-200 motion-reduce:transition-none">
        <div className="pb-6">
          <Link href={homeHref} className="flex items-center gap-3 pointer-coarse:justify-center">
            <BrandMark className="h-12 w-12 shrink-0" />
            <span className={`${whenOpen} pointer-coarse:sr-only`}>
              <Logo className="text-[28px] text-white" />
              <span className="mt-1 block w-32 whitespace-normal text-sm leading-tight text-white/70">{BRAND.fullName}</span>
            </span>
          </Link>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = href === activeHref
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-3.5 px-3 min-h-12 shrink-0 last:mt-auto rounded-control text-base font-semibold transition-colors pointer-coarse:flex-col pointer-coarse:justify-center pointer-coarse:gap-1 pointer-coarse:px-0 pointer-coarse:py-2 ${
                  active ? 'bg-white text-ink' : 'text-white hover:bg-white/15'
                }`}
              >
                <Icon size={24} aria-hidden className="shrink-0" />
                <span className={`${whenOpen} pointer-coarse:text-xs pointer-coarse:opacity-100`}>{label}</span>
              </Link>
            )
          })}
        </nav>

        <p className={`px-2 pt-4 text-sm text-white/70 truncate ${whenOpen}`}>
          {(profile as any)?.companies?.name ?? ''}
        </p>
      </aside>
    </>
  )
}
