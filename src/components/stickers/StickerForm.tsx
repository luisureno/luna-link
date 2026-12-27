'use client'

import { useEffect, useMemo, useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { choice, choiceOff, choiceOn, field, fieldLabel } from '@/components/trucks/styles'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { createClient } from '@/lib/supabase/client'
import { unitQr } from '@/lib/qr'
import { MAX_STICKERS, STICKER_SIZES, type StickerSize } from '@/lib/stickers'
import type { Unit } from '@/lib/units'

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
function qrPicture(unit: Unit): Promise<Blob | null> {
  const { size, path } = unitQr(unit.qr_token!)
  const side = 1200
  const canvas = document.createElement('canvas')
  canvas.width = side
  canvas.height = side + 200
  const draw = canvas.getContext('2d')!
  draw.fillStyle = '#ffffff'
  draw.fillRect(0, 0, canvas.width, canvas.height)
  draw.fillStyle = '#000000'
  draw.textAlign = 'center'
  draw.font = 'bold 150px Helvetica, Arial, sans-serif'
  draw.fillText(unit.number, side / 2, side + 110, side - 120)
  draw.scale(side / size, side / size)
  draw.fill(new Path2D(path))
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
}

/** Makes QR stickers: a sheet to print, or a picture when there is only one. */
export function StickerForm({ units, onClose }: StickerFormProps) {
  const { profile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [picked, setPicked] = useState(() => new Set(units.map(u => u.id)))
  const [choosing, setChoosing] = useState(false)
  const [search, setSearch] = useState('')
  const [size, setSize] = useState<StickerSize>('large')
  const [showCompany, setShowCompany] = useState(true)
  /** Null until it is known. */
  const [open, setOpen] = useState<boolean | null>(null)
  const [making, setMaking] = useState(false)
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null)
  const companyId = profile?.company_id

  useEffect(() => {
    if (!companyId) return
    supabase.from('companies').select('public_scan').eq('id', companyId).single().then(({ data }) => setOpen(data?.public_scan ?? null))
  }, [supabase, companyId])

  const chosen = units.filter(u => picked.has(u.id))
  const wanted = search.trim().toLowerCase()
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

  async function makeSheet(e: React.FormEvent) {
    e.preventDefault()
    if (making) return
    if (chosen.length === 0) return setMessage({ text: t('sticker.needUnits'), bad: true })
    if (chosen.length > MAX_STICKERS) return setMessage({ text: t('sticker.tooMany'), bad: true })
    setMessage(null)
    setMaking(true)
    const res = await fetch('/api/units/stickers', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: chosen.map(u => u.id), size, showCompany }),
    }).catch(() => null)
    const file = res?.ok ? await res.blob().catch(() => null) : null
    if (file) download(file, 'qr-stickers.pdf')
    setMessage(file ? { text: t('sticker.ready') } : { text: t('sticker.error'), bad: true })
    setMaking(false)
  }

  async function makePicture() {
    const [unit] = chosen
    const file = await qrPicture(unit)
    if (!file) return setMessage({ text: t('sticker.error'), bad: true })
    download(file, `qr-${unit.number.replace(/[^\w-]+/g, '-')}.png`)
    setMessage({ text: t('sticker.pictureReady') })
  }

  return (
    <Modal title={t('sticker.title')} onClose={onClose}>
      <form onSubmit={makeSheet} noValidate className="space-y-5 p-5">
        <div>
          <p className={fieldLabel}>{t('sticker.for')}</p>
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <p className="min-w-0 break-words text-base text-ink">{summary}</p>
            {units.length > 1 && <button type="button" aria-expanded={choosing} onClick={() => setChoosing(!choosing)} className="min-h-11 text-base font-semibold text-ink underline underline-offset-4">{t(choosing ? 'sticker.donePicking' : 'sticker.pick')}</button>}
          </div>
          {choosing && (
            <div className="mt-2 space-y-2.5">
              <input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label={t('unit.search')} placeholder={t('unit.search')} className={field} />
              <div className="flex gap-5">
                <button type="button" onClick={() => setPicked(new Set(units.map(u => u.id)))} className="min-h-11 text-[15px] font-semibold text-ink underline underline-offset-4">{t('sticker.all')}</button>
                <button type="button" onClick={() => setPicked(new Set())} className="min-h-11 text-[15px] font-semibold text-ink underline underline-offset-4">{t('sticker.clear')}</button>
              </div>
              <div className="grid max-h-60 grid-cols-2 gap-2.5 overflow-y-auto p-0.5">
                {units.filter(u => u.number.toLowerCase().includes(wanted)).map(u => (
                  <label key={u.id} className={`${choice} min-w-0 gap-2.5 ${picked.has(u.id) ? choiceOn : choiceOff}`}>
                    <input type="checkbox" checked={picked.has(u.id)} onChange={() => toggle(u.id)} className="h-5 w-5 shrink-0 accent-ink" />
                    <span className="min-w-0 break-words">{u.number}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        <fieldset>
          <legend className={fieldLabel}>{t('sticker.size')}</legend>
          <div className="space-y-2.5">
            {STICKER_SIZES.map(value => (
              <label key={value} className={`${choice} ${size === value ? choiceOn : choiceOff}`}>
                <input type="radio" name="sticker-size" checked={size === value} onChange={() => setSize(value)} className="sr-only" />
                <span className="min-w-0">
                  <span className="block">{t(`sticker.${value}`)}</span>
                  <span className="block text-[15px] font-normal text-muted">{t(`sticker.${value}Text`)}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="space-y-1">
          <Check checked={showCompany} onChange={setShowCompany}>{t('sticker.showCompany')}</Check>
          {open !== null && <Check checked={open} onChange={changeOpen} hint={t('sticker.publicText')}>{t('sticker.public')}</Check>}
        </div>

        {message && <p role={message.bad ? 'alert' : 'status'} className={`text-[15px] font-semibold ${message.bad ? 'text-alert' : 'text-ink'}`}>{message.text}</p>}
        <div className="flex flex-col gap-3">
          <button type="submit" disabled={making} className={`${primaryButton} w-full`}>{t(making ? 'sticker.making' : 'sticker.sheet')}</button>
          {chosen.length === 1 && <button type="button" onClick={makePicture} className={`${outlineButton} w-full`}>{t('sticker.picture')}</button>}
        </div>
      </form>
    </Modal>
  )
}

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
