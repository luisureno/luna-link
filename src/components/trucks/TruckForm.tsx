'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { choice, choiceOff, choiceOn, field, fieldLabel } from '@/components/trucks/styles'
import { useLanguage } from '@/context/LanguageContext'
import { TRUCK_KINDS, type Truck, type TruckKind } from '@/lib/trucks'

export interface TruckFormValues {
  name: string
  kind: TruckKind
  plate: string
  tank: string
}

interface TruckFormProps {
  truck?: Truck
  onClose: () => void
  /** Returns false when it did not save. */
  onSave: (values: TruckFormValues) => Promise<boolean>
}

export function TruckForm({ truck, onClose, onSave }: TruckFormProps) {
  const { t } = useLanguage()
  const [failed, setFailed] = useState(false)
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<TruckFormValues>({
    defaultValues: { name: truck?.name ?? '', kind: truck?.kind, plate: truck?.plate ?? '', tank: truck?.tank_gallons ? String(truck.tank_gallons) : '' },
  })
  const kind = watch('kind')
  const error = (message?: string) => message && <p role="alert" className="mt-1.5 text-[15px] font-semibold text-alert">{message}</p>

  async function submit(values: TruckFormValues) {
    setFailed(false)
    if (!(await onSave(values))) setFailed(true)
  }

  return (
    <Modal title={t(truck ? 'truck.edit' : 'truck.add')} onClose={onClose}>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-5 p-5">
        <div>
          <label htmlFor="truck-name" className={fieldLabel}>{t('truck.name')}</label>
          <input id="truck-name" autoComplete="off" maxLength={60} placeholder={t('truck.nameHint')} className={field} {...register('name', { validate: v => !!v.trim() || t('truck.needName') })} />
          {error(errors.name?.message)}
        </div>
        <fieldset>
          <legend className={fieldLabel}>{t('truck.kind')}</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {TRUCK_KINDS.map(value => (
              <label key={value} className={`${choice} ${kind === value ? choiceOn : choiceOff}`}>
                <input type="radio" value={value} className="sr-only" {...register('kind', { validate: v => !!v || t('truck.needKind') })} />
                {t(`truck.${value}`)}
              </label>
            ))}
          </div>
          {error(errors.kind?.message)}
        </fieldset>
        <div>
          <label htmlFor="truck-plate" className={fieldLabel}>{t('truck.plate')}</label>
          <input id="truck-plate" autoComplete="off" maxLength={20} className={field} {...register('plate')} />
        </div>
        {kind === 'pump' && (
          <div>
            <label htmlFor="truck-tank" className={fieldLabel}>{t('truck.tank')}</label>
            <input id="truck-tank" inputMode="numeric" autoComplete="off" className={field} {...register('tank', { validate: (v, all) => all.kind !== 'pump' || !v.trim() || /^[1-9]\d{0,4}$/.test(v.trim()) || t('truck.needTank') })} />
            {error(errors.tank?.message)}
          </div>
        )}
        {failed && error(t('stop.saveError'))}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={`${outlineButton} flex-1`}>{t('job.close')}</button>
          <button type="submit" disabled={isSubmitting} className={`${primaryButton} flex-1`}>{t(isSubmitting ? 'stop.saving' : 'truck.save')}</button>
        </div>
      </form>
    </Modal>
  )
}
