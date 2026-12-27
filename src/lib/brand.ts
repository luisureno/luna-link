/** The product name people see. Change it here (and in public/manifest.json) to rename the app. */
export const BRAND = {
  name: 'Boring Software',
  /** The word in the logo, drawn before the orange dot. */
  wordmark: 'Boring',
  tagline: 'for boring businesses',
  supportEmail: 'luisangelmureno@gmail.com',
} as const

/** The address printed inside QR stickers. Stickers already on units stop working if this address goes away, so keep it alive after moving. */
export const SITE_URL = 'https://boring4bb.vercel.app'

/**
 * Is the app offered to other companies? When false, the signup pages go to
 * login, and new companies cannot be created from the web.
 * The home page, driver invite links (/join) and the admin page keep working.
 */
export const OPEN_TO_PUBLIC: boolean = false

/** Show "Ask for access" on the home page? Requests land on /admin; no account is made until you create it there. */
export const ACCEPTS_REQUESTS: boolean = true

/** Is every plan free? When true, no price, card or cancel section shows, and free trials never run out. */
export const FREE_FOR_NOW: boolean = true
export const FREE_LABEL = 'Free for now'
