import { BRAND } from '@/lib/brand'

/** Text logo: just the wordmark. Size and color come from className. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <span role="img" aria-label={BRAND.name} className={`inline-flex items-baseline font-extrabold tracking-tight leading-none ${className}`}>
      {BRAND.wordmark}
    </span>
  )
}
