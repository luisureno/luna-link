/** Reporting a problem from a sticker is turned off: people who scan one only see the last service and its photo. */
export function POST() {
  return Response.json({ error: 'off' }, { status: 410 })
}
