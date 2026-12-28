'use client'

import { useState } from 'react'
import { AlertTriangle, Check, Droplets, MapPin, Truck, Wrench } from 'lucide-react'
import { PhotoButton } from '@/components/photos/PhotoButton'
import { chip } from '@/components/trucks/styles'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { useLanguage } from '@/context/LanguageContext'
import { formatDateTime } from '@/lib/format'
import { unitState, unitStateChip, type Unit, type UnitAction } from '@/lib/units'

const big = '!min-h-16 w-full !justify-start gap-3 !px-5 text-lg'

interface ScanAskProps {
  unit: Unit
  saving: boolean
  /** Why the last try did not save, or that it was undone. */
  message?: string
  onPick: (action: UnitAction) => void
  onDropOff: () => void
  onSeeUnit: () => void
}

/** The first thing staff see after scanning a sticker: one tap says what was done. */
export function ScanAsk({ unit, saving, message, onPick, onDropOff, onSeeUnit }: ScanAskProps) {
  const { t } = useLanguage()
  const out = !!unit.out_since
  const state = unitState(unit)
  const dropOff = (
    <button onClick={onDropOff} disabled={saving} className={`${out ? outlineButton : primaryButton} ${big}`}><MapPin size={24} aria-hidden /> {t(out ? 'scan.did.moved' : 'scan.did.dropped')}</button>
  )
  return (
    <div className="mx-auto w-full max-w-md space-y-5">
      <section className="rounded-card border border-line bg-white p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 break-words text-[28px] font-bold leading-[1.1] tracking-[-0.6px] text-ink">{unit.number}</p>
          <span className={`${chip} ${unitStateChip[state]}`}>{t(`unit.state.${state}`)}</span>
        </div>
        {unit.customer_name && <p className="mt-2 break-words text-base font-semibold text-ink">{unit.customer_name}</p>}
        <p className="mt-1 text-base text-muted">{unit.last_serviced_at ? t('unit.lastService').replace('{date}', formatDateTime(unit.last_serviced_at)) : t('unit.neverServiced')}</p>
      </section>

      <div>
        <h1 className="mb-3 text-2xl font-bold tracking-[-0.4px] text-ink">{t('scan.did')}</h1>
        {message && <p role="status" className="mb-3 text-base font-semibold text-ink">{message}</p>}
        <div className="space-y-3">
          {!out && dropOff}
          <button onClick={() => onPick('serviced')} disabled={saving} className={`${out ? primaryButton : outlineButton} ${big}`}><Droplets size={24} aria-hidden /> {t('scan.did.serviced')}</button>
          {out && <button onClick={() => onPick('picked_up')} disabled={saving} className={`${outlineButton} ${big}`}><Truck size={24} aria-hidden /> {t('scan.did.pickedUp')}</button>}
          {out && dropOff}
          {unit.condition === 'repair'
            ? <button onClick={() => onPick('ok')} disabled={saving} className={`${outlineButton} ${big}`}><Wrench size={24} aria-hidden /> {t('scan.did.fixed')}</button>
            : <button onClick={() => onPick('repair')} disabled={saving} className={`${outlineButton} ${big}`}><AlertTriangle size={24} aria-hidden /> {t('scan.did.broken')}</button>}
        </div>
        <p role="status" className="mt-3 min-h-6 text-base text-muted">{saving && t('stop.saving')}</p>
      </div>
      <button onClick={onSeeUnit} className="min-h-11 text-base font-semibold text-ink underline underline-offset-4">{t('scan.seeUnit')}</button>
    </div>
  )
}

interface ScanDoneProps {
  unit: Unit
  message: string
  /** The message is a problem, not good news. */
  bad?: boolean
  /** What to tie a photo to. Not given once there is a photo, or when photos are not set up. */
  photoFor?: string
  onPhoto: () => void
  onUndo?: () => void
  onSeeUnit: () => void
}

/** Says it is saved, and asks for a photo while the person is still standing there. */
export function ScanDone({ unit, message, bad, photoFor, onPhoto, onUndo, onSeeUnit }: ScanDoneProps) {
  const { t } = useLanguage()
  const [photoProblem, setPhotoProblem] = useState('')
  return (
    <div className="mx-auto w-full max-w-md space-y-3">
      <section role="status" className="mb-5 rounded-card border border-line bg-white p-6 text-center">
        {!bad && <span aria-hidden className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-ok text-white"><Check size={30} strokeWidth={3} /></span>}
        <p className="break-words text-base text-muted">{unit.number}</p>
        <p className="text-2xl font-bold tracking-[-0.4px] text-ink">{message}</p>
      </section>
      {photoFor && <PhotoButton of={{ batch: photoFor }} label={t('photo.add')} className={`${primaryButton} !min-h-14 w-full text-lg`} onSaved={onPhoto} onProblem={setPhotoProblem} />}
      {photoProblem && <p role="alert" className="text-base font-semibold text-alert">{photoProblem}</p>}
      <button onClick={onSeeUnit} className={`${photoFor ? outlineButton : primaryButton} !min-h-14 w-full text-lg`}>{t('scan.seeUnit')}</button>
      {onUndo && <button onClick={onUndo} className="min-h-11 w-full text-base font-semibold text-ink underline underline-offset-4">{t('stop.undo')}</button>}
    </div>
  )
}
