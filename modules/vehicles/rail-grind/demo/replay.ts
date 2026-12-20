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
  let approachOnly = false
  let pendingChoice: number | undefined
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
  function next(choice?: number) {
    const { phase, exit, trick, difficulty, balance, autoCatch, noseSide } = grind.state
    const rollingOut = phase === 'ride' && (exit || tick > 285) && board.state.grounded
    // The preview rider counters drift with the same stick as a player.
    // Keep the original straight 50-50 take at default difficulty.
    const balanceRun = trick === 'Noseslide' || difficulty === 'Expert' || difficulty === 'Ridiculous'
    // Practice supplies only the takeoff. The player's selection wins even
    // during the assisted approach. The full preview plays the preset.
    const preset = trick === '50-50' ? 0 : noseSide === 'Right' ? 1 : -1
    const axis = approachOnly ? choice : autoCatch ? undefined : preset
    grind.advance(dt, {
      push: tick < 120 ? 1 : 0,
      ollie: tick >= 120 && tick < 176,
      brake: rollingOut ? 1 : 0,
      steer: phase === 'grind' && balanceRun ? -1.12 * balance : 0,
      grind: axis !== undefined,
      grindX: axis,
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
    start(practice = false) {
      reset()
      approachOnly = practice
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
    advance(elapsed: number, choice?: number) {
      pendingChoice ??= choice
      remainder += elapsed * 0.85
      while (remainder + 1e-12 >= dt && status === 'running') {
        next(pendingChoice ?? choice)
        pendingChoice = undefined
        remainder -= dt
      }
    },
  }
}
