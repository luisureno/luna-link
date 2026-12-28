'use client'

import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { useLanguage } from '@/context/LanguageContext'
import { createClient } from '@/lib/supabase/client'

export function ChangePassword() {
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  const [changingPassword, setChangingPassword] = useState(false)
  const [pwForm, setPwForm] = useState({ next: '', confirm: '' })
  const [pwError, setPwError] = useState<string | null>(null)
  const [pwSuccess, setPwSuccess] = useState(false)

  async function handleChangePassword() {
    setPwError(null)
    setPwSuccess(false)
    if (pwForm.next !== pwForm.confirm) { setPwError(t('settings.passwordMismatch')); return }
    if (pwForm.next.length < 6) { setPwError(t('settings.passwordMinLength')); return }
    const { error } = await supabase.auth.updateUser({ password: pwForm.next })
    if (error) { setPwError(error.message); return }
    setPwSuccess(true)
    setPwForm({ next: '', confirm: '' })
    setTimeout(() => { setChangingPassword(false); setPwSuccess(false) }, 2000)
  }

  return (
    <div className="bg-white border border-line rounded-control overflow-hidden">
      {!changingPassword ? (
        <button
          onClick={() => setChangingPassword(true)}
          className="w-full min-h-14 flex items-center gap-3 px-4 hover:bg-fill text-left"
        >
          <span className="flex-1 text-base font-semibold text-ink">{t('settings.changePassword')}</span>
          <ChevronRight size={22} aria-hidden className="text-muted" />
        </button>
      ) : (
        <div className="px-4 py-4 space-y-3">
          <input
            type="password"
            placeholder={t('settings.newPassword')}
            value={pwForm.next}
            onChange={e => setPwForm(p => ({ ...p, next: e.target.value }))}
            className="w-full border border-gray-200 rounded-control px-3 py-2.5 text-base outline-none focus:border-gray-400"
          />
          <input
            type="password"
            placeholder={t('settings.confirmPassword')}
            value={pwForm.confirm}
            onChange={e => setPwForm(p => ({ ...p, confirm: e.target.value }))}
            className="w-full border border-gray-200 rounded-control px-3 py-2.5 text-base outline-none focus:border-gray-400"
          />
          {pwError && <p className="text-xs text-red-600">{pwError}</p>}
          {pwSuccess && <p className="text-xs text-green-600">{t('settings.passwordUpdated')}</p>}
          <div className="flex gap-2">
            <button
              onClick={() => { setChangingPassword(false); setPwForm({ next: '', confirm: '' }); setPwError(null) }}
              className="flex-1 min-h-12 py-2 border border-gray-200 rounded-control text-sm font-medium text-gray-600"
            >
              {t('settings.cancel')}
            </button>
            <button
              onClick={handleChangePassword}
              className="flex-1 min-h-12 py-2 bg-ink text-white rounded-control text-sm font-semibold"
            >
              {t('settings.update')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
