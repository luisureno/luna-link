'use client'

import { useEffect, useRef } from 'react'
import 'leaflet/dist/leaflet.css'
import { useLanguage } from '@/context/LanguageContext'
import { MAP_START, addStreets, pinIcon } from '@/lib/map'
import type { Spot } from '@/lib/units'

export interface RoutePin extends Spot {
  /** Its place in the day. */
  number: number
  name: string
  done: boolean
}

const HOUSE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" aria-hidden="true"><path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z"/></svg>'

/** The day on a map: numbered stops, with a line from the yard and back. */
export function RouteMap({ yard, pins }: { yard: Spot | null; pins: RoutePin[] }) {
  const { t } = useLanguage()
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let gone = false
    let remove = () => {}
    async function draw() {
      const L = (await import('leaflet')).default
      if (gone || !boxRef.current) return
      const map = L.map(boxRef.current, { scrollWheelZoom: false, dragging: !window.matchMedia('(pointer: coarse)').matches })
      remove = () => map.remove()
      addStreets(L, map)
      const points: [number, number][] = pins.map(pin => [pin.lat, pin.lng])
      if (yard) {
        const home: [number, number] = [yard.lat, yard.lng]
        if (points.length > 0) L.polyline([home, ...points, home], { color: '#111111', weight: 3, dashArray: '6 7', opacity: 0.7 }).addTo(map)
        points.push(home)
        L.marker(home, { icon: pinIcon(L, 'bg-ok', HOUSE), title: t('home.yard'), alt: t('home.yard') }).addTo(map)
      }
      for (const pin of pins) {
        const name = document.createElement('span')
        name.className = 'font-sans text-base font-bold text-ink'
        name.textContent = `${pin.number}. ${pin.name}`
        L.marker([pin.lat, pin.lng], { icon: pinIcon(L, pin.done ? 'bg-muted' : 'bg-ink', String(pin.number)), title: pin.name, alt: `${pin.number}. ${pin.name}`, zIndexOffset: 1000 - pin.number }).addTo(map).bindPopup(name)
      }
      if (points.length > 0) map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15 })
      else map.setView(MAP_START.center, MAP_START.zoom)
    }
    draw()
    return () => { gone = true; remove() }
  }, [yard, pins, t])

  return <div ref={boxRef} role="region" aria-label={t('route.map')} className="isolate z-0 h-[300px] w-full overflow-hidden rounded-control bg-fill md:h-[380px] lg:h-[max(380px,calc(100dvh-240px))]" />
}
