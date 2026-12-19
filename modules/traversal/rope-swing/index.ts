import {
  capsule,
  clamp,
  parameters,
  type Extension,
  type Frame,
  type Vec,
} from '../../../packages/core/index'

export const defaults = { ropeLength: 8, damping: 0.12, reelSpeed: 5, reach: 16 }
const height = capsule.height / 2

function choose({ state, level, input, visible }: Frame, reach: number) {
  const p = state.position
  let target: Vec | undefined
  let score = Infinity
  for (const a of level.anchors ?? []) {
    const dx = a.x - p.x,
      dy = a.y - p.y - height,
      dz = a.z - p.z
    const distance = Math.hypot(dx, dy, dz)
    const alignment = -(dx * Math.sin(input.yaw) + dz * Math.cos(input.yaw)) / (Math.hypot(dx, dz) || 1)
    if (distance > reach || dy < 1 || alignment < 0.36) continue
    const cost = distance + reach * (1 - alignment)
    if (cost < score && visible(a)) {
      target = a
      score = cost
    }
  }
  return target
}

export function createRopeSwing(settings: Partial<typeof defaults> = {}): Extension {
  const config = parameters(defaults, settings, {
    ropeLength: [2, 16],
    damping: [0, 2],
    reelSpeed: [0.5, 12],
    reach: [4, 32],
  })
  let target: Vec | undefined,
    desired = config.ropeLength
  function reset() {
    target = undefined
    desired = config.ropeLength
  }
  return {
    id: 'rope-swing',
    reset,
    motion: {
      priority: 10,
      wants(frame) {
        if (!frame.input.grapple) return false
        target ??= choose(frame, config.reach)
        return !!target
      },
      drive({ state, input, dt, gravity, wish, emit }) {
        const { position: p, velocity: v } = state
        const anchor = target!
        const x = p.x - anchor.x,
          y = p.y + height - anchor.y,
          z = p.z - anchor.z
        if (!state.anchor) {
          state.anchor = anchor
          state.ropeLength = Math.hypot(x, y, z)
          desired = Math.min(config.ropeLength, state.ropeLength)
          if (state.grounded) {
            // Push off with a short hop, even if the anchor is beyond a platform edge.
            v.y = Math.sqrt(2 * gravity * 0.7)
            const planar = Math.hypot(x, z) || 1
            v.x -= (x * 4) / planar
            v.z -= (z * 4) / planar
          }
          emit({ type: 'attach' })
        }
        state.mode = 'swing'
        const reel = config.reelSpeed * dt
        if (input.reel) desired = clamp(state.ropeLength - input.reel * reel, 1.5, config.reach)
        state.ropeLength += clamp(desired - state.ropeLength, -reel, reel)

        const decay = Math.exp(-config.damping * dt)
        v.x = v.x * decay + wish.x * dt * 7
        v.y = v.y * decay - gravity * dt
        v.z = v.z * decay + wish.z * dt * 7

        // Unilateral constraint: tension removes only excess radial motion.
        // A slack rope cannot push the character away from the anchor.
        const dx = x + v.x * dt,
          dy = y + v.y * dt,
          dz = z + v.z * dt
        const length = Math.hypot(dx, dy, dz)
        if (length > state.ropeLength) {
          const correction = (length - state.ropeLength) / (length * dt)
          v.x -= dx * correction
          v.y -= dy * correction
          v.z -= dz * correction
        }
        if (Math.hypot(v.x, v.z) > 0.2) state.facing = Math.atan2(-v.x, -v.z)
      },
      exit(state, emit) {
        state.anchor = undefined
        state.ropeLength = 0
        reset()
        emit({ type: 'release' })
      },
    },
  }
}
