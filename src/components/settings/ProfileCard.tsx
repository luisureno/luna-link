'use client'

import { useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { DetailsForm } from '@/components/settings/DetailsForm'
import { Card } from '@/components/ui/Card'

/** The person signed in: name, sign-in email and phone. */
export function ProfileCard() {
  const { profile, supabaseUser, reloadProfile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)

  if (!profile) return null

  async function save(values: Record<string, string>) {
    const { data, error } = await supabase.from('users').update({ full_name: values.name, phone: values.phone || null }).eq('id', profile!.id).select('id')
    if (error || data.length === 0) return false
    await reloadProfile()
    setSaved(true)
    return true
  }

  return (
    <Card title={t('more.profile')} aside={<button onClick={() => setEditing(true)} className="shrink-0 py-1 text-base font-semibold text-ink underline underline-offset-4">{t('more.change')}</button>}>
      <p className="break-words text-lg font-bold leading-snug text-ink">{profile.full_name}</p>
      <p className="break-words text-[15px] text-muted">{supabaseUser?.email}</p>
      {profile.phone && <p className="text-[15px] text-muted">{profile.phone}</p>}
      {saved && <p role="status" className="mt-3 text-[15px] font-semibold text-ink">{t('more.saved')}</p>}
      {editing && (
        <DetailsForm
          title={t('more.profile')}
          details={[
            { key: 'name', label: t('more.yourName'), value: profile.full_name, autoComplete: 'name', needed: t('more.needName') },
            { key: 'phone', label: t('settings.phone'), value: profile.phone ?? '', type: 'tel', autoComplete: 'tel' },
          ]}
          onClose={() => setEditing(false)}
          onSave={save}
        />
      )}
    </Card>
  )
}
