import { MathUtils, Vector3 } from 'three'
import type { createActiveRagdoll } from '../../physics/active-ragdoll'
import type { createSkateboard, SkateInput, Spawn } from '../skateboard'
import type { createRider } from '../skateboard/rider'
import { createProbe, hanger, prepareRails, type Rail, type Track } from './rail'

export type { Rail }
export const defaults = { catchRadius: 0.24, drag: 0.55, assist: 0.65 }
export type GrindSettings = typeof defaults
export interface GrindState {
  phase: 'ride' | 'grind' | 'bail'
  railId: string | null
  balance: number
  distance: number
  exit: 'end' | 'pop' | 'balance' | 'stall' | 'impact' | null
}
const dt = 1 / 120
const clamp = MathUtils.clamp
const bounds = { catchRadius: [0.06, 0.5], drag: [0, 4], assist: [0, 1] }

/**
 * Own the update loop for one board, its fall controller and its rider.
 * The host owns their lifetimes. Only the rail phase constrains the board.
 */
export function createRailGrind(
  board: ReturnType<typeof createSkateboard>,
  fall: ReturnType<typeof createActiveRagdoll>,
  rider: ReturnType<typeof createRider>,
  rails: readonly Rail[],
  options: Partial<GrindSettings> = {},
) {
  if (typeof board.releaseSupport !== 'function')
    throw Error(
      'Rail Grinding needs the skateboard with releaseSupport. Install all three modules from the same Git revision.',
    )
  const probe = createProbe(prepareRails(rails))
  const sample = board.state
  const { position, velocity, normal, motion } = sample
  const previous = new Vector3()
  const state: GrindState = { phase: 'ride', railId: null, balance: 0, distance: 0, exit: null }
  let settings = { ...defaults }
  let track: Track | undefined
  let skipped: string | null = null
  let remainder = 0,
    direction = 1,
    along = 0,
    speed = 0,
    angular = 0,
    time = 0
  let holding = false,
    buffered = false,
    disposed = false

  function check() {
    if (disposed) throw Error('Rail grind disposed')
  }
  function configure(patch: Partial<GrindSettings>) {
    check()
    for (const [key, value] of Object.entries(patch)) {
      if (!Object.hasOwn(bounds, key)) throw TypeError('Unknown rail setting: ' + key)
      const [min, max] = bounds[key as keyof GrindSettings]
      if (!Number.isFinite(value) || value < min || value > max)
        throw RangeError(key + ' must be between ' + min + ' and ' + max)
    }
    settings = { ...settings, ...patch }
  }
  function reset(spawn?: Spawn) {
    check()
    fall.reset(spawn)
    track = undefined
    skipped = null
    buffered = holding = false
    remainder = time = angular = 0
    Object.assign(state, { phase: 'ride', railId: null, balance: 0, distance: 0, exit: null })
  }
  function leave(exit: GrindState['exit']) {
    if (track) board.releaseSupport(exit === 'pop')
    skipped = state.railId
    state.exit = exit
    state.phase = 'ride'
    state.railId = null
    sample.charge = 0
    track = undefined
    holding = false
  }
  function bail(reason: 'impact' | 'stall' | 'balance') {
    // Carry the rail velocity into the dynamic release. Tip to the side
    // that lost balance so the legs and loose board clear the bar.
    if (track) velocity.addScaledVector(track.side, direction * (state.balance < 0 ? -2.4 : 2.4))
    leave(reason)
    state.phase = 'bail'
    fall.advance(dt, { fall: true })
  }
  function place(rail: Track) {
    position.copy(rail.start).addScaledVector(rail.axis, along).addScaledVector(rail.normal, -hanger)
    normal.copy(rail.normal)
    velocity.copy(rail.axis).multiplyScalar(direction * speed)
    sample.speed = Math.hypot(velocity.x, velocity.z)
    sample.heading = Math.atan2(velocity.x, -velocity.z)
    sample.airTime = 0
    sample.lean = state.balance
    // Keep the axle centres aligned while the legs compress on contact.
    const sink = Math.exp(-time * 8) * Math.sin(time * 16)
    const target = Math.min(
      1,
      0.43 +
        0.069 * Math.sin(4.5 * time) +
        sink * 0.48 +
        sample.charge * 0.48 +
        Math.abs(state.balance) * 0.1,
    )
    sample.crouch += (target - sample.crouch) * 0.15
    motion.bend = sample.crouch
    motion.spread = 1 + 0.14 * Math.sin(5 * time) - 0.34 * sample.charge
    rider.pose(sample)
  }
  function grind(rail: Track, input: SkateInput) {
    time += dt
    const steer = clamp(input.steer ?? 0, -1, 1)
    const brake = clamp(input.brake ?? 0, 0, 1)
    const { assist, drag } = settings
    // Damped inverted pendulum. Steering applies torque, and assistance
    // adds a restoring force. The disturbance depends only on simulated time.
    const sway = Math.sin(time * 3.1 + 0.4) * 0.86 + 0.32
    angular +=
      dt * ((5 - 8 * assist) * state.balance - (1.1 + 2.2 * assist) * angular + 8.7 * steer + sway)
    state.balance = clamp(state.balance + angular * dt, -1, 1)
    const pop = holding && !input.ollie
    holding = !!input.ollie
    if (holding) sample.charge = Math.min(1, sample.charge + dt / 0.36)
    const acceleration = -14 * rail.axis.y * direction - drag - brake * 6.5
    const next = clamp(speed + acceleration * dt, 0, 17)
    const travel = (speed + next) * 0.5 * dt
    const remaining = direction > 0 ? rail.length - along : along
    const move = Math.min(travel, remaining)
    speed = next
    state.distance += move
    along += direction * move
    place(rail)
    if (Math.abs(state.balance) >= 1) return bail('balance')
    if (pop) {
      velocity.addScaledVector(normal, 3.15 + sample.charge * 1.65)
      const side = Math.abs(steer) > 0.08 ? Math.sign(steer) : state.balance < 0 ? -1 : 1
      velocity.addScaledVector(rail.side, direction * side * 1.25)
      sample.heading = Math.atan2(velocity.x, -velocity.z)
      leave('pop')
    } else if (travel >= remaining) leave('end')
    else if (speed < 0.42) bail('stall')
  }
  function tick(input: SkateInput) {
    if (track) return grind(track, input)
    const wasGrounded = sample.grounded
    previous.copy(position)
    const active = fall.advance(dt, input)
    if (active.phase !== 'ride') {
      if (state.phase !== 'bail') leave('impact')
      state.phase = 'bail'
      return
    }
    if (state.phase === 'bail') {
      state.phase = 'ride'
      skipped = null
      return
    }
    if (sample.grounded) {
      if (wasGrounded && sample.speed >= 1.25) {
        const edge = probe.impact(previous, position)
        if (edge) {
          velocity.addScaledVector(edge.side, 2.4 * edge.sign - velocity.dot(edge.side))
          bail('impact')
        }
      }
      skipped = null
      return
    }
    const hit = probe.catchRail(previous, position, velocity, settings.catchRadius, skipped)
    if (!hit) return
    track = hit.rail
    direction = Math.sign(hit.speed)
    speed = Math.abs(hit.speed)
    along = hit.along
    holding = false
    time = 0
    angular = velocity.dot(track.side) * direction * 0.38
    state.balance = ((direction * hit.offset) / settings.catchRadius) * 0.52
    state.distance = 0
    state.railId = track.id
    state.phase = 'grind'
    state.exit = null
    sample.crouch = motion.bend
    motion.phase = 'ride'
    motion.nose = motion.tuck = motion.impact = 0
    place(track)
  }
  function advance(seconds: number, input: SkateInput = {}) {
    check()
    if (!Number.isFinite(seconds) || seconds < 0)
      throw RangeError('Expected nonnegative elapsed seconds')
    if (
      ![input.push ?? 0, input.brake ?? 0, input.steer ?? 0].every(Number.isFinite) ||
      [input.ollie, input.tuck].some((v) => v !== undefined && typeof v !== 'boolean')
    )
      throw TypeError('Invalid rail input')
    // Keep a tap that starts and ends between two 120 Hz steps.
    buffered ||= !!input.ollie
    remainder += Math.min(0.25, seconds)
    while (remainder + 1e-12 >= dt) {
      tick(buffered && !input.ollie ? { ...input, ollie: true } : input)
      buffered = false
      remainder -= dt
    }
    return state
  }
  configure(options)
  return {
    advance,
    configure,
    reset,
    state,
    dispose() {
      if (disposed) return
      if (track) leave(null)
      disposed = true
    },
  }
}
