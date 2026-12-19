import { parameters, type Extension } from '../../../packages/core/index'

export const defaults = {
  jumpCount: 2,
  jumpHeight: 1.65,
  coyoteTime: 0.12,
  bufferTime: 0.14,
  airControl: 0.5,
}

export function createDoubleJump(settings: Partial<typeof defaults> = {}): Extension {
  const p = parameters(defaults, settings, {
    jumpCount: [1, 5],
    jumpHeight: [0.3, 5],
    coyoteTime: [0, 0.4],
    bufferTime: [0, 0.4],
    airControl: [0, 1],
  })
  if (!Number.isInteger(p.jumpCount)) throw new RangeError('jumpCount must be an integer')
  let lastGround = -Infinity,
    bufferedUntil = -Infinity,
    count = 0

  return {
    id: 'double-jump',
    reset() {
      lastGround = bufferedUntil = -Infinity
      count = 0
    },
    jumping: {
      airControl: p.airControl,
      takeoff({ state, pressedJump, jumpHeight, gravity, emit }) {
        if (state.grounded) {
          lastGround = state.time
          count = 0
        } else if (!count && state.time - lastGround > p.coyoteTime) count = 1
        if (pressedJump) bufferedUntil = state.time + p.bufferTime
        if (state.time > bufferedUntil || count >= p.jumpCount) return
        const height = count === 0 ? jumpHeight : p.jumpHeight
        state.velocity.y = Math.sqrt(2 * gravity * height)
        bufferedUntil = -Infinity
        emit({ type: 'jump', count: ++count })
      },
    },
  }
}
