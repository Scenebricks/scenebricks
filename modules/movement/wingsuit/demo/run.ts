import { MathUtils, Vector3 } from 'three'
import type { Wingsuit, FlightInput } from '../index'
import { center, altitude, finish } from './course'

const dt = 1 / 120
export const gates = Array.from({ length: 10 }, (_, index) => {
  const d = 64 + 84 * index
  return { center: new Vector3(center(d), altitude(d), -d), radius: index === 0 ? 13 : 11 }
})
export type Run = ReturnType<typeof createRun>
/** The line follower only steers the same axes exposed to the player. */
export function createRun(pilot: Wingsuit) {
  const { state } = pilot
  const { position: p } = state
  const result = {
    phase: 'ready' as 'ready' | 'flight' | 'contact' | 'finish' | 'outside',
    replay: 'idle' as 'idle' | 'running' | 'done',
    next: 0,
    hits: 0,
    last: 0,
    stamp: -10,
    peak: 0,
  }
  const before = new Vector3()
  let remainder = 0
  function reset() {
    pilot.reset()
    Object.assign(result, {
      phase: 'ready',
      replay: 'idle',
      next: 0,
      hits: 0,
      stamp: -10,
      last: 0,
      peak: 0,
    })
    remainder = 0
  }
  function start(replay = false) {
    reset()
    pilot.advance(0, { launch: true })
    result.phase = 'flight'
    result.replay = replay ? 'running' : 'idle'
  }
  function guide() {
    const d = -p.z
    const dx = center(d + 38) - p.x,
      dy = altitude(d + 40) - p.y
    const desired = Math.atan2(dx, 38)
    const pitch = Math.atan2(dy, Math.hypot(dx, 40))
    const angle = Math.atan2(Math.sin(desired - state.heading), Math.cos(desired - state.heading))
    return { right: MathUtils.clamp(angle * 4.65, -1, 1), dive: (-Math.atan(1 / 3.3) - pitch) * 1.86 }
  }
  function step(input: FlightInput) {
    before.copy(p)
    pilot.advance(dt, result.replay === 'running' ? guide() : input)
    result.peak = Math.max(result.peak, state.speed, state.impactSpeed)
    const target = gates[result.next]
    if (target && before.z > target.center.z && p.z <= target.center.z) {
      const fraction = (before.z - target.center.z) / (before.z - p.z)
      const pass = before.lerp(p, fraction).distanceTo(target.center) <= target.radius
      result.last = pass ? 1 : -1
      result.stamp = state.time
      result.next++
      if (pass) result.hits++
    }
    if (state.phase === 'contact') result.phase = 'contact'
    else if (-p.z >= finish) result.phase = 'finish'
    else if (p.z > 140 || Math.abs(p.x - center(-p.z)) > 265) result.phase = 'outside'
    if (result.phase !== 'flight' && result.replay === 'running') result.replay = 'done'
  }
  function advance(seconds: number, input: FlightInput = {}) {
    if (result.phase !== 'flight') return
    if (input.dive || input.right || input.launch) result.replay = 'idle'
    remainder += Math.min(seconds, 0.25)
    while (remainder + 1e-10 >= dt && result.phase === 'flight') {
      step(input)
      remainder -= dt
    }
  }
  return { result, start, advance, reset }
}
