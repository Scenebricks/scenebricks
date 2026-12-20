/** SI units. Boxes use full dimensions, the actor's position is the sole of its feet. */
export type Vec = { x: number; y: number; z: number }
export type Box = { center: Vec; size: Vec; rotationX?: number; climbable?: boolean }
export type Level = { spawn: Vec; boxes: Box[]; water?: Box[]; anchors?: Vec[] }

export type Mode =
  'idle' | 'walk' | 'run' | 'sprint' | 'jump' | 'fall' | 'climb' | 'ledge' | 'swing' | 'swim' | 'dive'
export type State = {
  position: Vec
  velocity: Vec
  /** Yaw around +Y. A zero yaw looks down -Z. */
  facing: number
  grounded: boolean
  mode: Mode
  anchor?: Vec
  ropeLength: number
  time: number
}
export interface Input {
  /** Camera-relative x (right) and z (back), each in [-1, 1]. */
  x: number
  z: number
  yaw: number
  jump: boolean
  /** Optional one-sample aerial press. flipX captures left, neutral or right at press time. */
  flip?: boolean
  flipX?: -1 | 0 | 1
  /** Signed half-turn taps since the last sample, left negative and right positive.
   * Opposite taps cancel. A hold does not repeat. */
  spin?: -2 | -1 | 1 | 2
  /** Optional rail controls. Both axes preserve the direction of a short tap.
   * grindX is right and grindZ is back, with the same signs as movement. */
  grind?: boolean
  grindX?: number
  grindZ?: number
  exitRail?: boolean
  sprint: boolean
  walk: boolean
  climb: boolean
  grapple: boolean
  reel: number
  dive: boolean
}
export type ActorEvent =
  | { type: 'mode'; from: Mode; to: Mode }
  | { type: 'jump'; count: number }
  | { type: 'collision'; box: Box; normal: Vec }
  | { type: 'reset' | 'land' | 'attach' | 'release' | 'water-enter' | 'water-exit' | 'mantle' }

export interface Frame {
  readonly state: State
  readonly level: Level
  readonly dt: number
  readonly input: Input
  readonly pressedJump: boolean
  readonly gravity: number
  readonly jumpHeight: number
  /** Normalized world motion (magnitude <= 1) derived from the common input snapshot. */
  readonly wish: Vec
  readonly emit: (event: ActorEvent) => void
  readonly visible: (point: Vec) => boolean
}

/**
 * The controller owns the capsule. At most one traversal system writes its
 * velocity each tick. A jump policy only runs during ordinary locomotion.
 */
export interface Extension {
  id: string
  motion?: {
    priority: number
    wants: (frame: Frame) => boolean
    drive: (frame: Frame) => void
    exit?: (state: State, emit: Frame['emit']) => void
  }
  jumping?: {
    takeoff: (frame: Frame) => void
    airControl: number
  }
  reset: () => void
}

export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
export function finite(n: number, field: string) {
  if (!Number.isFinite(n)) throw new RangeError(field + ' must be finite')
  return n
}

export function parameters<T extends Record<string, number>>(
  base: T,
  patch: Partial<T>,
  ranges: Record<keyof T, readonly [number, number]>,
): T {
  for (const [key, value] of Object.entries(patch)) {
    if (!Object.hasOwn(ranges, key)) throw new Error('Unknown setting: ' + key)
    const [lo, hi] = ranges[key]
    if (typeof value !== 'number' || !Number.isFinite(value) || value < lo || value > hi) {
      throw new RangeError(key + ' must be between ' + lo + ' and ' + hi)
    }
  }
  return { ...base, ...patch }
}

export function createClock(hz = 120) {
  if (finite(hz, 'hz') < 1 || hz > 1000) throw new RangeError('hz must be 1–1000')
  const step = 1 / hz
  let remainder = 0
  return {
    step,
    reset() {
      remainder = 0
    },
    advance(seconds: number, tick: (dt: number) => void) {
      if (finite(seconds, 'seconds') < 0) throw new RangeError('Expected a non-negative frame time')
      remainder += Math.min(0.25, seconds)
      while (remainder + 1e-10 >= step) {
        remainder -= step
        tick(step)
      }
      return clamp(remainder / step, 0, 1)
    },
  }
}

/** Own child entities/resources and dispose in reverse order, even if one cleanup fails. */
export function createScope() {
  const owned = new Set<{ dispose(): void }>()
  let closed = false
  return {
    own<T extends { dispose(): void }>(entity: T): T {
      if (closed) throw new Error('Disposed scope')
      owned.add(entity)
      return entity
    },
    remove(entity: { dispose(): void }) {
      if (owned.delete(entity)) entity.dispose()
    },
    dispose() {
      if (closed) return
      closed = true
      const errors: unknown[] = []
      for (const entity of [...owned].reverse()) {
        try {
          if (owned.delete(entity)) entity.dispose()
        } catch (error) {
          errors.push(error)
        }
      }
      if (errors.length) throw new AggregateError(errors, 'Resource cleanup failed')
    },
  }
}
