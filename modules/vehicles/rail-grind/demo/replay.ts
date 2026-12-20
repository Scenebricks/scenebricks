import { Vector3 } from 'three'
import type { createSkateboard } from '../../skateboard'
import type { createRailGrind, Rail } from '../index'

export const bar: Rail = {
  id: 'pier',
  start: new Vector3(0, 0.57, 11),
  end: new Vector3(0, 0.57, 1),
}
export const takeoff = 13.05
const spawn = { x: 0, y: 0, z: 17.5 }
const dt = 1 / 120

/** Drive ordinary inputs. A change to speed, friction or balance can change the outcome. */
export function createGrindReplay(
  grind: ReturnType<typeof createRailGrind>,
  board: ReturnType<typeof createSkateboard>,
) {
  let status: 'idle' | 'running' | 'done' = 'idle'
  let tick = 0,
    remainder = 0,
    stopped = 0
  function reset() {
    grind.reset(spawn)
    status = 'idle'
    tick = remainder = stopped = 0
  }
  function next() {
    const { phase, exit } = grind.state
    const rollingOut = phase === 'ride' && (exit || tick > 285) && board.state.grounded
    grind.advance(dt, {
      push: tick < 120 ? 1 : 0,
      ollie: tick >= 120 && tick < 176,
      brake: rollingOut ? 1 : 0,
    })
    tick++
    if (rollingOut && board.state.speed < 0.01) stopped++
    if (stopped > 20 || tick >= 1500) status = 'done'
  }
  return {
    reset,
    start() {
      reset()
      status = 'running'
    },
    stop() {
      status = 'idle'
    },
    thumbnail() {
      reset()
      while (tick < 421) next()
    },
    get status() {
      return status
    },
    get time() {
      return tick * dt
    },
    advance(elapsed: number) {
      remainder += elapsed * 0.85
      while (remainder + 1e-12 >= dt && status === 'running') {
        next()
        remainder -= dt
      }
    },
  }
}
