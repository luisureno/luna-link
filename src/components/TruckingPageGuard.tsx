'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { AppLoader } from '@/components/AppLoader'
import { useAuth } from '@/context/AuthContext'
import { hasTrucking, isTruckingPage } from '@/lib/industry'

/** Sends other companies back to Today if they open an old link to a trucking page. Use it where the profile is already loaded. */
export function TruckingPageGuard({ children }: { children: React.ReactNode }) {
  const { profile, accountType, industry } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const blocked = !hasTrucking(industry) && isTruckingPage(pathname)

  useEffect(() => {
    if (blocked) router.replace(profile?.role === 'driver' || accountType === 'solo' ? '/driver' : '/dashboard')
  }, [blocked, router, profile?.role, accountType])

  return blocked ? <AppLoader /> : <>{children}</>
}
