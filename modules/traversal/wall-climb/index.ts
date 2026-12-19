import {
  capsule,
  clamp,
  parameters,
  type Extension,
  type Level,
  type Vec,
} from '../../../packages/core/index'

export const defaults = { climbSpeed: 3, sideSpeed: 2.7, reach: 0.24 }
type Face = {
  axis: 'x' | 'z'
  normal: number
  plane: number
  top: number
  base: number
  left: number
  right: number
}
const gap = (face: Face, p: Vec) => face.normal * (p[face.axis] - face.plane)
const contact = capsule.radius + capsule.skin + 0.025

function nearest(level: Level, p: Vec, reach: number) {
  let result: Face | undefined
  let distance = contact + reach
  for (const { center: c, size: s, climbable, rotationX } of level.boxes) {
    if (!climbable || rotationX) continue
    const top = c.y + s.y / 2,
      base = c.y - s.y / 2
    if (p.y >= top - 0.02 || p.y + 1.5 < base) continue
    for (const axis of ['x', 'z'] as const) {
      const side = axis === 'x' ? 'z' : 'x'
      if (Math.abs(p[side] - c[side]) > s[side] / 2 || s[side] < capsule.radius * 2) continue
      const normal = Math.sign(p[axis] - c[axis])
      const plane = c[axis] + (normal * s[axis]) / 2
      const d = normal * (p[axis] - plane)
      if (d < capsule.radius - 0.04 || d > distance) continue
      result = {
        axis,
        normal,
        plane,
        base,
        top,
        left: c[side] - s[side] / 2 + 0.13,
        right: c[side] + s[side] / 2 - 0.13,
      }
      distance = d
    }
  }
  return result
}
export function createWallClimb(settings: Partial<typeof defaults> = {}): Extension {
  const config = parameters(defaults, settings, {
    climbSpeed: [0.5, 7],
    sideSpeed: [0.5, 6],
    reach: [0.05, 0.65],
  })
  let face: Face | undefined
  let mantleStarted: number | undefined
  function clear() {
    face = undefined
    mantleStarted = undefined
  }

  return {
    id: 'wall-climb',
    reset: clear,
    motion: {
      priority: 30,
      wants({ input, state, level }) {
        // A blocked landing must hand control back even if the capsule cannot
        // reach the target. A clear 0.72 m pull-up takes at most 0.36 seconds.
        if (mantleStarted !== undefined && face)
          return gap(face, state.position) > -contact && state.time - mantleStarted < 0.55
        if (!input.climb) return false
        face ??= nearest(level, state.position, config.reach)
        if (!face) return false
        if (state.position.y + 1.5 < face.base || (input.z > 0 && state.grounded)) {
          clear()
          return false
        }
        return true
      },
      drive({ state, input, dt, emit }) {
        const { position: p, velocity: v } = state
        const f = face!
        const side = f.axis === 'x' ? 'z' : 'x'
        const distance = gap(f, p)
        const remaining = f.top + 0.055 - p.y
        state.facing = f.axis === 'x' ? (f.normal * Math.PI) / 2 : f.normal > 0 ? 0 : Math.PI
        state.mode = remaining < 1.18 ? 'ledge' : 'climb'
        if (mantleStarted === undefined && remaining < 0.004 && input.z < 0) {
          mantleStarted = state.time
          emit({ type: 'mantle' })
        }
        if (mantleStarted !== undefined) {
          v[side] = 0
          v.y = 0
          v[f.axis] = -f.normal * clamp(config.climbSpeed, 2, 5)
          return
        }
        // Resolve vertical and lateral motion in wall space. The controller
        // sweeps these velocities rather than teleporting through the lip.
        const sign = f.axis === 'x' ? -f.normal : f.normal
        const next = clamp(p[side] + input.x * config.sideSpeed * sign * dt, f.left, f.right)
        v[side] = (next - p[side]) / dt
        v[f.axis] = f.normal * clamp((contact - distance) * 18, -3, 3)
        v.y = Math.min(-input.z * config.climbSpeed, remaining / dt)
      },
      exit(state) {
        state.velocity.y = Math.min(0, state.velocity.y)
        clear()
      },
    },
  }
}
