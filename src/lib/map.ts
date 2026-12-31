import type * as Leaflet from 'leaflet'

/** The whole United States, for when there is nothing to look at yet. */
export const MAP_START = { center: [39.5, -98.35] as [number, number], zoom: 3 }

export function addStreets(L: typeof Leaflet, map: Leaflet.Map) {
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map)
}

/** A warehouse, for the yard on every map. */
export const YARD_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11"/><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z"/><path d="M6 13h12"/><path d="M6 17h12"/></svg>'

/** A round pin. Only pass text or an icon made here, never text people typed. */
export function pinIcon(L: typeof Leaflet, color: 'bg-ink' | 'bg-ok' | 'bg-alert' | 'bg-accent' | 'bg-muted', text: string) {
  return L.divIcon({
    className: '',
    html: `<span class="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white ${color} text-[15px] font-bold ${color === 'bg-accent' ? 'text-ink' : 'text-white'} shadow-md">${text}</span>`,
    iconSize: [36, 36],
  })
}

/** A round-ended pin with a name on it. Names are typed by people, so they go in as text, never HTML. */
export function nameIcon(L: typeof Leaflet, color: 'bg-ink' | 'bg-ok' | 'bg-alert' | 'bg-accent', name: string) {
  const pill = document.createElement('span')
  pill.className = `absolute flex h-9 -translate-x-1/2 -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-full border-2 border-white px-3 font-sans text-[14px] font-bold shadow-md ${color} ${color === 'bg-accent' ? 'text-ink' : 'text-white'}`
  pill.textContent = name
  return L.divIcon({ className: '', html: pill, iconSize: [0, 0] })
}
