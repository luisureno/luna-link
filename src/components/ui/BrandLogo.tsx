import Image from 'next/image'
import { Logo } from '@/components/ui/Logo'
import { BRAND } from '@/lib/brand'
import blackB from './brand-b.png'

/** The black B and the name together, for pages outside the app. */
export function BrandLogo({ fullName = false }: { fullName?: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2.5 text-left text-ink">
      <Image src={blackB} alt="" width={52} height={52} priority className="h-[52px] w-[52px] shrink-0" />
      <span className="min-w-0">
        <Logo className="text-[26px] sm:text-[28px]" />
        {fullName && <span className="mt-0.5 block text-[13px] leading-tight text-balance text-muted sm:text-sm">{BRAND.fullName}</span>}
      </span>
    </span>
  )
}
