'use client'

import { choice, choiceOff, choiceOn, fieldLabel } from '@/components/trucks/styles'
import { useLanguage } from '@/context/LanguageContext'

/** "Is it safe to drive?" Null until answered. */
export function SafeToDrive({ value, onChange }: { value: boolean | null; onChange: (safe: boolean) => void }) {
  const { t } = useLanguage()
  return (
    <fieldset>
      <legend className={fieldLabel}>{t('check.safe')}</legend>
      <div className="grid grid-cols-2 gap-2.5">
        {[true, false].map(safe => (
          <label key={String(safe)} className={`${choice} ${value === safe ? choiceOn : choiceOff}`}>
            <input type="radio" name="safe" checked={value === safe} onChange={() => onChange(safe)} className="sr-only" />
            {t(safe ? 'check.safeYes' : 'check.safeNo')}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
