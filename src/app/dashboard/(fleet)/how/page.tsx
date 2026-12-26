'use client'

import { useRef } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { PageHeader } from '@/components/ui/PageHeader'
import { HOW_CLIPS } from '@/lib/how'

/** Short videos of the real app, one for each thing people do. */
export default function HowPage() {
  const { t, lang } = useLanguage()
  const list = useRef<HTMLDivElement>(null)

  /** Only one plays at a time. */
  function stopOthers(playing: HTMLVideoElement) {
    list.current?.querySelectorAll('video').forEach(video => { if (video !== playing) video.pause() })
  }

  return (
    <div>
      <PageHeader title={t('how.title')} subtitle={t('how.subtitle')} />
      <div ref={list} className="grid gap-5 sm:grid-cols-2">
        {HOW_CLIPS.map((clip, i) => (
          <section key={clip} className="flex flex-col rounded-card border border-line bg-white p-5">
            <h2 className="text-xl font-bold tracking-[-0.3px] text-ink">{i + 1}. {t(`how.${clip}`)}</h2>
            <p className="mb-4 mt-1 text-base text-muted">{t(`how.${clip}Text`)}</p>
            <video
              key={lang} controls playsInline muted preload="none" onPlay={e => stopOthers(e.currentTarget)}
              src={`/how/${clip}-${lang}.mp4`} poster={`/how/${clip}-${lang}.jpg`} aria-label={t(`how.${clip}`)}
              className="mx-auto mt-auto aspect-[390/760] w-full max-w-[290px] rounded-control border border-line bg-page"
            />
          </section>
        ))}
      </div>
    </div>
  )
}
