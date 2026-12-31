const LETTER = 'M275 278H775A187 187 0 0 1 893 607A184 184 0 0 1 795 946H690L537 785H740A50 50 0 0 0 740 685H442L297 533H735A48.5 48.5 0 0 0 735 436H275Z'
const EDGE = 'M275 278H775A187 187 0 0 1 893 607A184 184 0 0 1 795 946H690'

/** The white B on its black tile, for black backgrounds. On light pages use BrandLogo. Size comes from className. Just a picture: put the name next to it for screen readers. */
export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="175 163 900 900" aria-hidden className={className}>
      <rect x="175" y="163" width="900" height="900" rx="225" fill="#000" />
      <path d={EDGE} fill="none" stroke="#FF6600" strokeWidth="30" />
      <path d={LETTER} fill="#fff" />
      <path d="M273 560L632 948H273Z" fill="#FF6600" />
    </svg>
  )
}
