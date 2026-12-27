'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import 'leaflet/dist/leaflet.css'
import { useLanguage } from '@/context/LanguageContext'
import { MAP_START, addStreets, pinIcon } from '@/lib/map'
import type { Unit } from '@/lib/units'

interface UnitMapProps {
  /** Only units with a spot are drawn. */
  units: Unit[]
  /** Where unit pages live, such as /dashboard/units. */
  base: string
  /** Ids of units whose service is late. Their pins are red. */
  overdue?: Set<string>
  /** Where the yard is, and how many units are in it. */
  yard?: { lat: number; lng: number; count: number } | null
  /** On touch screens, one finger scrolls the page and two fingers move the map. */
  scrollPast?: boolean
  className?: string
}

/** One pin per place, with how many units are there. Tap a pin to see which ones. */
export function UnitMap({ units, base, overdue, yard, scrollPast = false, className = 'h-[300px]' }: UnitMapProps) {
  const { t } = useLanguage()
  const router = useRouter()
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let gone = false
    let remove = () => {}

    async function draw() {
      const L = (await import('leaflet')).default
      if (gone || !boxRef.current) return
      const map = L.map(boxRef.current, { scrollWheelZoom: false, dragging: !(scrollPast && window.matchMedia('(pointer: coarse)').matches) })
      remove = () => map.remove()
      addStreets(L, map)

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
        const icon = pinIcon(L, late ? 'bg-alert' : 'bg-ink', String(here.length))
        L.marker(point, { icon, title: here[0].customer_name ?? '', alt: here[0].customer_name ?? '' }).addTo(map).bindPopup(popup(here), { maxWidth: 240 })
        return point
      })
      const hasUnits = points.length > 0
      if (yard) {
        const point = L.latLng(yard.lat, yard.lng)
        L.marker(point, { icon: pinIcon(L, 'bg-ok', String(yard.count)), title: t('home.yard'), alt: t('home.yard') }).addTo(map).bindPopup(t('home.yard'))
        points.push(point)
      }
      if (points.length > 0) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: hasUnits ? 15 : 12 })
      else map.setView(MAP_START.center, MAP_START.zoom)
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
  }, [units, base, overdue, yard, scrollPast, router, t])

  // Its own layer, so the map's buttons never cover the menu or a form
  return <div ref={boxRef} role="region" aria-label={t('home.whereUnits')} className={`isolate z-0 w-full overflow-hidden rounded-control bg-fill ${className}`} />
}
