import type { createSkateboard } from '../index'

const step = 1 / 120
const rate = 0.6
const stroke = 58
const load = 132
const pop = load + 72

/** Drive the normal board on the park's flat approach. No poses or trajectory are baked in. */
export function createOllieReplay(board: ReturnType<typeof createSkateboard>) {
  let status: 'idle' | 'running' | 'done' = 'idle'
  let remainder = 0,
    tick = 0,
    recovery = 0,
    stopped = 0
  let pushes = 2
  return {
    get status() {
      return status
    },
    start() {
      board.reset({ x: 0, y: 0, z: 11.5 })
      status = 'running'
      remainder = tick = recovery = stopped = 0
      pushes = 2
    },
    stop() {
      status = 'idle'
    },
    advance(dt: number) {
      if (status !== 'running') return
      remainder += dt * rate
      while (remainder + 1e-12 >= step) {
        // One stronger push can be enough. Leave room to brake before the ramp.
        if (tick === stroke && board.state.speed > 2.5) pushes = 1
        const state = board.advance(step, {
          push: tick < pushes * stroke ? 1 : 0,
          ollie: tick >= load && tick < pop,
          brake: recovery >= 48 ? 1 : 0,
        })
        // Follow the actual landing, even with a different launch speed.
        if (tick >= pop && state.grounded) {
          recovery++
          if (state.speed === 0) stopped++
        }
        tick++
        remainder -= step
        if (stopped >= 24) {
          status = 'done'
          return
        }
      }
    },
  }
}
