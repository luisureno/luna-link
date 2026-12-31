'use client'

import { useState } from 'react'
import { Demo, type DemoClip } from '@/components/home/Demo'

const TABS: { clip: DemoClip; tab: string; title: string; text: string; about: string }[] = [
  { clip: 'map', tab: 'Find units', title: 'See every unit on a map', text: 'Tap a pin to see who has it and when service is due.', about: 'A map of every unit: picking a city, then tapping a unit to see when its service is due' },
  { clip: 'scan', tab: 'Scan', title: 'Scan it. Tap what you did.', text: 'Every unit gets its own QR code to print and stick on.', about: 'Scanning a unit’s QR code, then tapping Serviced it' },
  { clip: 'route', tab: 'Best route', title: 'Drive less', text: 'One tap puts today’s stops in the best order, starting from your yard.', about: 'Tapping Plan my route, then seeing the stops in the best order' },
]

/** One demo at a time. They pick which. */
export function DemoTabs() {
  const [picked, setPicked] = useState(TABS[0])
  return (
    <div>
      <div role="group" aria-label="Pick a demo" className="mt-8 flex flex-wrap justify-center gap-2.5">
        {TABS.map(tab => (
          <button
            key={tab.clip} type="button" aria-pressed={tab === picked} onClick={() => setPicked(tab)}
            className={`min-h-11 rounded-full px-5 text-base font-bold transition-colors ${tab === picked ? 'bg-ink text-white' : 'bg-black/8 hover:bg-black/15'}`}
          >
            {tab.tab}
          </button>
        ))}
      </div>
      <div className="mt-10 grid items-center gap-10 md:grid-cols-2">
        <div aria-live="polite" className="text-center md:order-last md:text-left">
          <div key={picked.clip} className="fade-in">
            <h3 className="text-2xl font-extrabold leading-tight tracking-[-0.02em] md:text-[30px]">{picked.title}</h3>
            <p className="mx-auto mt-3 max-w-md text-lg text-muted md:mx-0">{picked.text}</p>
          </div>
        </div>
        <Demo key={picked.clip} clip={picked.clip} about={picked.about} className="fade-in mx-auto" />
      </div>
    </div>
  )
}
