export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextRequest } from 'next/server'
import { Document, Page, Path, Svg, Text, View, renderToBuffer } from '@react-pdf/renderer'
import { MANAGERS, requireUser, serviceClient } from '@/lib/api-auth'
import { unitQr } from '@/lib/qr'
import { MAX_STICKERS } from '@/lib/stickers'
import { byNumber, type Unit } from '@/lib/units'

type StickerUnit = Pick<Unit, 'id' | 'number'> & { qr_token: string }

/** The database takes this many ids in one question. */
const CHUNK = 100

/** Six on a US Letter page. All in points: 72 to an inch. */
const PER_PAGE = 6
const LAYOUT = { width: 288, height: 240, top: 36, left: 11.25, gap: 13.5, qr: 150, number: 54, company: 13, words: 11 }

const WORDS = ['Scan to see the last service or report a problem', 'Escanee para ver el último servicio o reportar un problema']

/** About how wide a letter is, as a share of the text size. */
const letterWidth = (letter: string) => (/[MW@%]/.test(letter) ? 1 : /[A-Zmw]/.test(letter) ? 0.8 : 0.62)

/** The biggest text that keeps a unit's number on one line. */
const fit = (text: string, width: number, biggest: number) => Math.min(biggest, width / [...text].reduce((sum, letter) => sum + letterWidth(letter), 0))

const wholeWords = (word: string) => [word]

export async function POST(request: NextRequest) {
  const auth = await requireUser(MANAGERS)
  if (auth.response) return auth.response

  const body = await request.json().catch(() => null)
  const ids: string[] = Array.isArray(body?.ids) ? [...new Set<string>(body.ids.filter((id: unknown) => typeof id === 'string'))] : []
  if (ids.length === 0 || ids.length > MAX_STICKERS) return Response.json({ error: 'Pick up to 500 units' }, { status: 400 })

  const admin = serviceClient()
  const chunks = Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) => ids.slice(i * CHUNK, (i + 1) * CHUNK))
  const [company, ...found] = await Promise.all([
    admin.from('companies').select('name, public_scan').eq('id', auth.user.company_id).single(),
    ...chunks.map(chunk => admin.from('units').select('id, number, qr_token').eq('company_id', auth.user.company_id).eq('is_active', true).in('id', chunk)),
  ])
  if (company.error || found.some(f => f.error)) return Response.json({ error: 'Could not load your units' }, { status: 500 })
  const units = (found.flatMap(f => f.data ?? []) as StickerUnit[]).sort((a, b) => byNumber(a as Unit, b as Unit))
  if (units.length === 0) return Response.json({ error: 'No units found' }, { status: 404 })

  const pages = Array.from({ length: Math.ceil(units.length / PER_PAGE) }, (_, i) => units.slice(i * PER_PAGE, (i + 1) * PER_PAGE))
  const name = body.showCompany === false ? null : company.data.name
  const words = company.data.public_scan ? WORDS : []

  const pdf = await renderToBuffer(
    <Document title="QR codes">
      {pages.map(page => (
        <Page key={page[0].id} size="LETTER">
          {page.map((unit, i) => (
            <View key={unit.id} style={{ position: 'absolute', left: LAYOUT.left + (i % 2) * (LAYOUT.width + LAYOUT.gap), top: LAYOUT.top + Math.floor(i / 2) * LAYOUT.height, width: LAYOUT.width, height: LAYOUT.height }}>
              <Sticker unit={unit} company={name} words={words} />
            </View>
          ))}
        </Page>
      ))}
    </Document>,
  )
  return new Response(new Uint8Array(pdf), { headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store' } })
}

interface StickerProps {
  unit: StickerUnit
  company: string | null
  words: string[]
}

function Sticker({ unit, company, words }: StickerProps) {
  const { width, height, qr, number, company: companySize, words: wordsSize } = LAYOUT
  const code = unitQr(unit.qr_token)
  const pad = 12
  const inside = width - pad * 2
  const beside = inside - qr - 8

  return (
    <View style={{ width, height, padding: pad, justifyContent: 'center' }}>
      <Text hyphenationCallback={wholeWords} style={{ fontFamily: 'Helvetica-Bold', fontSize: fit(unit.number, inside, number), lineHeight: 1.1 }}>{unit.number}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Svg width={qr} height={qr} viewBox={`0 0 ${code.size} ${code.size}`}><Path d={code.path} fill="#000000" /></Svg>
        <View style={{ width: beside, marginLeft: 8 }}>
          {company && <Text hyphenationCallback={wholeWords} style={{ fontFamily: 'Helvetica-Bold', fontSize: companySize, marginBottom: 4, maxLines: 3, textOverflow: 'ellipsis' }}>{company}</Text>}
          {words.map(line => <Text key={line} hyphenationCallback={wholeWords} style={{ fontFamily: 'Helvetica', fontSize: wordsSize, lineHeight: 1.25, marginTop: 3 }}>{line}</Text>)}
        </View>
      </View>
    </View>
  )
}
