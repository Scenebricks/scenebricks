import { clamp, parameters, type Extension, type Vec, type Box } from '../../../packages/core/index'

export const defaults = { swimSpeed: 4.5, buoyancy: 16, diveSpeed: 3 }

function contains({ center: c, size: s }: Box, p: Vec) {
  return (
    Math.abs(p.x - c.x) <= s.x / 2 &&
    Math.abs(p.z - c.z) <= s.z / 2 &&
    p.y + 0.55 < c.y + s.y / 2 &&
    p.y >= c.y - s.y / 2 - 0.001
  )
}

export function createSwimming(settings: Partial<typeof defaults> = {}): Extension {
  const config = parameters(defaults, settings, {
    swimSpeed: [1, 9],
    buoyancy: [4, 40],
    diveSpeed: [0.5, 6],
  })
  let pool: Box | undefined
  let active = false
  function reset() {
    active = false
    pool = undefined
  }
  return {
    id: 'swimming',
    reset,
    motion: {
      priority: 20,
      wants({ state, level }) {
        pool = level.water?.find((box) => contains(box, state.position))
        return !!pool
      },
      drive({ input, state, emit, dt, wish }) {
        const { velocity: v, position: p } = state
        const { center, size } = pool!
        const surface = center.y + size.y * 0.5
        const floor = center.y - size.y * 0.5
        if (!active) {
          active = true
          v.y *= 0.24
          emit({ type: 'water-enter' })
        }
        const drag = 1 - Math.exp(-dt * 5.8)
        v.x += (wish.x * config.swimSpeed - v.x) * drag
        v.z += (wish.z * config.swimSpeed - v.z) * drag
        if (input.dive) {
          v.y += (-config.diveSpeed - v.y) * drag
        } else {
          // Critically damped vertical motion converges to a stable waterline.
          const target = surface - (input.jump ? 0.86 : 1.26)
          const k = config.buoyancy * (input.jump ? 2 : 1)
          v.y += (k * (target - p.y) - 2 * Math.sqrt(k) * v.y) * dt
        }
        v.y = clamp(v.y, (floor - p.y) / dt, Math.max(0, (surface - 0.63 - p.y) / dt))
        state.mode = input.dive || surface - p.y > 1.7 ? 'dive' : 'swim'
        if (wish.x || wish.z) {
          const diff = Math.atan2(-wish.x, -wish.z) - state.facing
          state.facing += Math.atan2(Math.sin(diff), Math.cos(diff)) * drag
        }
      },
      exit(_, emit) {
        if (active) emit({ type: 'water-exit' })
        reset()
      },
    },
  }
}
