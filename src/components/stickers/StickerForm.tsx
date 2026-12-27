'use client'

import { memo, useEffect, useMemo, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { primaryButton, smallButton } from '@/components/ui/buttons'
import { choiceOff, choiceOn, field } from '@/components/trucks/styles'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { createClient } from '@/lib/supabase/client'
import { unitQr } from '@/lib/qr'
import { MAX_STICKERS } from '@/lib/stickers'
import type { Unit } from '@/lib/units'

/** How many codes show at first, and how many more each time. */
const FIRST = 12
const MORE = 48

interface StickerFormProps {
  /** The units to choose from. All of them start out picked. */
  units: Unit[]
  onClose: () => void
}

function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // Phones can still be reading the file for a moment
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** One unit's code with its number under it, big enough for a sticker shop. */
function qrPicture(unit: Unit, company: string | null): HTMLCanvasElement {
  const { size, path } = unitQr(unit.qr_token!)
  const side = 1200
  const top = company ? 130 : 0
  const canvas = document.createElement('canvas')
  canvas.width = side
  canvas.height = top + side + 200
  const draw = canvas.getContext('2d')!
  draw.fillStyle = '#ffffff'
  draw.fillRect(0, 0, canvas.width, canvas.height)
  draw.fillStyle = '#000000'
  draw.textAlign = 'center'

  function write(text: string, y: number, biggest: number) {
    const room = side - 120
    const font = (px: number) => `bold ${px}px Helvetica, Arial, sans-serif`
    draw.font = font(biggest)
    draw.font = font(Math.min(biggest, Math.floor(biggest * room / draw.measureText(text).width)))
    draw.fillText(text, side / 2, y)
  }
  if (company) write(company, 125, 80)
  write(unit.number, top + side + 110, 150)

  draw.translate(0, top)
  draw.scale(side / size, side / size)
  draw.fill(new Path2D(path))
  return canvas
}

/** Shows the QR codes right away. One downloads as a picture, more as pages to print. */
export function StickerForm({ units, onClose }: StickerFormProps) {
  const { profile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [picked, setPicked] = useState(() => new Set(units.map(u => u.id)))
  const [search, setSearch] = useState('')
  const [shown, setShown] = useState(FIRST)
  const [showCompany, setShowCompany] = useState(true)
  const [companyName, setCompanyName] = useState<string | null>(null)
  /** Null until it is known. */
  const [open, setOpen] = useState<boolean | null>(null)
  const [making, setMaking] = useState(false)
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null)
  const companyId = profile?.company_id

  useEffect(() => {
    if (!companyId) return
    supabase.from('companies').select('name, public_scan').eq('id', companyId).single().then(({ data }) => {
      setCompanyName(data?.name ?? null)
      setOpen(data?.public_scan ?? null)
    })
  }, [supabase, companyId])

  const chosen = units.filter(u => picked.has(u.id))
  const only = units.length === 1 ? units[0] : null
  const company = showCompany ? companyName : null
  const preview = useMemo(() => only && qrPicture(only, company).toDataURL(), [only, company])
  const wanted = search.trim().toLowerCase()
  const found = units.filter(u => u.number.toLowerCase().includes(wanted))
  const summary = chosen.length === 0 ? t('sticker.none')
    : chosen.length === 1 ? chosen[0].number
    : t('sticker.range').replace('{count}', String(chosen.length)).replace('{first}', chosen[0].number).replace('{last}', chosen[chosen.length - 1].number)

  function toggle(id: string) {
    const next = new Set(picked)
    if (!next.delete(id)) next.add(id)
    setPicked(next)
  }

  async function changeOpen(value: boolean) {
    setOpen(value)
    const { data, error } = await supabase.from('companies').update({ public_scan: value }).eq('id', companyId!).select('id')
    if (!error && data.length > 0) return setMessage(null)
    setOpen(!value)
    setMessage({ text: t('stop.saveError'), bad: true })
  }

  async function save() {
    if (chosen.length === 0) return setMessage({ text: t('sticker.needUnits'), bad: true })
    if (chosen.length > MAX_STICKERS) return setMessage({ text: t('sticker.tooMany'), bad: true })
    setMessage(null)
    setMaking(true)
    if (chosen.length === 1) await savePicture(chosen[0])
    else await saveSheet()
    setMaking(false)
  }

  async function saveSheet() {
    const res = await fetch('/api/units/stickers', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: chosen.map(u => u.id), showCompany }),
    }).catch(() => null)
    const file = res?.ok ? await res.blob().catch(() => null) : null
    if (file) download(file, 'qr-codes.pdf')
    setMessage(file ? { text: t('sticker.ready') } : { text: t('sticker.error'), bad: true })
  }

  async function savePicture(unit: Unit) {
    const file = await new Promise<Blob | null>(resolve => qrPicture(unit, company).toBlob(resolve, 'image/png'))
    if (!file) return setMessage({ text: t('sticker.error'), bad: true })
    download(file, `qr-${unit.number.replace(/[^\w-]+/g, '-')}.png`)
    setMessage({ text: t('sticker.pictureReady') })
  }

  return (
    <Modal title={t(only ? 'sticker.one' : 'sticker.title')} onClose={onClose}>
      <div className="space-y-4 p-5">
        {only && preview && (
          // A real picture, so holding a finger on it also saves it
          <img src={preview} alt={`${t('sticker.one')} ${only.number}`} className="mx-auto h-auto max-h-[45dvh] min-h-52 w-auto max-w-full rounded-card border border-line" />
        )}
        {!only && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              <p className="min-w-0 break-words text-base font-semibold text-ink">{summary}</p>
              <button type="button" onClick={() => setPicked(new Set(picked.size > 0 ? [] : units.map(u => u.id)))} className="min-h-11 text-[15px] font-semibold text-ink underline underline-offset-4">{t(picked.size > 0 ? 'sticker.clear' : 'sticker.all')}</button>
            </div>
            {units.length > FIRST && <input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label={t('unit.search')} placeholder={t('unit.search')} className={field} />}
            <div className="max-h-[max(42dvh,16rem)] space-y-3 overflow-y-auto p-0.5">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {found.slice(0, shown).map(u => (
                  <label key={u.id} className={`min-w-0 cursor-pointer rounded-control border-2 p-2.5 has-focus-visible:ring-2 has-focus-visible:ring-ink ${picked.has(u.id) ? choiceOn : choiceOff}`}>
                    <span className="flex items-center gap-2 text-base font-semibold text-ink">
                      <input type="checkbox" checked={picked.has(u.id)} onChange={() => toggle(u.id)} className="h-5 w-5 shrink-0 accent-ink" />
                      <span className="min-w-0 break-words">{u.number}</span>
                    </span>
                    <Code token={u.qr_token!} />
                  </label>
                ))}
              </div>
              {found.length > shown && <button type="button" onClick={() => setShown(shown + MORE)} className={`${smallButton} w-full`}>{t('sticker.more')}</button>}
            </div>
          </div>
        )}

        <div className="space-y-1">
          <Check checked={showCompany} onChange={setShowCompany}>{t('sticker.showCompany')}</Check>
          {open !== null && <Check checked={open} onChange={changeOpen} hint={t('sticker.publicText')}>{t('sticker.public')}</Check>}
        </div>

        <div className="sticky bottom-0 -mx-5 -mb-5 space-y-3 border-t border-line bg-white px-5 py-4">
          {message && <p role={message.bad ? 'alert' : 'status'} className={`text-[15px] font-semibold ${message.bad ? 'text-alert' : 'text-ink'}`}>{message.text}</p>}
          <button type="button" onClick={save} disabled={making} className={`${primaryButton} w-full`}>{t(making ? 'sticker.making' : 'sticker.download')}</button>
        </div>
      </div>
    </Modal>
  )
}

const Code = memo(function Code({ token }: { token: string }) {
  const { size, path } = unitQr(token)
  return <svg viewBox={`0 0 ${size} ${size}`} aria-hidden className="mt-2 block w-full rounded-lg bg-white"><path d={path} /></svg>
})

interface CheckProps {
  checked: boolean
  onChange: (value: boolean) => void
  hint?: string
  children: React.ReactNode
}

function Check({ checked, onChange, hint, children }: CheckProps) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-base font-semibold text-ink">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-ink" />
      <span>{children}{hint && <span className="block text-[15px] font-normal text-muted">{hint}</span>}</span>
    </label>
  )
}
