/** Grind directions use the same axes as the shared stick. Up is negative Z. */
export const tricks = ['Noseslide', '50-50', 'Boardslide', 'Tailslide', 'Nosegrind', '5-0'] as const
export type Trick = (typeof tricks)[number]
export type Stance = { trick: Trick; noseSide: 'Right' | 'Left' }
export type Direction = { x: number; z: number }

// One table drives the stick, replay, contact pose, and in-demo move list.
// Pivot is the deck-local Z of the support in metres (nose is negative).
export const moves = {
  '50-50': { across: false, z: 0, pivot: 0, pitch: 0, sway: 1 },
  Noseslide: { across: true, z: 0, pivot: -0.4, pitch: -0.206, sway: 1.55 },
  Boardslide: { across: true, z: -1, pivot: 0, pitch: 0, sway: 1.16 },
  Tailslide: { across: true, z: 1, pivot: 0.4, pitch: 0.206, sway: 1.55 },
  Nosegrind: { across: false, z: -1, pivot: -0.248, pitch: -0.2, sway: 1.34 },
  '5-0': { across: false, z: 1, pivot: 0.248, pitch: 0.2, sway: 1.34 },
} as const

export function directionFor({ trick, noseSide }: Stance): Direction {
  const { across, z } = moves[trick]
  return { x: across ? (noseSide === 'Left' ? -1 : 1) : 0, z }
}

export function trickFor({ x, z }: Direction, fallback: Stance['noseSide']): Stance {
  // Ignore small thumb drift. At full travel use eight equal sectors.
  const threshold = Math.max(0.35, Math.max(Math.abs(x), Math.abs(z)) * Math.tan(Math.PI / 8))
  const across = Math.abs(x) >= threshold
  const row = Math.abs(z) < threshold ? 0 : Math.sign(z)
  const trick = tricks.find((name) => moves[name].across === across && moves[name].z === row)!
  return { trick, noseSide: across ? (x < 0 ? 'Left' : 'Right') : fallback }
}

/** On a kick, balance lifts the unsupported end. On the centre, read the lean. */
export function liftSign({ trick, noseSide }: Stance) {
  const move = moves[trick]
  return move.across && move.pivot ? Math.sign(-move.pivot) * (noseSide === 'Right' ? 1 : -1) : 0
}
