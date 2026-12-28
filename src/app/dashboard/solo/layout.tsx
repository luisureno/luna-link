'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { createClient } from '@/lib/supabase/client'
import { Sidebar } from '@/components/dispatcher/Sidebar'
import { TrialBanner } from '@/components/TrialBanner'
import { TrialEndedGate } from '@/components/TrialEndedGate'
import { DemoBanner } from '@/components/DemoBanner'
import { AppLoader } from '@/components/AppLoader'
import { TruckingPageGuard } from '@/components/TruckingPageGuard'
import { LanguageProvider } from '@/context/LanguageContext'

export default function SoloLayout({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useAuth()
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()

  const [guardChecked, setGuardChecked] = useState(false)

  useEffect(() => {
    if (loading) return
    if (!profile) {
      router.replace('/login')
      return
    }
    if (profile.role === 'driver') {
      router.replace('/driver')
      return
    }

    async function verifyAccountType() {
      const { data } = await supabase
        .from('companies')
        .select('account_type')
        .eq('id', profile!.company_id)
        .single()
      if (!data) return
      if (data.account_type !== 'solo') {
        router.replace('/dashboard')
        return
      }
      setGuardChecked(true)
    }
    verifyAccountType()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, profile?.id])

  if (loading || !profile || !guardChecked) {
    return (
      <div className="min-h-screen bg-page">
        <AppLoader />
      </div>
    )
  }

  return (
    <LanguageProvider>
      <div className="flex min-h-screen">
        <Sidebar />
        <main className="flex-1 min-w-0 md:ml-(--sidebar) min-h-screen bg-page pt-[72px] pb-28 md:pt-0 md:pb-6">
          <DemoBanner />
          <TrialBanner billingHref="/dashboard/solo/settings/billing" />
          <div className="w-full p-4 md:p-6 lg:px-10 lg:py-9"><TruckingPageGuard>{children}</TruckingPageGuard></div>
        </main>
        <TrialEndedGate billingHref="/dashboard/solo/settings/billing" />
      </div>
    </LanguageProvider>
  )
}
