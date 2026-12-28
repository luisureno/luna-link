'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { AppLoader } from '@/components/AppLoader'
import { PageHeader } from '@/components/ui/PageHeader'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { CheckListCard } from '@/components/trucks/CheckListCard'
import { SafeToDrive } from '@/components/trucks/SafeToDrive'
import { chip, choice, choiceOff, choiceOn, field, fieldLabel, stateChip } from '@/components/trucks/styles'
import { formatDate, localToday } from '@/lib/format'
import { canDrive, checkItems, itemKey, loadCheckLists, loadTruckBoard, todayTruck, truckState, type CheckItem, type CheckLists, type TruckBoard } from '@/lib/trucks'

interface Item {
  id: string
  group: CheckItem['group']
  /** Shown to the driver, in their language. */
  label: string
  /** Saved in English, so the office can read every check. */
  savedLabel: string
}

type Answer = { ok: boolean; note: string }

export default function TruckCheckPage() {
  const { profile, accountType } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [board, setBoard] = useState<TruckBoard | null>(null)
  const [lists, setLists] = useState<CheckLists | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [truckId, setTruckId] = useState('')
  const [trailerId, setTrailerId] = useState('')
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [safe, setSafe] = useState<boolean | null>(null)
  const [certified, setCertified] = useState(false)
  const [showMissing, setShowMissing] = useState(false)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<'ok' | 'problems' | 'noDrive' | null>(null)
  /** The same id on every try, so trying again after a lost signal cannot save the check twice. */
  const checkId = useRef('')
  const problemIds = useRef<Record<string, string>>({})

  const isSolo = accountType === 'solo'
  const isManager = profile?.role === 'owner' || profile?.role === 'dispatcher'

  useEffect(() => {
    if (profile?.id) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id])

  async function load() {
    const [loaded, loadedLists] = await Promise.all([
      loadTruckBoard(supabase, profile!.company_id),
      loadCheckLists(supabase, profile!.company_id),
    ])
    if (!loaded || !loadedLists) {
      setLoadFailed(true)
      return
    }
    setLoadFailed(false)
    setBoard(loaded)
    setLists(loadedLists)
    const usual = todayTruck(loaded, profile!.id)
    if (usual && canDrive(truckState(usual, loaded.problems))) {
      setTruckId(usual.id)
      setTrailerId(loaded.days.find(d => d.user_id === profile!.id)?.trailer_id ?? '')
    }
  }

  const truck = board?.trucks.find(tr => tr.id === truckId)
  const trucks = board?.trucks.filter(tr => tr.kind !== 'trailer') ?? []
  const trailers = board?.trucks.filter(tr => tr.kind === 'trailer') ?? []
  const items: Item[] = !truck || !lists ? [] : checkItems(lists, truck.kind, !!trailerId).map(({ group, prefix, text }) => {
    const key = itemKey(prefix, text)
    return { id: `${group}:${text}`, group, label: key ? t(`${prefix}.${key}`) : text, savedLabel: text }
  })
  const broken = items.filter(i => i.group !== 'supplies' && answers[i.id]?.ok === false)
  const vehicleOf = (item: Item) => (item.group === 'trailer' ? trailerId : truckId)
  const alreadyOpen = (item: Item) => board?.problems.find(p => p.truck_id === vehicleOf(item) && p.title === item.savedLabel)

  function pickTruck(id: string) {
    setTruckId(id)
    setAnswers({})
    setSafe(null)
    setCertified(false)
    setShowMissing(false)
    setMessage('')
    checkId.current = ''
    problemIds.current = {}
  }

  async function save() {
    const firstMissing = items.find(i => !answers[i.id])
    if (firstMissing) {
      setShowMissing(true)
      setMessage(t('check.needAll'))
      document.getElementById(firstMissing.id)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }
    if (broken.length > 0 && safe === null) return setMessage(t('check.needSafe'))
    if (!certified) return setMessage(t('check.needCertify'))

    setMessage('')
    setSaving(true)
    const saved = await saveCheck()
    setSaving(false)
    if (!saved) return setMessage(t('stop.saveError'))
    setResult(items.every(i => answers[i.id].ok) ? 'ok' : broken.length > 0 && !safe ? 'noDrive' : 'problems')
    window.scrollTo(0, 0)
  }

  async function saveCheck(): Promise<boolean> {
    const company_id = profile!.company_id
    const allOk = items.every(i => answers[i.id].ok)
    checkId.current ||= crypto.randomUUID()

    // Skip what is already on the list, unless it got worse
    const problems = items.filter(i => {
      if (answers[i.id].ok) return false
      const known = alreadyOpen(i)
      return !known || (i.group !== 'supplies' && !safe && known.safe_to_drive)
    }).map(i => ({
      id: (problemIds.current[i.id] ||= crypto.randomUUID()),
      company_id,
      truck_id: vehicleOf(i),
      reported_by: profile!.id,
      kind: i.group === 'supplies' ? 'supplies' : 'truck',
      title: i.savedLabel,
      note: answers[i.id].note.trim() || null,
      safe_to_drive: i.group === 'supplies' || safe !== false,
    }))
    if (problems.length > 0) {
      const { error } = await supabase.from('truck_problems').upsert(problems, { onConflict: 'id', ignoreDuplicates: true })
      if (error) return false
    }

    const restocked = items.filter(i => i.group === 'supplies' && answers[i.id].ok).map(alreadyOpen).flatMap(p => (p?.kind === 'supplies' ? [p.id] : []))
    if (restocked.length > 0) {
      const { error } = await supabase.from('truck_problems').update({ fixed_at: new Date().toISOString(), fixed_by: profile!.id }).in('id', restocked)
      if (error) return false
    }

    // A truck that is not safe is not today's truck
    if (broken.length === 0 || safe) {
      const { error } = await supabase.from('truck_days').upsert(
        { company_id, user_id: profile!.id, day: localToday(), truck_id: truckId, trailer_id: trailerId || null },
        { onConflict: 'user_id,day' },
      )
      if (error) return false
    }

    // Last, so trying again always saves the final answers
    const check = await supabase.from('pre_trip_inspections').upsert({
      id: checkId.current,
      company_id,
      driver_id: profile!.id,
      truck_id: truckId,
      truck_number: truck!.name,
      items: items.map(i => ({ id: i.id, label: i.savedLabel, passed: answers[i.id].ok, note: answers[i.id].note.trim(), photo_url: null, category: i.group })),
      overall_status: allOk ? 'passed' : 'failed',
      inspected_at: new Date().toISOString(),
      signature: profile!.full_name,
    }, { onConflict: 'id', ignoreDuplicates: true })
    if (check.error) return false

    await supabase.from('daily_logs').upsert({
      company_id, driver_id: profile!.id, log_date: localToday(), pre_trip_status: allOk ? 'passed' : 'failed', pre_trip_inspection_id: checkId.current,
    }, { onConflict: 'driver_id,log_date' })
    return true
  }

  if (loadFailed && !board) {
    return (
      <div className="mx-auto max-w-lg space-y-5 p-5 pt-12 text-center">
        <p className="text-xl font-bold text-ink">{t('truck.loadError')}</p>
        <button onClick={load} className={`${primaryButton} w-full`}>{t('home.tryAgain')}</button>
      </div>
    )
  }
  if (!board || !lists || !profile) return <AppLoader />

  if (result) {
    return (
      <div role="status" className="mx-auto max-w-lg space-y-5 p-5 pt-12 text-center">
        <h1 className={`text-[28px] font-bold leading-tight ${result === 'noDrive' ? 'text-alert' : result === 'ok' ? 'text-ok' : 'text-ink'}`}>{t(`check.result.${result}`)}</h1>
        <p className="text-lg text-ink">{t(result === 'ok' ? 'check.result.okText' : result === 'noDrive' ? (isManager ? 'check.result.noDriveSolo' : 'check.result.noDriveText') : isManager ? 'check.result.problemsSolo' : 'check.result.problemsText')}</p>
        {result === 'noDrive' && trucks.length > 1 && (
          <button onClick={async () => { pickTruck(''); setTrailerId(''); setBoard(null); setResult(null); await load() }} className={`${primaryButton} w-full`}>{t('check.another')}</button>
        )}
        <Link href="/driver" className={`${result === 'noDrive' && trucks.length > 1 ? outlineButton : primaryButton} w-full`}>{t('stop.backToday')}</Link>
      </div>
    )
  }

  if (trucks.length === 0) {
    return (
      <div className="p-4 pb-28 md:p-6 md:pb-28 lg:px-10 lg:pt-9">
        <PageHeader title={t('check.title')} />
        <div className="space-y-5 rounded-card border border-line bg-white p-5">
          <p className="text-lg text-ink">{t(isManager ? 'check.noTrucksOwner' : 'check.noTrucks')}</p>
          <Link href={isManager ? (isSolo ? '/dashboard/solo/trucks' : '/dashboard/trucks') : '/driver'} className={`${primaryButton} w-full`}>{t(isManager ? 'truck.add' : 'stop.backToday')}</Link>
        </div>
      </div>
    )
  }

  // The first time, the owner picks the list instead of getting ours
  if (isManager && !lists.truck) {
    return (
      <div className="p-4 pb-28 md:p-6 md:pb-28 lg:px-10 lg:pt-9">
        <PageHeader title={t('check.title')} subtitle={t('check.subtitle')} />
        <CheckListCard onSaved={load} />
      </div>
    )
  }

  const groups = [
    { group: 'truck' as const, title: t('check.truckTitle'), yes: t('check.ok'), no: t('check.problem') },
    { group: 'trailer' as const, title: t('check.trailerTitle'), yes: t('check.ok'), no: t('check.problem') },
    { group: 'supplies' as const, title: t('check.suppliesTitle'), yes: t('check.have'), no: t('check.missing') },
  ].map(g => ({ ...g, items: items.filter(i => i.group === g.group) })).filter(g => g.items.length > 0)

  return (
    <div className="p-4 pb-28 md:p-6 md:pb-28 lg:px-10 lg:pt-9">
      <PageHeader title={t('check.title')} subtitle={t('check.subtitle')} />
      <div className="space-y-5">
        <fieldset className="rounded-card border border-line bg-white p-4">
          <legend className="sr-only">{t('check.which')}</legend>
          <p aria-hidden className="mb-3 text-lg font-bold text-ink">{t('check.which')}</p>
          <div className="fill-grid">
            {trucks.map(tr => {
              const state = truckState(tr, board.problems)
              const usable = canDrive(state)
              return (
                <label key={tr.id} className={`${choice} justify-between gap-3 ${truckId === tr.id ? choiceOn : choiceOff} ${usable ? '' : 'cursor-not-allowed'}`}>
                  <input type="radio" name="truck" disabled={!usable} checked={truckId === tr.id} onChange={() => pickTruck(tr.id)} className="sr-only" />
                  <span className={`min-w-0 break-words ${usable ? '' : 'text-muted'}`}>{tr.name}</span>
                  {state !== 'ready' && <span className={`${chip} ${stateChip[state]}`}>{t(`truck.state.${state}`)}</span>}
                </label>
              )
            })}
          </div>
          {truck && trailers.length > 0 && (
            <div className="mt-4">
              <label htmlFor="trailer" className={fieldLabel}>{t('check.trailer')}</label>
              <select id="trailer" value={trailerId} onChange={e => setTrailerId(e.target.value)} className={field}>
                <option value="">{t('check.noTrailer')}</option>
                {trailers.map(tr => <option key={tr.id} value={tr.id} disabled={!canDrive(truckState(tr, board.problems))}>{tr.name}</option>)}
              </select>
            </div>
          )}
        </fieldset>

        <div className="fill-grid !gap-5 items-start">
        {groups.map(({ group, title, yes, no, items: rows }) => (
          <section key={group} className="rounded-card border border-line bg-white p-4">
            <h2 className="mb-1 text-lg font-bold text-ink">{title}</h2>
            <div className="divide-y divide-line">
              {rows.map(item => {
                const answer = answers[item.id]
                const known = alreadyOpen(item)
                const button = 'min-h-11 flex-1 rounded-control border px-3 text-base font-semibold'
                return (
                  <div key={item.id} id={item.id} role="group" aria-label={item.label} className="py-3.5 last:pb-0">
                    <p className="break-words text-base font-semibold text-ink">{item.label}</p>
                    {known && <p className="text-[15px] text-muted">{t(group === 'supplies' ? 'check.wasMissing' : 'check.known').replace('{date}', formatDate(known.created_at))}</p>}
                    {showMissing && !answer && <p className="text-[15px] font-semibold text-alert">{t('check.needAnswer')}</p>}
                    <div className="mt-2 flex gap-2.5">
                      <button type="button" aria-pressed={answer?.ok === true} onClick={() => setAnswers(a => ({ ...a, [item.id]: { ok: true, note: '' } }))} className={`${button} ${answer?.ok === true ? 'border-ok bg-ok text-white' : 'border-[#D0D0CB] bg-white text-ink'}`}>{yes}</button>
                      <button type="button" aria-pressed={answer?.ok === false} onClick={() => setAnswers(a => ({ ...a, [item.id]: { ok: false, note: a[item.id]?.note ?? '' } }))} className={`${button} ${answer?.ok === false ? 'border-alert bg-alert text-white' : 'border-[#D0D0CB] bg-white text-ink'}`}>{no}</button>
                    </div>
                    {group !== 'supplies' && answer?.ok === false && (
                      <input value={answer.note} maxLength={500} onChange={e => setAnswers(a => ({ ...a, [item.id]: { ok: false, note: e.target.value } }))} aria-label={t('check.note')} placeholder={t('check.note')} className={`${field} mt-2.5`} />
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        ))}
        </div>

        {truck && (
          <section className="space-y-5 rounded-card border border-line bg-white p-4">
            {broken.length > 0 && <SafeToDrive value={safe} onChange={setSafe} />}
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base text-ink">
              <input type="checkbox" checked={certified} onChange={e => setCertified(e.target.checked)} className="h-6 w-6 shrink-0 accent-ink" />
              {t('check.certify').replace('{name}', profile.full_name)}
            </label>
            {message && <p role="alert" className="text-base font-semibold text-alert">{message}</p>}
            <button onClick={save} disabled={saving} className={`${primaryButton} min-h-14 w-full !text-lg`}>{t(saving ? 'stop.saving' : 'check.save')}</button>
          </section>
        )}
      </div>
    </div>
  )
}
