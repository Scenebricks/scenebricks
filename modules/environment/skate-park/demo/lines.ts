import type { SkatePark } from '../index'
import type { GrindInput } from '../../../vehicles/rail-grind'
import { createGrindReplay, type Approach } from '../../../vehicles/rail-grind/demo/replay'
import type { Direction } from '../../../vehicles/rail-grind/tricks'

/** Practice drives the approach only. Preview drives a full sequence of
 * ordinary input frames. No path keyframes or forced contacts. */
export function parkReplay(park: SkatePark) {
  const { board, grind, state } = park.pack
  const pier = createGrindReplay(grind, board)
  const dt = 1 / 120
  let status: 'idle' | 'running' | 'done' = 'idle',
    tick = 0,
    remaining = 0,
    practice = false,
    spine = false
  let choice: Direction | undefined
  function stop() {
    pier.stop()
    status = 'idle'
    practice = false
    choice = undefined
  }
  function start(approach?: Approach, intent?: Direction) {
    stop()
    park.reset()
    if (park.line === 'Pier') return pier.start(approach, intent)
    spine = park.line === 'Bowl' && approach === 'side'
    if (spine) park.pack.reset({ x: 26, y: 0, z: 3, heading: 0 })
    practice = approach !== undefined
    tick = remaining = 0
    choice = intent
    status = 'running'
  }
  function step() {
    const t = tick++,
      line = park.line
    const rail = line === 'Twin curves' || line === 'Stairs'
    const input: GrindInput = {}
    if (rail) {
      input.push = t < 120 ? 1 : 0
      input.ollie = t >= 120 && t < 176
      if (t >= 176 && choice) {
        input.grind = true
        input.grindX = choice.x
        input.grindZ = choice.z
        choice = undefined
      } else if (!practice && t === 185 && !state.autoCatch) input.grind = true
      if (state.phase === 'grind') {
        input.steer = -state.balance * 1.4
        if (line === 'Twin curves' && !practice) {
          if (t === 330 || t === 472) {
            input.transfer = t === 330 ? 1 : -1
            input.flip = t === 330 ? 'Kickflip' : 'Heelflip'
            input.spin = t === 330 ? 180 : -360
            input.grind = true
            input.grindX = t === 330 ? 1 : 0
            input.grindZ = t === 330 ? -1 : 0
          }
          if (t === 920) input.exitRail = true
        }
      }
      if (t > 280 && board.state.grounded) input.brake = 1
    } else if (line === 'Halfpipe') {
      input.push = 1
      if (t === 45 || t === 390) {
        input.flip = t === 45 ? 'Kickflip' : 'Heelflip'
        input.spin = t === 45 ? 360 : -180
      }
    } else {
      const big = line === 'Big air'
      const end = big || spine ? 725 : 570
      input.push = t < end ? 1 : 0
      input.brake = t < end ? 0 : 1
      if (big && t === 300 && !practice) {
        if (!board.state.air.queued) input.flip = 'Kickflip'
        if (!board.state.spin.queued) input.spin = 360
      }
    }
    park.advance(dt, input)
    const stopped = t > 286 && board.state.grounded && board.state.speed < 0.01
    if (
      practice &&
      (state.phase !== 'ride' ||
        (t > 274 && board.state.grounded && rail) ||
        (!rail && t >= (spine ? 645 : line === 'Big air' ? 375 : 290)))
    )
      stop()
    else if (
      state.phase === 'bail' ||
      stopped ||
      t > 1350 ||
      (line === 'Halfpipe' && park.pipe.state.landings >= 2)
    )
      status = 'done'
  }
  return {
    stop,
    start,
    get status() {
      return park.line === 'Pier' ? pier.status : status
    },
    get practicing() {
      return park.line === 'Pier' ? pier.practicing : practice && status === 'running'
    },
    get time() {
      return park.line === 'Pier' ? pier.time : tick * dt
    },
    advance(elapsed: number, intent?: Direction) {
      if (park.line === 'Pier') return pier.advance(elapsed, intent)
      if (intent) choice = intent
      remaining += elapsed * 0.92
      while (remaining + 1e-12 >= dt && status === 'running') {
        step()
        remaining -= dt
      }
    },
    thumbnail() {
      if (park.line === 'Pier') return pier.thumbnail()
      start()
      while (tick < 405 && status === 'running') step()
    },
  }
}
