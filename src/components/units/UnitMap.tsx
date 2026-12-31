'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type * as Leaflet from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useLanguage } from '@/context/LanguageContext'
import { MAP_START, YARD_ICON, addStreets, nameIcon, pinIcon } from '@/lib/map'
import { clockText, clockWord, worst, type ClockState, type Clocks } from '@/lib/service-clock'
import { UNIT_KINDS, kindLetter, type Unit } from '@/lib/units'

const pinColor: Record<ClockState, 'bg-ok' | 'bg-accent' | 'bg-alert'> = { good: 'bg-ok', soon: 'bg-accent', late: 'bg-alert' }

/** Zoomed out this far or farther, each city is one pin. Closer in, every place has its own. */
const CITY_ZOOM = 9
/** Cities closer than this many pixels share a pin, so names never cover each other. */
const TOO_CLOSE = 110
/** This close in, every place has its own pin. */
const APART_ZOOM = 18
/** Units listed when the mouse is on a shared pin. */
const HOVER_SHOWN = 6
/** Pixels the box with the details needs next to a pin. */
const HOVER_ROOM = 140

export interface UnitMapProps {
  /** Only units with a spot are drawn. */
  units: Unit[]
  /** Where unit pages live, such as /dashboard/units. */
  base: string
  /** Colors the pins: green is good, orange is due soon, red is late. */
  clocks?: Clocks
  /** Where the yard is, and how many units are in it. */
  yard?: { lat: number; lng: number; count: number } | null
  /** The city of each unit, by id. With two or more, zooming out shows cities. */
  cities?: Map<string, string>
  /** The city to look at. Null looks at everything. */
  city?: string | null
  /** They tapped a city's pin, or zoomed out of the one they were in (null). */
  onCity?: (city: string | null) => void
  /** On touch screens, one finger scrolls the page and two fingers move the map. */
  scrollPast?: boolean
  className?: string
}

