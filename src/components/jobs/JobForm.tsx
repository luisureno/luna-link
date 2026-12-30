'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Minus, Plus } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { AddressFields } from '@/components/ui/AddressFields'
import { Modal } from '@/components/ui/Modal'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { useLanguage } from '@/context/LanguageContext'
import { formatDate, localToday } from '@/lib/format'
import { JOB_CHOICES } from '@/lib/jobs'
import { REPEAT_CHOICES, WEEKDAYS, firstVisit, weekdayOf } from '@/lib/repeats'
import type { Client, JobType, User } from '@/types'

export interface JobFormValues {
  /** Stays the same on every try, so a repeat cannot be saved twice. */
  id: string
  customer: string
  address: string
  date: string
  time: string
  type: JobType
  units: number
  driverIds: string[]
  notes: string
  po: string
  /** Weeks between visits. '0' is just once. */
  every: string
  /** Weekdays it repeats on, '0' for Sunday. */
  days: string[]
}

interface JobFormProps {
  customers: Client[]
  /** Who the job can go to. Null when there is nobody to pick (one person does it all). */
  drivers: User[] | null
  /** Only for service that repeats, so it does not ask what the job is. */
  repeatOnly?: boolean
  /** Given when changing one instead of adding it. */
  initial?: JobFormValues
  onClose: () => void
  /** Returns false when the job did not save. */
  onSave: (values: JobFormValues) => Promise<boolean>
}

