/** The product name people see. Change it here (and in public/manifest.json) to rename the app. */
export const BRAND = {
  name: 'Boring Software',
  /** The word in the logo, drawn before the orange dot. */
  wordmark: 'Boring',
  tagline: 'for boring businesses',
  supportEmail: 'luisangelmureno@gmail.com',
} as const

/**
 * Is the app offered to other companies? When false, the signup pages go to
 * login, and new companies cannot be created from the web.
 * The home page, driver invite links (/join) and the admin page keep working.
 */
export const OPEN_TO_PUBLIC: boolean = false
