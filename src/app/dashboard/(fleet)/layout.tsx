import { Sidebar } from '@/components/dispatcher/Sidebar'
import { TrialBanner } from '@/components/TrialBanner'
import { TrialEndedGate } from '@/components/TrialEndedGate'
import { DemoBanner } from '@/components/DemoBanner'
import { FleetAuthGuard } from '@/components/FleetAuthGuard'
import { LanguageProvider } from '@/context/LanguageContext'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
      <div className="flex h-full min-h-screen">
        <Sidebar />
        <main className="flex-1 min-w-0 md:ml-[248px] min-h-screen bg-page pt-[72px] md:pt-0">
          <DemoBanner />
          <TrialBanner billingHref="/dashboard/settings/billing" />
          <div className="p-4 md:px-10 md:py-9">
            <FleetAuthGuard>{children}</FleetAuthGuard>
          </div>
        </main>
        <TrialEndedGate billingHref="/dashboard/settings/billing" />
      </div>
    </LanguageProvider>
  )
}
