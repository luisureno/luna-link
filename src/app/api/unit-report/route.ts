export const dynamic = 'force-dynamic'

import { NextRequest } from 'next/server'
import { serviceClient } from '@/lib/api-auth'
import { isUnitToken } from '@/lib/qr'
import { REPORT_KINDS } from '@/lib/unit-reports'

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/** A problem reported from a unit's sticker. Anyone can call this, so every value is checked; the database limits how many. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const token = text(body?.token, 40)
  if (!isUnitToken(token)) return Response.json({ error: 'not_found' }, { status: 404 })
  if (!REPORT_KINDS.includes(body.kind)) return Response.json({ error: 'kind' }, { status: 400 })
  // People never see this box; only bots fill it in
  if (body.website) return Response.json({ ok: true })

  const { data, error } = await serviceClient().rpc('report_unit', {
    p_token: token, p_kind: body.kind, p_note: text(body.note, 500), p_contact: text(body.contact, 120),
  })
  if (error) return Response.json({ error: 'failed' }, { status: 500 })
  if (data === 'not_found') return Response.json({ error: data }, { status: 404 })
  if (data === 'too_many') return Response.json({ error: data }, { status: 429 })
  return Response.json({ ok: true })
}
