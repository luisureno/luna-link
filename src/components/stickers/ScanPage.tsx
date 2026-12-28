'use client'

import { useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { Lightbox } from '@/components/ui/Lightbox'
import { BRAND } from '@/lib/brand'
import { formatDateTime } from '@/lib/format'
import { translations, type Lang } from '@/lib/translations'

export interface ScannedUnit {
  number: string
  company: string
  lastServiced: string | null
  photo: string | null
}

interface ScanPageProps {
  token: string
  startLang: Lang
  state: 'ready' | 'private' | 'unknown' | 'failed'
  unit?: ScannedUnit
}

const noChanges = () => () => {}

/** What people see when they scan a unit's sticker and are not signed in to its company. */
export function ScanPage({ token, startLang, state, unit }: ScanPageProps) {
  const [lang, setLang] = useState<Lang>(startLang)
  const [large, setLarge] = useState(false)
  // The server does not know this phone's time zone, so the time is written once the page is open
  const onPhone = useSyncExternalStore(noChanges, () => true, () => false)
  const t = (key: string) => (translations[lang] as Record<string, string>)[key] ?? (translations.en as Record<string, string>)[key] ?? key

  return (
    <main lang={lang} className="min-h-full bg-page px-4 py-6">
      <div className="mx-auto w-full max-w-md space-y-4">
        <div className="flex justify-end">
          <button onClick={() => setLang(lang === 'en' ? 'es' : 'en')} className="min-h-11 px-2 text-base font-semibold text-ink underline underline-offset-4">{lang === 'en' ? 'Español' : 'English'}</button>
        </div>

        {state === 'ready' && unit ? (
          <section className="rounded-card border border-line bg-white p-5">
            <p className="break-words text-base text-muted">{unit.company}</p>
            <h1 className="mt-0.5 break-words text-[32px] font-bold leading-[1.1] tracking-[-0.6px] text-ink">{unit.number}</h1>
            <p className="mt-4 text-base text-muted">{t('scan.last')}</p>
            <p className="min-h-7 text-xl font-bold text-ink">{unit.lastServiced ? onPhone && formatDateTime(unit.lastServiced) : t('unit.neverServiced')}</p>
            {unit.photo && (
              <button type="button" onClick={() => setLarge(true)} className="mt-4 block w-full overflow-hidden rounded-control border border-line bg-fill">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={unit.photo} alt={t('photo.last')} className="h-64 w-full object-cover" />
              </button>
            )}
          </section>
        ) : (
          <section className="rounded-card border border-line bg-white p-5">
            <h1 className="text-2xl font-bold text-ink">{t(`scan.${state}`)}</h1>
            <p className="mt-2 text-base text-muted">{t(`scan.${state}Text`)}</p>
          </section>
        )}

        <div className="pt-2 text-center text-[15px] text-muted">
          <Link href={`/login?next=/u/${encodeURIComponent(token)}`} className="inline-flex min-h-11 items-center px-2 font-semibold text-ink underline underline-offset-4">{t('scan.staff')}</Link>
          <p>Powered by {BRAND.name}</p>
        </div>
      </div>
      <Lightbox src={large ? unit?.photo ?? null : null} onClose={() => setLarge(false)} />
    </main>
  )
}
