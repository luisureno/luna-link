'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'

/** Clips of the real app with a made-up company. Files: public/how/home-{clip}.mp4 and .jpg */
export type DemoClip = 'map' | 'scan' | 'route' | 'driver' | 'office'

interface DemoProps {
  clip: DemoClip
  /** What it shows, for people who cannot see it. */
  about: string
  /** A computer screen instead of a phone. */
  wide?: boolean
  className?: string
}

/** A phone or computer playing a short silent clip, over and over, while it is on the screen. Tap it to stop. */
export function Demo({ clip, about, wide = false, className = '' }: DemoProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  /** They stopped it, or their device asks for less movement. */
  const [stopped, setStopped] = useState(false)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setStopped(true)
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (stopped) return video.pause()
    // Only plays, and only downloads, when someone can see it
    const watch = new IntersectionObserver(([entry]) => {
      // Phones on low power refuse to play by themselves. Then the picture and the button stay.
      // Scrolling past before it loads also fails, but that one should play when they come back.
      if (entry.isIntersecting) video.play().catch(error => { if (error.name === 'NotAllowedError') setStopped(true) })
      else video.pause()
    }, { threshold: 0.25 })
    watch.observe(video)
    return () => watch.disconnect()
  }, [stopped])

  const Icon = stopped ? Play : Pause
  // The strip above and below the clip keeps the app's words away from the round corners
  return (
    <div className={`relative w-full overflow-hidden border-ink bg-white shadow-2xl ${wide ? 'rounded-[22px] border-[6px]' : 'max-w-[280px] rounded-[44px] border-[9px] pb-5'} ${className}`}>
      <div aria-hidden className={`flex items-center ${wide ? 'h-9 gap-2 bg-fill px-4' : 'h-10 justify-center'}`}>
        {wide ? [0, 1, 2].map(dot => <span key={dot} className="h-2.5 w-2.5 rounded-full bg-[#C9C9C3]" />) : <span className="h-1.5 w-16 rounded-full bg-line" />}
      </div>
      <video
        ref={videoRef} src={`/how/home-${clip}.mp4`} poster={`/how/home-${clip}.jpg`} width={wide ? 1600 : 784} height={wide ? 1000 : 1450}
        muted loop playsInline preload="none" aria-label={about} className={`block w-full bg-page ${wide ? 'aspect-[16/10]' : 'aspect-[784/1450]'}`}
      />
      <button
        type="button" onClick={() => setStopped(!stopped)} aria-label={stopped ? `Play: ${about}` : `Stop: ${about}`}
        className={`absolute inset-0 flex items-start justify-end focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-accent ${wide ? 'rounded-[16px] px-3 py-1.5' : 'rounded-[35px] px-5 py-2'}`}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-white"><Icon size={12} aria-hidden /></span>
      </button>
    </div>
  )
}
