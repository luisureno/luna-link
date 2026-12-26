'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import 'leaflet/dist/leaflet.css'
import { useLanguage } from '@/context/LanguageContext'
import type { Unit } from '@/lib/units'

interface UnitMapProps {
  /** Only units with a spot are drawn. */
  units: Unit[]
  /** Where unit pages live, such as /dashboard/units. */
  base: string
  /** Ids of units whose service is late. Their pins are red. */
  overdue?: Set<string>
  className?: string
}

/** One pin per place, with how many units are there. Tap a pin to see which ones. */
export function UnitMap({ units, base, overdue, className = 'h-[300px]' }: UnitMapProps) {
  const { t } = useLanguage()
  const router = useRouter()
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let gone = false
    let remove = () => {}

    async function draw() {
      const L = (await import('leaflet')).default
      if (gone || !boxRef.current) return
      const map = L.map(boxRef.current, { scrollWheelZoom: false })
      remove = () => map.remove()
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map)

      const places = new Map<string, Unit[]>()
      for (const unit of units) {
        if (unit.lat === null || unit.lng === null) continue
        // About 10 yards, so units dropped together share a pin
        const key = `${unit.lat.toFixed(4)},${unit.lng.toFixed(4)}`
        places.set(key, [...(places.get(key) ?? []), unit])
      }
      const points = [...places.values()].map(here => {
        const point = L.latLng(here[0].lat!, here[0].lng!)
        const late = here.some(unit => overdue?.has(unit.id))
        const icon = L.divIcon({
          className: '',
          html: `<span class="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white ${late ? 'bg-alert' : 'bg-ink'} text-[15px] font-bold text-white shadow-md">${here.length}</span>`,
          iconSize: [36, 36],
        })
        L.marker(point, { icon, title: here[0].customer_name ?? '', alt: here[0].customer_name ?? '' }).addTo(map).bindPopup(popup(here), { maxWidth: 240 })
        return point
      })
      if (points.length > 0) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 })
    }

    /** Built from text, never HTML, because customers' names are typed by people. */
    function popup(here: Unit[]): HTMLElement {
      const box = document.createElement('div')
      box.className = 'max-h-40 overflow-y-auto font-sans'
      const line = (text: string | null, style: string) => {
        if (!text) return
        const p = document.createElement('p')
        p.className = `!m-0 break-words ${style}`
        p.textContent = text
        box.append(p)
      }
      line(here[0].customer_name, 'text-base font-bold text-ink')
      line(here[0].address, 'text-sm text-muted')
      for (const unit of here) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'mr-3 inline-flex min-h-9 items-center text-[15px] font-semibold text-ink underline underline-offset-4'
        button.textContent = overdue?.has(unit.id) ? `${unit.number} (${t('unit.filter.overdue')})` : unit.number
        button.onclick = () => router.push(`${base}/${unit.id}`)
        box.append(button)
      }
      return box
    }

    draw()
    return () => { gone = true; remove() }
  }, [units, base, overdue, router, t])

  // Its own layer, so the map's buttons never cover the menu or a form
  return <div ref={boxRef} role="region" aria-label={t('home.whereUnits')} className={`isolate z-0 w-full overflow-hidden rounded-control bg-fill ${className}`} />
}
