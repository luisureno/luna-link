import qrcode from 'qrcode-generator'
import { SITE_URL } from '@/lib/brand'

const TOKEN = /^[0-9a-f]{20}$/
export const isUnitToken = (value: string) => TOKEN.test(value)

/** White space around a code. Phones need it to find the code. */
const QUIET = 4

export interface QrShape {
  /** Width and height, in the same units as the path. */
  size: number
  /** The black squares, as an SVG path. */
  path: string
}

/** The code on a unit's sticker. Still scans with about a quarter of it dirty or scratched. */
export function unitQr(token: string): QrShape {
  const code = qrcode(0, 'Q')
  code.addData(`${SITE_URL}/u/${token}`)
  code.make()
  const count = code.getModuleCount()
  let path = ''
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!code.isDark(row, col)) continue
      const start = col
      while (col + 1 < count && code.isDark(row, col + 1)) col++
      path += `M${start + QUIET} ${row + QUIET}h${col - start + 1}v1h-${col - start + 1}z`
    }
  }
  return { size: count + QUIET * 2, path }
}
