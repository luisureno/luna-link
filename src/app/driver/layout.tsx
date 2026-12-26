'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { BottomNav, useHasBottomNav } from '@/components/driver/BottomNav'
import { useAuth } from '@/context/AuthContext'
import { createClient } from '@/lib/supabase/client'
import { Sidebar } from '@/components/dispatcher/Sidebar'
import { DemoBanner } from '@/components/DemoBanner'
import { AppLoader } from '@/components/AppLoader'
import { TruckingPageGuard } from '@/components/TruckingPageGuard'
import { hasTrucking } from '@/lib/industry'
import { LanguageProvider, useLanguage } from '@/context/LanguageContext'
import { formatDate } from '@/lib/format'
import { Logo } from '@/components/ui/Logo'

function DriverLayoutInner({ children }: { children: React.ReactNode }) {
  const { profile, signOut, accountType, industry, loading } = useAuth()
  const { t } = useLanguage()
  const bottomNav = useHasBottomNav()
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  if (loading || !profile) {
    return (
      <div className="min-h-screen bg-page">
        <AppLoader />
      </div>
    )
  }

  const initials = profile?.full_name?.charAt(0).toUpperCase() ?? '?'
  const avatarUrl = (profile as any)?.avatar_url ?? null

  async function handleSignOut() {
    await signOut()
    router.push('/login')
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !profile) return
    setUploading(true)
    setMenuOpen(false)

    const path = `avatars/${profile.id}`
    const { data } = await supabase.storage.from('fuel-receipts').upload(path, file, { upsert: true, contentType: file.type })
    if (data) {
      const { data: { publicUrl } } = supabase.storage.from('fuel-receipts').getPublicUrl(data.path)
      await supabase.from('users').update({ avatar_url: publicUrl } as any).eq('id', profile.id)
    }
    setUploading(false)
  }

  // One stop fills the whole screen: nothing to tap except what the stop needs
  if (pathname.startsWith('/driver/stop/')) {
    return <div className="min-h-dvh bg-page">{children}</div>
  }

  if (accountType === 'solo') {
    return (
      <div className="flex h-full min-h-screen">
        <Sidebar />
        <main className={`flex-1 min-w-0 md:ml-(--sidebar) min-h-screen bg-page pt-[72px] md:pt-0 ${bottomNav ? 'pb-28 md:pb-6' : 'pb-6'}`}>
          <DemoBanner />
          <div className="mx-auto w-full max-w-2xl"><TruckingPageGuard>{children}</TruckingPageGuard></div>
        </main>
        <BottomNav />
      </div>
    )
  }

  return (
    <div className="flex flex-col min-h-screen bg-page">
      <DemoBanner />
      <header className="bg-white border-b border-line text-ink px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/driver" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
              <Logo className="text-[28px] text-ink" />
            </Link>
          {profile?.role !== 'driver' && (
            <Link href="/dashboard" className="text-xs text-muted border border-line rounded-control px-2 py-1">
              {t('layout.dashboard')}
            </Link>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right max-w-[140px] min-w-0">
            <p className="text-sm font-medium truncate">{profile?.full_name}</p>
            <p className="text-sm text-muted truncate">
              {hasTrucking(industry) && `${profile?.truck_number ?? ''} · `}{formatDate(new Date())}
            </p>
          </div>

          <div className="relative">
            <button
              onClick={() => setMenuOpen(o => !o)}
              className="w-11 h-11 rounded-full bg-ink text-white flex items-center justify-center text-sm font-semibold overflow-hidden"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="avatar" className="w-full h-full object-cover" />
              ) : uploading ? (
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                initials
              )}
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 top-11 z-20 bg-white rounded-control shadow-lg border border-gray-200 w-44 overflow-hidden">
                  <button
                    onClick={() => { setMenuOpen(false); fileRef.current?.click() }}
                    className="w-full text-left px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                  >
                    {t('layout.uploadPhoto')}
                  </button>
                  <div className="border-t border-gray-100" />
                  <button
                    onClick={handleSignOut}
                    className="w-full text-left px-4 py-3 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                  >
                    {t('layout.signOut')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />

      <main className="mx-auto w-full max-w-2xl flex-1 pb-28">
        <TruckingPageGuard>{children}</TruckingPageGuard>
      </main>

      <BottomNav />
    </div>
  )
}

export default function DriverLayout({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
      <DriverLayoutInner>{children}</DriverLayoutInner>
    </LanguageProvider>
  )
}
