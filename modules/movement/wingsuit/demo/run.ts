import { MathUtils, Vector3 } from 'three'
import type { Wingsuit, FlightInput, FloorAt } from '../index'
import { createParachute, harnessHeight } from '../parachute'
import { scoreLanding } from '../landing'
import { center, altitude, finish } from './course'

const dt = 1 / 120
const { clamp, smootherstep } = MathUtils
const lip = 7.95,
  approach = 0.92,
  takeoff = 11.5,
  lift = 3.6
export const bullseye = new Vector3(32, 2, -932),
  radius = 12
export const gates = Array.from({ length: 10 }, (_, index) => {
  const d = 64 + 84 * index
  return { center: new Vector3(center(d), altitude(d), -d), radius: index === 0 ? 13 : 11 }
})
type Phase = 'ready' | 'run' | 'leap' | 'flight' | 'opening' | 'canopy' | 'landed' | 'crash' | 'outside'
export type Run = ReturnType<typeof createRun>
function delta(to: number, from: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
}
export function createRun(pilot: Wingsuit, floor: FloorAt) {
  const { state } = pilot
  const { position: p } = state
  const chute = createParachute(floor, (x, z) => floor(x, z) > 0)
  const options = { autoDeploy: true, scoreLanding: true, ragdoll: true }
  const result = {
    phase: 'ready' as Phase,
    replay: 'idle' as 'idle' | 'running' | 'done',
    next: 0,
    hits: 0,
    last: 0,
    stamp: -10,
    peak: 0,
    time: 0,
    practice: false,
  }
  const deck = new Vector3(0, 304, 13)
  const before = new Vector3()
  let remainder = 0,
    pending = false
  function reset() {
    pilot.reset({
      position: new Vector3(0, 304, lip),
      speed: Math.hypot(takeoff, lift),
      pitch: Math.atan2(lift, takeoff),
    })
    chute.reset()
    deck.z = 13
    Object.assign(result, {
      phase: 'ready',
      replay: 'idle',
      next: 0,
      hits: 0,
      stamp: -10,
      last: 0,
      peak: 0,
      time: 0,
      practice: false,
    })
    remainder = 0
    pending = false
  }
  function start(replay = false, practice = false) {
    reset()
    result.practice = practice
    result.phase = practice ? 'opening' : 'run'
    if (practice) chute.open(new Vector3(32, 44, -finish), new Vector3(0, -7.6, -30))
    result.replay = replay ? 'running' : 'idle'
  }
  function onDeck() {
    return result.phase === 'ready' || result.phase === 'run'
  }
  function current() {
    const c = chute.state
    const under = c.phase !== 'packed'
    const s = under ? c : state
    const standing = onDeck()
    return {
      position: standing ? deck : s.position,
      velocity: s.velocity,
      impactVelocity: s.impactVelocity,
      speed: standing ? takeoff * smootherstep(result.time, 0.1, approach) : s.velocity.length(),
      distance: state.distance + c.distance,
      heading: s.heading,
      bank: s.bank,
      dive: s.dive,
      pitch: standing
        ? 0
        : under
          ? Math.atan2(s.velocity.y, Math.hypot(s.velocity.x, s.velocity.z))
          : state.pitch,
      clearance: standing ? 0 : s.clearance,
      canopy: c.inflation,
      under,
    }
  }
  function score() {
    return options.scoreLanding && result.phase === 'landed'
      ? scoreLanding(chute.state.position, bullseye, radius)
      : null
  }
  /** The line follower steers the same controls available to the player. */
  function guide() {
    const d = -p.z
    const dx = center(d + 38) - p.x,
      dy = altitude(d + 40) - p.y
    const desired = Math.atan2(dx, 38)
    const pitch = Math.atan2(dy, Math.hypot(dx, 40))
    return {
      right: clamp(delta(desired, state.heading) * 4.65, -1, 1),
      dive: (-Math.atan(1 / 3.3) - pitch) * 1.86,
    }
  }
  function approachTarget() {
    const { position, heading } = chute.state
    const x = bullseye.x - position.x,
      z = bullseye.z - position.z
    const height = position.y - bullseye.y - harnessHeight
    const distance = Math.hypot(x, z)
    const right = distance < 3 ? 0 : delta(Math.atan2(x, -z), heading) * 2
    return { right, dive: height < 4 ? -1 : clamp((height * 3.08 - distance - 1) / 9, 0, 1) }
  }
  function passGate() {
    const target = gates[result.next]
    if (target && before.z > target.center.z && p.z <= target.center.z) {
      const fraction = (before.z - target.center.z) / (before.z - p.z)
      const pass = before.lerp(p, fraction).distanceTo(target.center) <= target.radius
      result.last = pass ? 1 : -1
      result.stamp = result.time
      result.next++
      if (pass) result.hits++
    }
  }
  function step(input: FlightInput) {
    result.time += dt
    if (result.phase === 'run') {
      const progress = clamp((result.time - 0.04) / (approach - 0.04), 0, 1)
      deck.z = 13 - (13 - lip) * progress ** 2
      if (result.time >= approach) {
        pilot.advance(0, { launch: true })
        result.phase = 'leap'
      }
      return
    }
    const auto = result.replay === 'running'
    if (chute.state.phase !== 'packed') {
      const c = chute.advance(dt, auto ? approachTarget() : input)
      if (c.phase !== 'packed' && c.phase !== 'freefall') result.phase = c.phase
    } else {
      before.copy(p)
      pilot.advance(dt, auto ? guide() : input)
      result.peak = Math.max(result.peak, state.speed, state.impactSpeed)
      passGate()
      if (state.phase === 'contact') result.phase = 'crash'
      else if (state.time >= 1.35) {
        result.phase = 'flight'
        if (pending || ((options.autoDeploy || auto) && -p.z >= finish)) {
          chute.open(p, state.velocity)
          result.phase = 'opening'
        }
      }
    }
    const here = chute.state.phase === 'packed' ? p : chute.state.position
    if (!terminal() && (here.z > 140 || here.z < -1160 || Math.abs(here.x - center(-here.z)) > 265))
      result.phase = 'outside'
    if (terminal() && auto) result.replay = 'done'
  }
  function terminal() {
    return result.phase === 'landed' || result.phase === 'crash' || result.phase === 'outside'
  }
  function advance(seconds: number, input: FlightInput & { open?: boolean } = {}) {
    if (result.phase === 'ready' || terminal()) return
    if (input.dive || input.right || input.launch || input.open) result.replay = 'idle'
    if (input.open) pending = true
    remainder += Math.min(seconds, 0.25)
    while (remainder + 1e-10 >= dt && !terminal()) {
      step(input)
      remainder -= dt
    }
  }
  reset()
  return {
    result,
    start,
    advance,
    reset,
    options,
    current,
    score,
    terminal,
    onDeck,
    chute: chute.state,
    configureCanopy: chute.configure,
  }
}
