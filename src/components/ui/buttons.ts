/** Button styles. One primary (black) button per screen; the rest are outlines. 44px tall, so they stay easy to tap. */
const base = 'inline-flex items-center justify-center gap-2 rounded-control border font-semibold transition-colors disabled:opacity-60'
const outline = 'border-[#D0D0CB] bg-white text-ink hover:bg-fill'

export const primaryButton = `${base} min-h-11 px-5 text-base border-ink bg-ink text-white hover:bg-[#333333]`
export const outlineButton = `${base} min-h-11 px-5 text-base ${outline}`
/** For lists. Slimmer with a mouse, full height on touch screens. */
export const smallButton = `${base} min-h-9 pointer-coarse:min-h-11 px-4 text-[15px] ${outline}`
