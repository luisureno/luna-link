/** Big button styles. One primary (black) button per screen; the rest are outlines. */
const base = 'inline-flex items-center justify-center gap-3 min-h-14 px-7 rounded-[18px] border-2 border-ink text-lg font-bold disabled:opacity-60'

export const primaryButton = `${base} bg-ink text-white`
export const outlineButton = `${base} bg-white text-ink`
export const smallButton = 'inline-flex items-center justify-center min-h-11 px-5 rounded-[14px] border-2 border-ink bg-white text-base font-bold text-ink'
