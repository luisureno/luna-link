import { BRAND } from '@/lib/brand'

/** Text logo: the wordmark and a small orange dot. Size and color come from className. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <span role="img" aria-label={BRAND.name} className={`inline-flex items-baseline font-extrabold tracking-tight leading-none ${className}`}>
      {BRAND.wordmark}
      <span className="ml-[0.08em] h-[0.24em] w-[0.24em] rounded-full bg-[#DB6230]" />
    </span>
  )
}
