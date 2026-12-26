'use client'

import { useMemo, useState } from 'react'
import { Camera } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { createClient } from '@/lib/supabase/client'
import { savePhoto, type PhotoOf, type ServicePhoto } from '@/lib/photos'

interface PhotoButtonProps {
  of: PhotoOf
  label: string
  className: string
  onSaved: (photo: ServicePhoto) => void
  onProblem: (text: string) => void
}

/** Opens the camera on a phone, and a file picker on a computer. Saves as soon as the picture is taken. */
export function PhotoButton({ of, label, className, onSaved, onProblem }: PhotoButtonProps) {
  const { profile } = useAuth()
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [saving, setSaving] = useState(false)

  async function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // So picking the same picture again after a problem still counts
    event.target.value = ''
    if (!file || !profile) return
    setSaving(true)
    onProblem('')
    const saved = await savePhoto(supabase, profile.company_id, profile.id, file, of)
    setSaving(false)
    if (typeof saved === 'string') onProblem(t(saved === 'unreadable' ? 'photo.unreadable' : 'photo.saveError'))
    else onSaved(saved)
  }

  return (
    <label className={`${className} cursor-pointer focus-within:ring-2 focus-within:ring-ink focus-within:ring-offset-2 ${saving ? 'pointer-events-none opacity-60' : ''}`}>
      <Camera size={20} aria-hidden />
      {saving ? t('photo.saving') : label}
      <input type="file" accept="image/*" capture="environment" onChange={pick} disabled={saving} className="sr-only" />
    </label>
  )
}
