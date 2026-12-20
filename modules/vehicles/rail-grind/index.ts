import { MathUtils, Vector3 } from 'three'
import type { createActiveRagdoll } from '../../physics/active-ragdoll'
import type { createSkateboard, SkateInput, Spawn } from '../skateboard'
import type { createRider } from '../skateboard/rider'
import { createProbe, hanger, prepareRails, type Rail, type Track } from './rail'

export type { Rail }
const choices = {
  trick: ['Noseslide', '50-50'],
  noseSide: ['Right', 'Left'],
  difficulty: ['Easy', 'Normal', 'Expert', 'Ridiculous'],
} as const
type Selection = { -readonly [K in keyof typeof choices]: (typeof choices)[K][number] }
export interface GrindSettings extends Selection {
  autoCatch: boolean
  catchRadius: number
  drag: number
  assist: number
}
export const defaults: GrindSettings = {
  autoCatch: true,
  trick: 'Noseslide',
  noseSide: 'Right',
  difficulty: 'Normal',
  catchRadius: 0.24,
  drag: 0.55,
  assist: 0.65,
}
export const hopCharge = 0.5
/** In flight, Grind selects 50-50 or a sideways nose. A host can sample
 * the horizontal axis on press separately from its live steering axis. */
export interface GrindInput extends SkateInput {
  grind?: boolean
  grindX?: number
}
export interface GrindState extends Selection {
  phase: 'ride' | 'grind' | 'bail'
  railId: string | null
  hopReady: boolean
  autoCatch: boolean
  armed: boolean
  balance: number
  distance: number
  exit: 'end' | 'pop' | 'balance' | 'stall' | 'impact' | null
}
const dt = 1 / 120
const clamp = MathUtils.clamp
const bounds = { catchRadius: [0.06, 0.5], drag: [0, 4], assist: [0, 1] }
const tuning = {
  Easy: { support: 1, sway: 0.7, limit: 1, grace: Infinity },
  Normal: { support: 1, sway: 1, limit: 0.94, grace: 0.17 },
  Expert: { support: 0.56, sway: 1.46, limit: 0.84, grace: 0.09 },
  Ridiculous: { support: 0.35, sway: 1.68, limit: 0.79, grace: 0.06 },
}

