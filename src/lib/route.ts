import type { Spot } from '@/lib/units'

export interface RouteStop extends Spot {
  id: string
  /** "Arrive by", in minutes after midnight. Null when any time is fine. */
  arriveBy: number | null
}

/** Roads are longer than a straight line, by about this much. */
const ROAD = 1.3
const MILES_PER_MINUTE = 0.5
const MINUTES_PER_STOP = 15
/** One minute late counts as much as this many minutes of driving. */
const LATE = 20
/** Up to this many stops, every possible order is compared. */
const EXACT = 12
const MAX_WORK_MS = 1500

/** About how far it is by road. */
export function miles(a: Spot, b: Spot): number {
  const rad = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2
  return 2 * 3958.8 * Math.asin(Math.min(1, Math.sqrt(h))) * ROAD
}

/** The whole trip: from the start, through every stop, to the end. */
export function routeMiles(start: Spot, stops: Spot[], end: Spot): number {
  return [...stops, end].reduce((sum, spot, i) => sum + miles(i === 0 ? start : stops[i - 1], spot), 0)
}

/** "07:30:00" is 450. */
export function minutesOf(time: string | null): number | null {
  if (!time) return null
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/**
 * The order with the least driving that still gets to each stop by its time.
 * leaveAt is in minutes after midnight.
 */
export function bestOrder<T extends RouteStop>(start: Spot, stops: T[], end: Spot, leaveAt: number): T[] {
  const n = stops.length
  if (n < 2) return [...stops]
  const spots: Spot[] = [...stops, start, end]
  const far = spots.map(a => spots.map(b => miles(a, b)))
  const timed = stops.some(stop => stop.arriveBy !== null)

  const cost = (order: number[]) => {
    let drive = 0
    let late = 0
    let at = n
    for (let i = 0; i < order.length; i++) {
      const next = order[i]
      drive += far[at][next]
      at = next
      const by = stops[next].arriveBy
      if (by !== null) late += Math.max(0, leaveAt + drive / MILES_PER_MINUTE + i * MINUTES_PER_STOP - by)
    }
    return (drive + far[at][n + 1]) / MILES_PER_MINUTE + late * LATE
  }

  let best: number[]
  if (!timed && n <= EXACT) {
    best = compareAll(far, n)
  } else {
    const giveUp = Date.now() + MAX_WORK_MS
    const byTime = stops.map((_, i) => i).sort((a, b) => (stops[a].arriveBy ?? 9999) - (stops[b].arriveBy ?? 9999))
    const firstTries = [insertCheapest(byTime, cost), byTime, ...byTime.map(first => nearestNext(far, n, first))]
    best = firstTries[0]
    let bestCost = Infinity
    for (const first of firstTries) {
      const order = improve(first, cost, giveUp)
      const total = cost(order)
      if (total < bestCost - 1e-9) [best, bestCost] = [order, total]
      if (Date.now() > giveUp) break
    }
  }

  // The same loop backwards is just as short, so begin with the closer end
  const reversed = [...best].reverse()
  const closer = far[n][reversed[0]] < far[n][best[0]]
  if (closer && cost(reversed) <= cost(best) + 1e-9) best = reversed
  return best.map(i => stops[i])
}

/** Compares every order, without repeating work: the best way to have visited each group of stops, ending at each one. */
function compareAll(far: number[][], n: number): number[] {
  const groups = 1 << n
  const total = new Float64Array(groups * n).fill(Infinity)
  const from = new Int8Array(groups * n).fill(-1)
  for (let i = 0; i < n; i++) total[(1 << i) * n + i] = far[n][i]
  for (let group = 1; group < groups; group++) {
    for (let last = 0; last < n; last++) {
      const so = total[group * n + last]
      if (so === Infinity) continue
      for (let next = 0; next < n; next++) {
        if (group & (1 << next)) continue
        const at = (group | (1 << next)) * n + next
        if (so + far[last][next] < total[at]) {
          total[at] = so + far[last][next]
          from[at] = last
        }
      }
    }
  }
  let group = groups - 1
  let last = 0
  for (let i = 1; i < n; i++) if (total[group * n + i] + far[i][n + 1] < total[group * n + last] + far[last][n + 1]) last = i
  const order: number[] = []
  while (last !== -1) {
    order.unshift(last)
    const before = from[group * n + last]
    group ^= 1 << last
    last = before
  }
  return order
}

/** Always drive to the closest stop that is left. */
function nearestNext(far: number[][], n: number, first: number): number[] {
  const order = [first]
  const left = new Set(Array.from({ length: n }, (_, i) => i))
  left.delete(first)
  while (left.size > 0) {
    const at = order[order.length - 1]
    let next = -1
    for (const i of left) if (next === -1 || far[at][i] < far[at][next]) next = i
    order.push(next)
    left.delete(next)
  }
  return order
}

/** Adds one stop at a time, wherever it costs the least. */
function insertCheapest(stops: number[], cost: (order: number[]) => number): number[] {
  let order: number[] = []
  for (const stop of stops) {
    let best: number[] = []
    let bestCost = Infinity
    for (let i = 0; i <= order.length; i++) {
      const trial = [...order.slice(0, i), stop, ...order.slice(i)]
      const total = cost(trial)
      if (total < bestCost) [best, bestCost] = [trial, total]
    }
    order = best
  }
  return order
}

/** Turns pieces of the route around, and moves pieces somewhere else, for as long as that helps. */
function improve(first: number[], cost: (order: number[]) => number, giveUp: number): number[] {
  let order = first
  let total = cost(order)
  const n = order.length
  const keep = (trial: number[]) => {
    const trialCost = cost(trial)
    if (trialCost >= total - 1e-9) return false
    ;[order, total] = [trial, trialCost]
    return true
  }
  for (let better = true; better; ) {
    better = false
    for (let i = 0; i < n; i++) {
      if (Date.now() > giveUp) return order
      for (let j = i + 1; j < n; j++) {
        if (keep([...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)])) better = true
      }
      for (let size = 1; size <= 3 && i + size <= n; size++) {
        for (let to = 0; to <= n - size; to++) {
          const piece = order.slice(i, i + size)
          const rest = [...order.slice(0, i), ...order.slice(i + size)]
          if (keep([...rest.slice(0, to), ...piece, ...rest.slice(to)])) better = true
          else if (size > 1 && keep([...rest.slice(0, to), ...piece.reverse(), ...rest.slice(to)])) better = true
        }
      }
    }
  }
  return order
}
