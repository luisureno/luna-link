import type { TruckState } from '@/lib/trucks'

export const fieldLabel = 'mb-1.5 block text-base font-semibold text-ink'
export const field = 'w-full min-h-12 rounded-control border border-[#D0D0CB] bg-white px-3.5 py-2.5 text-base text-ink focus:outline-none focus:ring-2 focus:ring-ink'
export const choice = 'flex min-h-12 cursor-pointer items-center rounded-control border-2 px-3.5 py-2 text-base font-semibold text-ink has-focus-visible:ring-2 has-focus-visible:ring-ink'
export const choiceOn = 'border-ink bg-fill'
export const choiceOff = 'border-line bg-white'
export const chip = 'inline-block shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold'

export const stateChip: Record<TruckState, string> = {
  ready: 'bg-ok text-white',
  problem: 'bg-next text-next-ink',
  noDrive: 'bg-alert text-white',
  inShop: 'bg-fill text-ink',
}
