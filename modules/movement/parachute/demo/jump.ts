import { Vector3 } from 'three'
import { createParachute, type FloorAt, type ParachuteSettings, type ParachuteInput } from '../index'
import { scoreLanding } from '../landing'

export const target = new Vector3(22, 3, -266)
export const radius = 16
export const door = new Vector3(0, 561, 0)
export const exitVelocity = new Vector3(2.5, 1, -31)
const dt = 1 / 120
const level = (x: number, z: number) => Math.hypot(x - target.x, z - target.z)
export type Jump = ReturnType<typeof createJump>
type Settings = Partial<ParachuteSettings> & { slowMotion?: boolean; scoreLanding?: boolean }

/** Predict the pull for the straight route. Recalculate only when tuning changes.
 * Simulate with the same controller on the plane of the target. */
function findWindow(settings: Partial<ParachuteSettings>) {
  const trial = createParachute(() => target.y, undefined, settings)
  let low = target.y + 1,
    high = door.y
  let best = 0,
    error = Infinity
  for (let i = 0; i < 13; i++) {
    const h = (low + high) / 2
    trial.reset()
    const s = trial.jump(door, exitVelocity)
    while (s.phase === 'freefall' && s.position.y > h) trial.advance(dt)
    trial.deploy()
    while (s.phase === 'opening' || s.phase === 'canopy') {
      trial.advance(dt, { dive: s.phase === 'canopy' && s.clearance < 5 ? -1 : 0 })
      if (s.position.z < target.z - 20) break
    }
    if (s.position.z > target.z) low = h
    else high = h
    const miss = level(s.position.x, s.position.z)
    if (s.phase === 'landed' && miss < error) {
      best = h
      error = miss
    }
  }
  return best || 94
}

export function createJump(floor: FloorAt, settings: Settings = {}) {
  const chute = createParachute(floor, (x, z) => floor(x, z) > 0)
  const { state } = chute
  const demo = {
    replay: 'idle' as 'idle' | 'running' | 'done',
    slowMotion: true,
    scoreLanding: true,
    rate: 1,
    windowY: 94,
    deployedAt: 0,
  }
  let remainder = 0
  function configure({ slowMotion = true, scoreLanding = true, ...params }: Settings) {
    chute.configure(params)
    demo.windowY = findWindow(params)
    demo.slowMotion = slowMotion
    demo.scoreLanding = scoreLanding
  }
  function reset() {
    chute.reset()
    Object.assign(demo, { replay: 'idle', rate: 1, deployedAt: 0 })
    remainder = 0
  }
  function jump(replay = false) {
    reset()
    chute.jump(door, exitVelocity)
    if (replay) demo.replay = 'running'
  }
  function done() {
    return state.phase === 'crash' || state.phase === 'landed'
  }
  function deploy() {
    if (chute.deploy()) demo.deployedAt = state.position.y
  }
  function advance(seconds: number, axes: ParachuteInput & { open?: boolean } = {}) {
    if (state.phase === 'packed' || done()) return
    if (axes.open || axes.right || axes.dive) demo.replay = 'idle'
    if (axes.open) deploy()
    // Consume wall time in fixed increments so changing time scale doesn't skip pull cues.
    remainder += Math.min(0.25, seconds)
    while (!done()) {
      const guide = demo.replay === 'running'
      const margin = state.position.y - demo.windowY
      if (guide && state.phase === 'freefall' && margin <= 0) deploy()
      demo.rate =
        demo.slowMotion && !guide && state.phase === 'freefall' && margin < 55 && margin > -30 ? 0.35 : 1
      const interval = dt / demo.rate
      if (remainder + 1e-10 < interval) break
      remainder -= interval
      chute.advance(
        dt,
        guide ? { dive: state.phase === 'canopy' && state.clearance < 5 ? -1 : 0 } : axes,
      )
    }
    if (done()) {
      demo.rate = 1
      if (demo.replay === 'running') demo.replay = 'done'
    }
  }
  function score() {
    return demo.scoreLanding && state.phase === 'landed'
      ? scoreLanding(state.position, target, radius)
      : null
  }
  configure(settings)
  return { demo, state, configure, reset, jump, advance, score, done }
}
