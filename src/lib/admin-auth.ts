import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { NextRequest } from 'next/server'

export const ADMIN_COOKIE = 'hp_admin'

/** Cookie value derived from the admin password, so the password itself is never stored in the browser. */
export function adminToken(password: string): string {
  return createHmac('sha256', password).update('admin-session-v1').digest('hex')
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

export function isAdminPassword(password: unknown): boolean {
  const expected = process.env.ADMIN_PASSWORD
  if (!expected || typeof password !== 'string') return false
  return safeEqual(adminToken(password), adminToken(expected))
}

export async function isAdmin(request?: NextRequest): Promise<boolean> {
  const expected = process.env.ADMIN_PASSWORD
  if (!expected) return false

  const value = request
    ? request.cookies.get(ADMIN_COOKIE)?.value
    : (await cookies()).get(ADMIN_COOKIE)?.value

  return value != null && safeEqual(value, adminToken(expected))
}
