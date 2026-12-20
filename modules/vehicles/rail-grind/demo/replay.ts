import { Vector3 } from 'three'
import type { createSkateboard } from '../../skateboard'
import type { createRailGrind, Rail } from '../index'
import { directionFor, type Direction } from '../tricks'

export const bar: Rail = {
  id: 'pier',
  start: new Vector3(0, 0.57, 11),
  end: new Vector3(0, 0.57, -7),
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
  let approachOnly = false
  let pendingChoice: Direction | undefined
  let tick = 0,
    remainder = 0,
    stopped = 0
  function reset() {
    grind.reset(spawn)
    status = 'idle'
    approachOnly = false
    pendingChoice = undefined
    tick = remainder = stopped = 0
  }
  function next(choice?: Direction) {
    const { phase, exit, balance, autoCatch } = grind.state
    const rollingOut = phase === 'ride' && (exit || tick > 285) && board.state.grounded
    // The preview rider counters drift with the same stick as a player.
    // Practice supplies only the takeoff. The player's selection wins even
    // during the assisted approach. The full preview plays the preset.
    const intent = approachOnly
      ? choice
      : !autoCatch && tick === 180
        ? directionFor(grind.state)
        : undefined
    grind.advance(dt, {
      push: tick < 120 ? 1 : 0,
      ollie: tick >= 120 && tick < 176,
      brake: rollingOut ? 1 : 0,
      steer: phase === 'grind' ? -1.12 * balance : 0,
      grind: intent !== undefined && tick >= 176,
      grindX: intent?.x,
      grindZ: intent?.z,
    })
    tick++
    // End the assisted run on the very first contact. No automatic
    // steering or braking runs after this point in practice.
    if (grind.state.phase === 'bail' || (approachOnly && (grind.state.phase === 'grind' || rollingOut)))
      status = 'idle'
    if (rollingOut && board.state.speed < 0.01) stopped++
    if (stopped > 20 || tick >= 1500) status = 'done'
  }
  return {
    reset,
    start(practice = false, choice?: Direction) {
      reset()
      approachOnly = practice
      pendingChoice = choice
      status = 'running'
    },
    stop() {
      status = 'idle'
      pendingChoice = undefined
    },
    thumbnail() {
      reset()
      while (tick < 421) next()
    },
    get status() {
      return status
    },
    get practicing() {
      return status === 'running' && approachOnly
    },
    get time() {
      return tick * dt
    },
    advance(elapsed: number, choice?: Direction) {
      if (choice) pendingChoice = choice
      remainder += elapsed * 0.85
      while (remainder + 1e-12 >= dt && status === 'running') {
        next(pendingChoice ?? choice)
        if (tick > 176) pendingChoice = undefined
        remainder -= dt
      }
    },
  }
}
