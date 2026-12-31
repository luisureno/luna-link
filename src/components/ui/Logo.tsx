import Image from 'next/image'
import { BrandMark } from '@/components/ui/BrandMark'
import { BRAND } from '@/lib/brand'
import blackB from './brand-b.png'

interface LogoProps {
  /** Sets the size, with a text size. */
  className?: string
  /** White letters for black backgrounds. */
  onBlack?: boolean
  /** For the letters after the B, such as hiding them in the closed sidebar. */
  restClassName?: string
}

/**
 * The name as one word, with the B logo as its first letter.
 * The numbers trim the empty space around each picture, so the B is as tall as the letters and sits on the same line.
 */
export function Logo({ className = '', onBlack = false, restClassName = '' }: LogoProps) {
  return (
    <span role="img" aria-label={BRAND.name} className={`inline-flex items-baseline whitespace-nowrap font-black leading-none tracking-[-0.02em] ${onBlack ? 'text-white' : 'text-ink'} ${className}`}>
      {onBlack
        ? <BrandMark className="relative top-[0.125em] -mt-[0.125em] -ml-[0.106em] -mr-[0.06em] h-[0.977em] w-[0.977em] shrink-0" />
        : <Image src={blackB} alt="" priority className="relative top-[0.044em] -mt-[0.044em] -ml-[0.031em] h-[0.813em] w-[0.813em] max-w-none shrink-0" />}
      {/* On top, so the black tile behind the white B cannot cover the edge of the O */}
      <span aria-hidden className={`relative ${restClassName}`}>{BRAND.wordmark.slice(1)}</span>
    </span>
  )
}
