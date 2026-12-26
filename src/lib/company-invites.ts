import { createHash, randomBytes } from 'node:crypto'

export const INVITE_DAYS = 7

export const newInviteToken = () => randomBytes(32).toString('base64url')

/** What is saved instead of the link. */
export const hashInviteToken = (token: string) => createHash('sha256').update(token).digest('hex')