/** One pin per place, with the letter of the kind of unit there. Hover or tap to see which. Starts with every unit in view. */
export function UnitMap({ units, base, clocks, yard, cities, city = null, onCity, scrollPast = false, className = 'h-[300px]' }: UnitMapProps) {
  const { t } = useLanguage()
  const router = useRouter()
  const boxRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState<{ L: typeof Leaflet; map: Leaflet.Map } | null>(null)
  /** What the map was last moved to, so new data alone does not move it. */
  const viewRef = useRef('')
  /** How close the picked city was shown. Null when none is. */
  const cityZoomRef = useRef<number | null>(null)
  /** The next change of city leaves the map where it is. */
  const stayRef = useRef(false)
  const onCityRef = useRef(onCity)
  useEffect(() => { onCityRef.current = onCity })

  useEffect(() => {
    let gone = false
    let remove = () => {}
    import('leaflet').then(({ default: L }) => {
      if (gone || !boxRef.current) return
      const map = L.map(boxRef.current, { scrollWheelZoom: false, dragging: !(scrollPast && window.matchMedia('(pointer: coarse)').matches) })
      map.setView(MAP_START.center, MAP_START.zoom)
      addStreets(L, map)
      remove = () => map.remove()
      viewRef.current = ''
      setReady({ L, map })
    })
    return () => { gone = true; setReady(null); remove() }
  }, [scrollPast])

  // The pins
  useEffect(() => {
    if (!ready) return
    const { L, map } = ready
    const onMap = units.filter(unit => unit.lat !== null && unit.lng !== null)
    const spotOf = (unit: Unit) => L.latLng(unit.lat!, unit.lng!)
    const colorOf = (here: Unit[]) => {
      const clock = clocks ? worst(here, clocks) : null
      return { clock, color: clock ? pinColor[clock.state] : 'bg-ink' as const }
    }

    /** A pin that shows its details while the mouse is on it. Touch screens have no hover: there a tap opens the same. */
    function put(layer: Leaflet.LayerGroup, at: Leaflet.LatLng, icon: Leaflet.DivIcon, name: string, about: HTMLElement) {
      const marker = L.marker(at, { icon })
      // Every time it is drawn, because hiding a pin and showing it again makes a new one
      marker.on('add', () => marker.getElement()?.setAttribute('aria-label', name)).addTo(layer)
      if (window.matchMedia('(hover: hover)').matches) {
        const box = L.tooltip({ opacity: 1 }).setContent(about)
        // Before it opens: pick the side with room, so the edge of the map never cuts it off
        marker.on('mouseover focus', () => {
          const { x, y } = map.latLngToContainerPoint(at)
          const [side, offset]: [Leaflet.Direction, [number, number]] = x < HOVER_ROOM ? ['right', [18, 0]]
            : x > map.getSize().x - HOVER_ROOM ? ['left', [-18, 0]]
            : y < HOVER_ROOM ? ['bottom', [0, 18]] : ['top', [0, -18]]
          Object.assign(box.options, { direction: side, offset })
        })
        marker.bindTooltip(box)
        // Never two boxes at once
        marker.on('tooltipopen', () => { if (marker.isPopupOpen()) marker.closeTooltip() }).on('popupopen', () => marker.closeTooltip())
      }
      return marker
    }

    /** Built from text, never HTML, because customers' names are typed by people. */
    function lines(all: [text: string | null | undefined, style: string][]): HTMLElement {
      const box = document.createElement('div')
      box.className = 'font-sans'
      for (const [text, style] of all) {
        if (!text) continue
        const p = document.createElement('p')
        p.className = `!m-0 break-words ${style}`
        p.textContent = text
        box.append(p)
      }
      return box
    }

    /** One unit in full. For more, a line each. */
    function details(here: Unit[]): HTMLElement {
      const due = (unit: Unit) => { const clock = clocks?.get(unit.id); return clock ? { text: clockText(clock, t), style: clock.state === 'late' ? 'text-alert' : 'text-ink' } : null }
      const [unit] = here
      const box = here.length === 1
        ? lines([[unit.number, 'text-base font-bold text-ink'], [[t(`unit.${unit.kind}`), unit.customer_name].filter(Boolean).join(' · '), 'text-sm text-ink'], [unit.address, 'text-sm text-muted'], [due(unit)?.text, `text-sm font-semibold ${due(unit)?.style}`]])
        : lines([
          ...here.slice(0, HOVER_SHOWN).map((one): [string, string] => [[one.number, one.customer_name, due(one)?.text].filter(Boolean).join(' · '), `text-sm font-semibold ${due(one)?.style ?? 'text-ink'}`]),
          [here.length > HOVER_SHOWN ? `+${here.length - HOVER_SHOWN}` : null, 'text-sm text-muted'],
        ])
      // Leaflet keeps the box on one line unless it has a width
      box.className = 'w-max max-w-60 whitespace-normal font-sans'
      return box
    }

    const yardLayer = L.layerGroup().addTo(map)
    if (yard) {
      const count = t('home.unitsInYard').replace('{count}', String(yard.count))
      const about = lines([[t('home.yard'), 'text-base font-bold text-ink'], [count, 'text-sm text-muted']])
      put(yardLayer, L.latLng(yard.lat, yard.lng), pinIcon(L, 'bg-ink', YARD_ICON), `${t('home.yard')} · ${count}`, about.cloneNode(true) as HTMLElement).bindPopup(about)
    }

    /** Each place has the letter of its unit. Places whose pins would cover each other share one until they zoom in. */
    function addPlaces(layer: Leaflet.LayerGroup, some: Unit[]) {
      const places = new Map<string, Unit[]>()
      for (const unit of some) {
        // About 10 yards, so units dropped together share a pin
        const key = `${unit.lat!.toFixed(4)},${unit.lng!.toFixed(4)}`
        places.set(key, [...(places.get(key) ?? []), unit])
      }
      const pinned: { places: number; units: Unit[] }[] = []
      for (const here of places.values()) {
        const point = map.latLngToLayerPoint(spotOf(here[0]))
        const near = map.getZoom() < APART_ZOOM && pinned.find(pin => {
          const other = map.latLngToLayerPoint(spotOf(pin.units[0]))
          return Math.abs(other.x - point.x) < 44 && Math.abs(other.y - point.y) < 36
        })
        if (near) { near.places++; near.units.push(...here) } else pinned.push({ places: 1, units: [...here] })
      }
      for (const pin of pinned) {
        const { clock, color } = colorOf(pin.units)
        const kinds = UNIT_KINDS.map(kind => ({ letter: kindLetter[kind], count: pin.units.filter(unit => unit.kind === kind).length })).filter(({ count }) => count > 0)
        const icon = pin.units.length === 1 ? pinIcon(L, color, kinds[0].letter) : nameIcon(L, color, kinds.map(({ letter, count }) => `${count} ${letter}`).join(' · '))
        const name = [pin.units.slice(0, HOVER_SHOWN).map(unit => unit.number).join(', '), pin.places === 1 && pin.units[0].customer_name, clock && t(clockWord[clock.state])].filter(Boolean).join(' · ')
        const marker = put(layer, spotOf(pin.units[0]), icon, name, details(pin.units))
        if (pin.places === 1) marker.bindPopup(popup(pin.units), { maxWidth: 240 })
        else marker.on('click', () => closeUp(map, L.latLngBounds(pin.units.map(spotOf)), map.getZoom() + 1, APART_ZOOM))
      }
    }

    const byCity = new Map<string, Unit[]>()
    for (const unit of onMap) {
      const name = cities?.get(unit.id)
      if (name) byCity.set(name, [...(byCity.get(name) ?? []), unit])
    }

    /** Nearby cities share a pin, named after the one with the most units. */
    function addCities(layer: Leaflet.LayerGroup) {
      const groups: { names: string[]; units: Unit[]; center: Leaflet.LatLng }[] = []
      for (const [name, there] of [...byCity].sort(([, a], [, b]) => b.length - a.length)) {
        const center = L.latLngBounds(there.map(spotOf)).getCenter()
        const point = map.latLngToLayerPoint(center)
        const near = groups.find(group => { const other = map.latLngToLayerPoint(group.center); return Math.abs(other.x - point.x) < TOO_CLOSE && Math.abs(other.y - point.y) < 40 })
        if (near) { near.names.push(name); near.units.push(...there) } else groups.push({ names: [name], units: [...there], center })
      }
      for (const group of groups) {
        const { clock, color } = colorOf(group.units)
        const label = group.names[0].split(', ')[0] + (group.names.length > 1 ? ` +${group.names.length - 1}` : '')
        const name = [group.names.join(' + '), String(group.units.length), clock && t(clockWord[clock.state])].filter(Boolean).join(' · ')
        put(layer, group.center, nameIcon(L, color, `${label} · ${group.units.length}`), name, details(group.units)).on('click', () => {
          if (group.names.length === 1 && onCityRef.current) onCityRef.current(group.names[0])
          else closeUp(map, L.latLngBounds(group.units.map(spotOf)), map.getZoom() + 1)
        })
      }
    }

    function popup(here: Unit[]): HTMLElement {
      const box = here.length === 1 ? details(here) : lines([[here[0].customer_name, 'text-base font-bold text-ink'], [here[0].address, 'text-sm text-muted']])
      box.classList.add('max-h-48', 'overflow-y-auto')
      for (const unit of here) {
        const clock = clocks?.get(unit.id)
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'mr-3 inline-flex min-h-9 items-center text-[15px] font-semibold text-ink underline underline-offset-4'
        button.textContent = here.length === 1 ? t('unit.openOne') : clock && clock.state !== 'good' ? `${unit.number} (${t(clockWord[clock.state])})` : unit.number
        button.onclick = () => router.push(`${base}/${unit.id}`)
        box.append(button)
      }
      return box
    }

    const pins = L.layerGroup().addTo(map)
    let drawn = ''
    function draw() {
      const asCities = byCity.size > 1 && map.getZoom() <= CITY_ZOOM
      // What shares a pin changes with every zoom
      const now = `${asCities} ${map.getZoom()}`
      if (now === drawn) return
      drawn = now
      pins.clearLayers()
      // This far out the yard would only cover the name of its city
      if (asCities) yardLayer.remove()
      else yardLayer.addTo(map)
      if (!asCities) return addPlaces(pins, onMap)
      addCities(pins)
      addPlaces(pins, onMap.filter(unit => !cities?.has(unit.id)))
    }
    function zoomed() {
      draw()
      if (cityZoomRef.current !== null && map.getZoom() <= cityZoomRef.current - 2) {
        // They zoomed out of the city themselves, so leave the map where they put it
        cityZoomRef.current = null
        stayRef.current = true
        onCityRef.current?.(null)
      }
    }
    draw()
    map.on('zoomend', zoomed)
    return () => { map.off('zoomend', zoomed); pins.remove(); yardLayer.remove() }
  }, [ready, units, base, clocks, yard, cities, router, t])

  // Where it looks: the picked city, or else everything
  useEffect(() => {
    if (!ready) return
    const { L, map } = ready
    const seen = units.filter(unit => unit.lat !== null && unit.lng !== null && (!city || cities?.get(unit.id) === city))
    const points = seen.map(unit => L.latLng(unit.lat!, unit.lng!))
    if (yard && !city) points.push(L.latLng(yard.lat, yard.lng))
    const view = `${city ?? ''}\n${points.map(point => `${point.lat},${point.lng}`).join(' ')}`
    if (view === viewRef.current) return
    viewRef.current = view
    const stay = stayRef.current
    stayRef.current = false
    if (stay && !city) return
    if (city && points.length > 0) {
      // Set first: moving the map tells the pins about the new zoom right away
      cityZoomRef.current = null
      closeUp(map, L.latLngBounds(points), CITY_ZOOM + 1)
      cityZoomRef.current = map.getZoom()
      return
    }
    cityZoomRef.current = null
    if (points.length > 0) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: seen.length > 0 ? 15 : 12, animate: false })
    else map.setView(MAP_START.center, MAP_START.zoom, { animate: false })
  }, [ready, units, yard, cities, city])

  // Its own layer, so the map's buttons never cover the menu or a form
  return <div ref={boxRef} role="region" aria-label={t('home.whereUnits')} className={`isolate z-0 w-full overflow-hidden rounded-control bg-fill ${className}`} />
}

/** Fits these in view, but never farther out or closer in than asked. */
function closeUp(map: Leaflet.Map, bounds: Leaflet.LatLngBounds, atLeast: number, atMost = 15) {
  const fits = map.getBoundsZoom(bounds, false, [80, 80] as unknown as Leaflet.Point)
  map.setView(bounds.getCenter(), Math.min(atMost, Math.max(atLeast, fits)), { animate: false })
}