const MAX_UNITS = 9999
const label = 'mb-1.5 block text-base font-semibold text-ink'
const field = 'w-full min-h-12 rounded-control border border-[#D0D0CB] bg-white px-3.5 py-2.5 text-base text-ink focus:outline-none focus:ring-2 focus:ring-ink'
const choice = 'flex min-h-12 cursor-pointer items-center rounded-control border-2 px-3.5 text-base font-semibold has-focus-visible:ring-2 has-focus-visible:ring-ink'
const stepButton = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-control border border-[#D0D0CB] bg-white text-ink hover:bg-fill disabled:opacity-40'

/** The customer with this exact name, ignoring capitals and extra spaces. */
export function findCustomer(customers: Client[], name: string): Client | undefined {
  const wanted = name.trim().toLowerCase()
  return customers.find(c => c.name.trim().toLowerCase() === wanted)
}

export function JobForm({ customers, drivers, repeatOnly = false, initial, onClose, onSave }: JobFormProps) {
  const { t } = useLanguage()
  const [failed, setFailed] = useState(false)
  const { register, handleSubmit, watch, setValue, getValues, formState: { errors, isSubmitting } } = useForm<JobFormValues>({
    defaultValues: initial ?? {
      id: crypto.randomUUID(), every: repeatOnly ? '1' : '0', days: repeatOnly ? [weekdayOf(localToday())] : [],
      ...(repeatOnly && { type: 'service' as const }),
      customer: '', address: '', date: localToday(), time: '', units: 1, notes: '', po: '',
      driverIds: drivers?.length === 1 ? [drivers[0].id] : [],
    },
  })

  const required = (key: string) => ({ validate: (value: string) => !!value?.trim() || t(key) })
  // Three boxes on the screen, one address in the form
  register('address', required('job.needAddress'))
  const address = watch('address')
  const type = watch('type')
  const units = watch('units')
  const driverIds = watch('driverIds')
  const countsUnits = type !== 'special'
  const every = watch('every')
  const days = watch('days')
  const date = watch('date')
  const repeats = type === 'service' && every !== '0'
  const first = repeats ? firstVisit(date, days) : null
  const [pickedDays, setPickedDays] = useState(!!initial)
  const title = t(!repeatOnly ? 'home.newJob' : initial ? 'repeat.changeTitle' : 'repeat.add')

  /** Until someone picks weekdays, use the weekday of the day they chose. */
  function matchWeekday(day: string) {
    if (!pickedDays && day) setValue('days', [weekdayOf(day)], { shouldValidate: !!errors.days })
  }

  function fillAddress() {
    if (getValues('address').trim()) return
    const address = findCustomer(customers, getValues('customer'))?.address
    if (address) setValue('address', address, { shouldValidate: true })
  }

  function stepUnits(by: number) {
    const next = (Number(units) || 0) + by
    setValue('units', Math.min(MAX_UNITS, Math.max(1, next)), { shouldValidate: true })
  }

  async function submit(values: JobFormValues) {
    setFailed(false)
    if (!(await onSave(values))) setFailed(true)
  }

  const error = (message?: string) => message && <p role="alert" className="mt-1.5 text-[15px] font-semibold text-alert">{message}</p>

  if (drivers?.length === 0) {
    return (
      <Modal title={title} onClose={onClose}>
        <div className="space-y-5 p-5">
          <p className="text-base text-ink">{t('job.noDrivers')}</p>
          <Link href="/dashboard/drivers" className={`${primaryButton} w-full`}>{t('job.addDriver')}</Link>
        </div>
      </Modal>
    )
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-5 p-5">
        <div>
          <label htmlFor="job-customer" className={label}>{t('job.customer')}</label>
          <input
            id="job-customer" list="job-customers" autoComplete="off" placeholder={t('job.customerHint')} className={field}
            {...register('customer', { ...required('job.needCustomer'), onBlur: fillAddress })}
          />
          <datalist id="job-customers">
            {customers.map(c => <option key={c.id} value={c.name} />)}
          </datalist>
          {error(errors.customer?.message)}
        </div>

        <div>
          <AddressFields id="job-address" label={t('job.address')} value={address} onChange={value => setValue('address', value, { shouldValidate: !!errors.address })} />
          {error(errors.address?.message)}
        </div>

        {!repeatOnly && <fieldset>
          <legend className={label}>{t('job.what')}</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {JOB_CHOICES.map(value => (
              <label key={value} className={`${choice} ${type === value ? 'border-ink bg-fill' : 'border-line bg-white'}`}>
                <input type="radio" value={value} className="sr-only" {...register('type', required('job.needWhat'))} />
                {t(`job.${value}`)}
              </label>
            ))}
          </div>
          {error(errors.type?.message)}
        </fieldset>}

        {countsUnits && (
          <div>
            <label htmlFor="job-units" className={label}>{t('job.units')}</label>
            <div className="flex items-center gap-2.5">
              <button type="button" onClick={() => stepUnits(-1)} disabled={units <= 1} aria-label={t('job.fewer')} className={stepButton}><Minus size={20} aria-hidden /></button>
              <input
                id="job-units" type="number" inputMode="numeric" className={`${field} !w-24 text-center font-semibold`}
                {...register('units', {
                  valueAsNumber: true,
                  validate: (value, all) => all.type === 'special' || (Number.isInteger(value) && value >= 1 && value <= MAX_UNITS) || t('job.needUnits'),
                })}
              />
              <button type="button" onClick={() => stepUnits(1)} aria-label={t('job.more')} className={stepButton}><Plus size={20} aria-hidden /></button>
            </div>
            {error(errors.units?.message)}
          </div>
        )}

        {type === 'service' && (
          <fieldset>
            <legend className={label}>{t('repeat.how')}</legend>
            <div className="grid grid-cols-2 gap-2.5">
              {(repeatOnly ? REPEAT_CHOICES : ['0', ...REPEAT_CHOICES]).map(value => (
                <label key={value} className={`${choice} ${every === value ? 'border-ink bg-fill' : 'border-line bg-white'}`}>
                  <input type="radio" value={value} className="sr-only" {...register('every', { onChange: () => matchWeekday(getValues('date')) })} />
                  {t(`repeat.every${value}`)}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div>
          <label htmlFor="job-date" className={label}>{t(repeats ? 'repeat.firstDay' : 'job.day')}</label>
          <input
            id="job-date" type="date" min={initial ? undefined : localToday()} className={field}
            {...register('date', { validate: value => (!!value && (value >= localToday() || value === initial?.date)) || t('job.needDay'), onChange: e => matchWeekday(e.target.value) })}
          />
          {error(errors.date?.message)}
        </div>

        {repeats && (
          <fieldset>
            <legend className={label}>{t('repeat.whichDays')}</legend>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {WEEKDAYS.map(value => (
                <label key={value} className={`${choice} justify-center !px-1 ${days.includes(value) ? 'border-ink bg-fill' : 'border-line bg-white'}`}>
                  <input
                    type="checkbox" value={value} className="sr-only" aria-label={t(`repeat.day${value}`)}
                    {...register('days', { validate: (value, all) => all.type !== 'service' || all.every === '0' || value.length > 0 || t('repeat.needDays'), onChange: () => setPickedDays(true) })}
                  />
                  {t(`repeat.short${value}`)}
                </label>
              ))}
            </div>
            {error(errors.days?.message)}
            {first && <p aria-live="polite" className="mt-1.5 text-[15px] text-muted">{t('repeat.firstVisit').replace('{day}', t(`repeat.day${weekdayOf(first)}`)).replace('{date}', formatDate(first))}</p>}
          </fieldset>
        )}

        {drivers && (
          <fieldset>
            <legend className={label}>{t('job.who')}</legend>
            <div className="max-h-52 space-y-2 overflow-y-auto">
              {drivers.map(driver => (
                <label key={driver.id} className={`${choice} gap-3 ${driverIds.includes(driver.id) ? 'border-ink bg-fill' : 'border-line bg-white'}`}>
                  <input
                    type="checkbox" value={driver.id} className="h-5 w-5 shrink-0 accent-ink"
                    {...register('driverIds', { validate: value => value.length > 0 || t('job.needDriver') })}
                  />
                  <span className="min-w-0 py-2">{driver.full_name}</span>
                </label>
              ))}
            </div>
            {error(errors.driverIds?.message)}
          </fieldset>
        )}

        <div>
          <label htmlFor="job-notes" className={label}>{t('job.notes')}</label>
          <textarea id="job-notes" rows={2} placeholder={t('job.notesHint')} className={`${field} resize-none`} {...register('notes')} />
        </div>

        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center text-base font-semibold text-ink underline underline-offset-4">{t('job.extra')}</summary>
          <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="job-time" className={label}>{t('stop.arrive')}</label>
              <input id="job-time" type="time" className={field} {...register('time')} />
            </div>
            <div className="min-w-0">
              <label htmlFor="job-po" className={label}>{t('stop.po')}</label>
              <input id="job-po" autoComplete="off" className={field} {...register('po')} />
            </div>
          </div>
        </details>

        {failed && error(t('job.saveError'))}

        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={`${outlineButton} flex-1`}>{t('job.close')}</button>
          <button type="submit" disabled={isSubmitting} className={`${primaryButton} flex-1`}>{t(isSubmitting ? 'stop.saving' : repeatOnly ? 'unit.save' : 'job.save')}</button>
        </div>
      </form>
    </Modal>
  )
}