function freshState({ trick, noseSide, difficulty, autoCatch }: GrindSettings): GrindState {
  return {
    trick,
    noseSide,
    difficulty,
    autoCatch,
    armed: false,
    phase: 'ride',
    railId: null,
    hopReady: false,
    balance: 0,
    distance: 0,
    exit: null,
  }
}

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
  if (typeof board.releaseSupport !== 'function' || !('noseSlide' in board.state.motion))
    throw Error(
      'Rail Grinding needs Skateboard with noseSlide support. Install all three modules from the same Git revision.',
    )
  const probe = createProbe(prepareRails(rails))
  const sample = board.state
  const { position, velocity, normal, motion } = sample
  const previous = new Vector3()
  const state = freshState(defaults)
  let settings = { ...defaults }
  let track: Track | undefined
  let skipped: string | null = null
  let bufferedGrind: number | undefined
  let selectionAxis = 0
  let selecting = false
  let remainder = 0,
    direction = 1,
    along = 0,
    speed = 0,
    angular = 0,
    outside = 0,
    releaseTurn = 0,
    releasePitch = 0,
    releaseHeading = 0,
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
      if (key === 'autoCatch') {
        if (typeof value !== 'boolean') throw TypeError('autoCatch must be a boolean')
        continue
      }
      if (Object.hasOwn(choices, key)) {
        const options: readonly string[] = choices[key as keyof Selection]
        if (typeof value !== 'string' || !options.includes(value))
          throw RangeError(key + ' must be one of ' + options.join(', '))
        continue
      }
      if (!Object.hasOwn(bounds, key)) throw TypeError('Unknown rail setting: ' + key)
      const [min, max] = bounds[key as keyof typeof bounds]
      if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
        throw RangeError(key + ' must be between ' + min + ' and ' + max)
    }
    settings = { ...settings, ...patch }
    state.difficulty = settings.difficulty
    state.autoCatch = settings.autoCatch
    if (!track && !state.armed) selectStance()
  }
  // A live editor change should not teleport the active support across the rail.
  function selectStance() {
    state.armed = selecting = false
    selectionAxis = 0
    state.trick = settings.trick
    state.noseSide = settings.noseSide
  }
  function chooseInAir(x: number | undefined) {
    if (x === undefined) {
      selecting = false
      return
    }
    // Accept either button order. Centering the stick after a directional
    // press keeps the choice. A fresh neutral press switches back to 50-50.
    if (Math.abs(x) >= 0.35) {
      selectionAxis = Math.sign(x)
      state.trick = 'Noseslide'
      state.noseSide = x < 0 ? 'Left' : 'Right'
    } else if (!selecting) {
      selectionAxis = 0
      state.trick = '50-50'
      state.noseSide = settings.noseSide
    }
    state.armed = selecting = true
  }
  function reset(spawn?: Spawn) {
    check()
    fall.reset(spawn)
    track = undefined
    skipped = null
    bufferedGrind = undefined
    selectionAxis = 0
    selecting = false
    buffered = holding = false
    remainder = time = angular = outside = releaseTurn = 0
    Object.assign(state, freshState(settings))
  }
  function leave(exit: GrindState['exit']) {
    if (track) {
      releaseTurn = motion.noseSlide
      releasePitch = motion.nose
      releaseHeading = sample.heading
      board.releaseSupport(exit === 'pop')
    }
    skipped = state.railId
    state.exit = exit
    state.phase = 'ride'
    state.railId = null
    state.hopReady = false
    sample.charge = 0
    track = undefined
    holding = false
    selectStance()
  }
  function bail(reason: 'impact' | 'stall' | 'balance') {
    // Carry the rail velocity into the dynamic release. Tip to the side
    // that lost balance so the legs and loose board clear the bar.
    if (track) velocity.addScaledVector(track.side, direction * (state.balance < 0 ? -2.4 : 2.4))
    // Seed the physical bodies from the last slide pose before releaseSupport
    // resets the deck for flight.
    fall.advance(dt, { fall: true })
    leave(reason)
    state.phase = 'bail'
    releaseTurn = 0
  }
  function turn() {
    if (state.trick === '50-50') return 0
    return state.noseSide === 'Right' ? 1 : -1
  }
  function poseFlight() {
    if (state.phase !== 'ride' || sample.grounded || !sample.airTime) return
    // Unwind a pop, then set up the selected side again only when a catch
    // is predicted. Air styling never rotates the simulation trajectory.
    const from = releaseTurn ? 1 - MathUtils.smoothstep(sample.airTime, 0, 0.22) : 0
    const next = state.armed || state.autoCatch ? turn() : 0
    const to = next
      ? 1 -
        MathUtils.smoothstep(
          probe.approach(position, velocity, settings.catchRadius, skipped, dt),
          0,
          0.28,
        )
      : 0
    if (!from && !to) return
    const delta = releaseHeading - sample.heading
    rider.pose({
      ...sample,
      heading: sample.heading + from * Math.atan2(Math.sin(delta), Math.cos(delta)),
      motion: {
        ...motion,
        noseSlide: releaseTurn * from + next * to,
        nose: MathUtils.lerp(MathUtils.lerp(motion.nose, releasePitch, from), -0.206, to),
      },
    })
  }
  function place(rail: Track) {
    position.copy(rail.start).addScaledVector(rail.axis, along).addScaledVector(rail.normal, -hanger)
    normal.copy(rail.normal)
    velocity.copy(rail.axis).multiplyScalar(direction * speed)
    sample.speed = Math.hypot(velocity.x, velocity.z)
    sample.heading = Math.atan2(velocity.x, -velocity.z)
    sample.airTime = 0
    const stance = turn()
    sample.lean = stance ? 0 : state.balance
    motion.noseSlide = stance
    motion.nose = stance ? -0.206 - 0.415 * state.balance * stance : 0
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
    if (stance) motion.spread += 0.12 - 0.17 * state.balance * stance
    rider.pose(sample)
  }
  function grind(rail: Track, input: SkateInput) {
    time += dt
    const steer = clamp(input.steer ?? 0, -1, 1)
    // Give the thumb time to center after choosing the nose side. A
    // countersteer in the other direction takes effect immediately.
    if (steer * selectionAxis < 0.2 || time > 0.22) selectionAxis = 0
    const correction = selectionAxis ? 0 : steer
    const brake = clamp(input.brake ?? 0, 0, 1)
    const { drag, difficulty } = settings
    const easy = difficulty === 'Easy'
    const mode = tuning[difficulty]
    const slide = state.trick === 'Noseslide'
    const assist = easy ? 1 : settings.assist * mode.support * (slide ? 0.82 : 1)
    // Damped inverted pendulum. Steering applies torque, and assistance
    // adds a restoring force. The disturbance depends only on simulated time.
    const sway = (Math.sin(time * 3.1 + 0.4) * 0.86 + 0.32) * mode.sway * (slide ? 1.55 : 1)
    angular +=
      dt * ((5 - 8 * assist) * state.balance - (1.1 + 2.2 * assist) * angular + 8.7 * correction + sway)
    const cap = easy ? 0.68 : 1
    state.balance = clamp(state.balance + angular * dt, -cap, cap)
    if (Math.abs(state.balance) === cap && angular * state.balance > 0) angular = 0
    outside = Math.abs(state.balance) > mode.limit ? outside + dt : 0
    const pop = holding && !input.ollie
    holding = !!input.ollie
    if (holding) sample.charge = Math.min(1, sample.charge + dt / 0.36)
    state.hopReady = sample.charge >= hopCharge && Math.abs(steer) < 0.2
    const acceleration = -14 * rail.axis.y * direction - drag - brake * 6.5
    const next = clamp(speed + acceleration * dt, easy ? 1.25 : 0, 17)
    const travel = (speed + next) * 0.5 * dt
    const remaining = direction > 0 ? rail.length - along : along
    const move = Math.min(travel, remaining)
    speed = next
    state.distance += move
    along += direction * move
    place(rail)
    if (outside >= mode.grace) return bail('balance')
    if (pop) {
      const reattach = state.hopReady
      velocity.addScaledVector(normal, 3.15 + sample.charge * 1.65)
      if (!reattach) {
        const side = Math.abs(steer) > 0.08 ? Math.sign(steer) : -turn() || (state.balance < 0 ? -1 : 1)
        velocity.addScaledVector(rail.side, direction * side * 1.25)
      }
      leave('pop')
      // Only a deliberate vertical hop can catch the same bar on descent.
      if (reattach) skipped = null
      sample.heading = Math.atan2(velocity.x, -velocity.z)
    } else if (travel >= remaining) leave('end')
    else if (speed < 0.42) bail('stall')
  }
  function tick(input: GrindInput) {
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
      if (state.armed) selectStance()
      releaseTurn = 0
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
    chooseInAir(bufferedGrind ?? (input.grind ? (input.grindX ?? input.steer ?? 0) : undefined))
    if (!state.autoCatch && !state.armed) return
    const hit = probe.catchRail(previous, position, velocity, settings.catchRadius, skipped)
    if (!hit) return
    track = hit.rail
    direction = Math.sign(hit.speed)
    speed = Math.abs(hit.speed)
    along = hit.along
    holding = false
    time = outside = releaseTurn = 0
    angular = velocity.dot(track.side) * direction * 0.38
    state.balance = ((direction * hit.offset) / settings.catchRadius) * 0.52
    state.distance = 0
    state.railId = track.id
    state.phase = 'grind'
    state.armed = selecting = false
    state.exit = null
    sample.crouch = motion.bend
    motion.phase = 'ride'
    motion.nose = motion.tuck = motion.impact = 0
    place(track)
  }
  function advance(seconds: number, input: GrindInput = {}) {
    check()
    if (!Number.isFinite(seconds) || seconds < 0)
      throw RangeError('Expected nonnegative elapsed seconds')
    if (
      ![input.push ?? 0, input.brake ?? 0, input.steer ?? 0].every(Number.isFinite) ||
      (input.grindX !== undefined && !Number.isFinite(input.grindX)) ||
      [input.ollie, input.tuck, input.grind].some((v) => v !== undefined && typeof v !== 'boolean')
    )
      throw TypeError('Invalid rail input')
    // Keep a tap that starts and ends between two 120 Hz steps.
    buffered ||= !!input.ollie
    if (input.grind) bufferedGrind = input.grindX ?? input.steer ?? 0
    remainder += Math.min(0.25, seconds)
    while (remainder + 1e-12 >= dt) {
      tick(buffered && !input.ollie ? { ...input, ollie: true } : input)
      buffered = false
      bufferedGrind = undefined
      remainder -= dt
    }
    poseFlight()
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
