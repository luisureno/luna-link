'use client'

import { useMemo, useState } from 'react'
import { ChevronRight, Lock } from 'lucide-react'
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
    <div className="bg-white border border-gray-200 rounded-card overflow-hidden">
      <p className="px-4 pt-3 pb-1 text-xs font-semibold text-gray-400 uppercase tracking-wide">{t('settings.security')}</p>
      {!changingPassword ? (
        <button
          onClick={() => setChangingPassword(true)}
          className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-gray-50 text-left"
        >
          <Lock size={16} className="text-gray-400 shrink-0" />
          <span className="flex-1 text-sm font-medium text-gray-900">{t('settings.changePassword')}</span>
          <ChevronRight size={16} className="text-gray-300" />
        </button>
      ) : (
        <div className="px-4 py-4 space-y-3">
          <input
            type="password"
            placeholder={t('settings.newPassword')}
            value={pwForm.next}
            onChange={e => setPwForm(p => ({ ...p, next: e.target.value }))}
            className="w-full border border-gray-200 rounded-control px-3 py-2.5 text-sm outline-none focus:border-gray-400"
          />
          <input
            type="password"
            placeholder={t('settings.confirmPassword')}
            value={pwForm.confirm}
            onChange={e => setPwForm(p => ({ ...p, confirm: e.target.value }))}
            className="w-full border border-gray-200 rounded-control px-3 py-2.5 text-sm outline-none focus:border-gray-400"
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
