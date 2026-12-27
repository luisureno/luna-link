/** Sticker sizes. The label sheets are US Letter, laid out like the Avery sheets named here. */
export const STICKER_SIZES = ['large', 'medium', 'page'] as const
export type StickerSize = (typeof STICKER_SIZES)[number]

export const STICKERS_PER_PAGE: Record<StickerSize, number> = { large: 6, medium: 10, page: 1 }

export const MAX_STICKERS = 500
