'use client'

import { useEffect, useMemo, useState } from 'react'
import { Card } from '@/components/ui/Card'
import { outlineButton, primaryButton } from '@/components/ui/buttons'
import { CheckListForm } from '@/components/trucks/CheckListForm'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { createClient } from '@/lib/supabase/client'
import { itemKey, loadCheckLists, saveCheckLists, type CheckLists } from '@/lib/trucks'

interface CheckListCardProps {
  className?: string
  onSaved?: () => void
}

/** Shows the company's own truck check list, with a button to change it. */
export function CheckListCard({ className, onSaved }: CheckListCardProps) {
  const { profile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [lists, setLists] = useState<CheckLists | null>(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const companyId = profile?.company_id

  useEffect(() => {
    if (companyId) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId])

  async function load() {
    const loaded = await loadCheckLists(supabase, companyId!)
    setFailed(!loaded)
    if (loaded) setLists(loaded)
  }

  async function save(truck: string[], supplies: string[]): Promise<boolean> {
    if (!(await saveCheckLists(supabase, companyId!, truck, supplies))) return false
    setLists({ truck, supplies })
    setOpen(false)
    onSaved?.()
    return true
  }

  const names = (prefix: 'check' | 'supply', items: string[]) =>
    items.map(item => { const key = itemKey(prefix, item); return key ? t(`${prefix}.${key}`) : item }).join(', ')

  return (
    <Card title={t('list.title')} className={className}>
      {failed && !lists && (
        <>
          <p className="mb-4 text-base text-ink">{t('list.loadError')}</p>
          <button type="button" onClick={load} className={outlineButton}>{t('home.tryAgain')}</button>
        </>
      )}
      {lists && !lists.truck && (
        <>
          <p className="mb-4 text-base text-muted">{t('list.empty')}</p>
          <button type="button" onClick={() => setOpen(true)} className={primaryButton}>{t('list.choose')}</button>
        </>
      )}
      {lists?.truck && (
        <>
          <dl className="mb-4 space-y-3 text-base">
            <div><dt className="font-semibold text-ink">{t('list.truck')}</dt><dd className="break-words text-muted">{names('check', lists.truck) || t('list.none')}</dd></div>
            <div><dt className="font-semibold text-ink">{t('check.suppliesTitle')}</dt><dd className="break-words text-muted">{names('supply', lists.supplies ?? []) || t('list.none')}</dd></div>
          </dl>
          <button type="button" onClick={() => setOpen(true)} className={outlineButton}>{t('list.change')}</button>
        </>
      )}
      {open && lists && <CheckListForm lists={lists} onClose={() => setOpen(false)} onSave={save} />}
    </Card>
  )
}
