'use client'

import { useEffect, useRef, useState } from 'react'
import type { Map as LeafletMap, Marker } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapPin } from 'lucide-react'
import { useLanguage } from '@/context/LanguageContext'
import { smallButton } from '@/components/ui/buttons'
import { MAP_START, addStreets, pinIcon } from '@/lib/map'
import { currentSpot, type Spot } from '@/lib/units'

interface SpotPickerProps {
  spot: Spot | null
  onChange: (spot: Spot) => void
  /** Where the map opens when there is no spot yet. No pin goes there. */
  look?: { at: Spot; zoom: number }
  /** What to tap. The yard, unless it says otherwise. */
  hint?: string
}

/** A map to tap. Each tap moves the pin there and looks closer. */
export function SpotPicker({ spot, onChange, look, hint }: SpotPickerProps) {
  const { t } = useLanguage()
  const boxRef = useRef<HTMLDivElement>(null)
  const startRef = useRef(spot)
  const lookRef = useRef(look)
  const onChangeRef = useRef(onChange)
  const placeRef = useRef<(spot: Spot, zoom: number) => void>(() => {})
  const [finding, setFinding] = useState(false)
  const [notFound, setNotFound] = useState(false)
  useEffect(() => { onChangeRef.current = onChange })

  useEffect(() => {
    let gone = false
    let map: LeafletMap | null = null

    async function draw() {
      const L = (await import('leaflet')).default
      if (gone || !boxRef.current) return
      const drawn = L.map(boxRef.current, { scrollWheelZoom: false })
      map = drawn
      addStreets(L, drawn)
      let pin: Marker | null = null
      placeRef.current = (at, zoom) => {
        if (pin) pin.setLatLng(at)
        else pin = L.marker(at, { icon: pinIcon(L, 'bg-ok', '') }).addTo(drawn)
        // While the map is gliding it ignores the next move, so jump instead
        drawn.setView(at, zoom, { animate: false })
      }
      if (startRef.current) placeRef.current(startRef.current, 15)
      else if (lookRef.current) drawn.setView(lookRef.current.at, lookRef.current.zoom)
      else drawn.setView(MAP_START.center, MAP_START.zoom)
      drawn.on('click', e => {
        // The map repeats sideways, so a tap can land past the edge of the world
        const { lat, lng } = e.latlng.wrap()
        placeRef.current({ lat, lng }, Math.max(drawn.getZoom(), Math.min(drawn.getZoom() + 4, 17)))
        onChangeRef.current({ lat, lng })
      })
    }

    draw()
    return () => { gone = true; map?.remove() }
  }, [])

  async function useHere() {
    setFinding(true)
    setNotFound(false)
    const here = await currentSpot()
    setFinding(false)
    if (!here) return setNotFound(true)
    placeRef.current(here, 16)
    onChange(here)
  }

  return (
    <div className="space-y-2.5">
      <p className="text-[15px] text-muted">{hint ?? t('business.mapHint')}</p>
      <div ref={boxRef} role="region" aria-label={hint ? t('route.map') : t('business.yard')} className="isolate z-0 h-56 w-full overflow-hidden rounded-control bg-fill" />
      <button type="button" onClick={useHere} disabled={finding} className={smallButton}><MapPin size={18} aria-hidden /> {t(finding ? 'business.finding' : 'business.here')}</button>
      {notFound && <p role="alert" className="text-[15px] font-semibold text-alert">{t('business.notFound')}</p>}
    </div>
  )
}
