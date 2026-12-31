import { Logo } from '@/components/ui/Logo'
import { BRAND } from '@/lib/brand'

/** The logo for pages outside the app, with what the letters stand for underneath if asked. */
export function BrandLogo({ fullName = false }: { fullName?: boolean }) {
  return (
    <span className="inline-block text-center">
      <Logo className="text-[44px]" />
      {fullName && <span className="mt-2 block text-sm leading-tight text-balance text-muted">{BRAND.fullName}</span>}
    </span>
  )
}
