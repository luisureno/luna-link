'use client'

import { useEffect, useMemo, useState } from 'react'
import { PhotoButton } from '@/components/photos/PhotoButton'
import { Lightbox } from '@/components/ui/Lightbox'
import { outlineButton } from '@/components/ui/buttons'
import { useLanguage } from '@/context/LanguageContext'
import { createClient } from '@/lib/supabase/client'
import { PHOTO_COLUMNS, photoLinks, removePhotos, type ServicePhoto } from '@/lib/photos'

/** The photo of one job. Hidden until photos are set up in the database. */
export function StopPhoto({ jobId, userId }: { jobId: string; userId: string }) {
  const { t } = useLanguage()
  const supabase = useMemo(() => createClient(), [])
  /** Undefined until loaded. */
  const [photo, setPhoto] = useState<ServicePhoto | null | undefined>(undefined)
  const [link, setLink] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const [large, setLarge] = useState(false)

  useEffect(() => {
    let current = true
    async function load() {
      const { data, error } = await supabase.from('service_photos').select(PHOTO_COLUMNS).eq('dispatch_id', jobId).eq('user_id', userId).order('created_at', { ascending: false }).limit(1)
      if (!current || error) return
      const [found] = data as ServicePhoto[]
      setPhoto(found ?? null)
      if (found) await show(found, () => current)
    }
    load()
    return () => { current = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, jobId, userId])

  async function show(next: ServicePhoto, stillHere = () => true) {
    const links = await photoLinks(supabase, [next])
    if (stillHere()) setLink(links[next.path] ?? null)
  }

  async function replace(next: ServicePhoto) {
    if (photo) await removePhotos(supabase, [photo])
    setPhoto(next)
    await show(next)
  }

  if (photo === undefined) return null

  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-white p-4">
      <div>
        <h2 className="text-lg font-bold text-ink">{t('photo.title')}</h2>
        {!photo && <p className="text-base text-muted">{t('photo.why')}</p>}
      </div>
      {photo && link && (
        <button type="button" onClick={() => setLarge(true)} className="overflow-hidden rounded-control border border-line bg-fill">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={link} alt={t('photo.title')} className="h-52 w-full object-cover" />
        </button>
      )}
      {problem && <p role="alert" className="text-base font-semibold text-alert">{problem}</p>}
      <PhotoButton of={{ dispatchId: jobId }} label={t(photo ? 'photo.again' : 'photo.take')} className={`${outlineButton} min-h-12`} onSaved={replace} onProblem={setProblem} />
      <Lightbox src={large ? link : null} onClose={() => setLarge(false)} />
    </section>
  )
}
