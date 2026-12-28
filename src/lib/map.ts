import type * as Leaflet from 'leaflet'

/** The whole United States, for when there is nothing to look at yet. */
export const MAP_START = { center: [39.5, -98.35] as [number, number], zoom: 3 }

export function addStreets(L: typeof Leaflet, map: Leaflet.Map) {
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map)
}

/** A round pin. Only pass text or an icon made here, never text people typed. */
export function pinIcon(L: typeof Leaflet, color: 'bg-ink' | 'bg-ok' | 'bg-alert' | 'bg-muted', text: string) {
  return L.divIcon({
    className: '',
    html: `<span class="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white ${color} text-[15px] font-bold text-white shadow-md">${text}</span>`,
    iconSize: [36, 36],
  })
}
