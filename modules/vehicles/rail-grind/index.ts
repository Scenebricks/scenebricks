import { MathUtils, Vector3 } from 'three'
import type { createActiveRagdoll } from '../../physics/active-ragdoll'
import type { createSkateboard, SkateInput, Spawn } from '../skateboard'
import type { createRider } from '../skateboard/rider'
import { createProbe, hanger, inset, prepareRails, type Rail, type Track } from './rail'
import { createMagnet } from './magnet'
import { moves, tricks, trickFor, directionFor, type Direction, type Stance } from './tricks'

export type { Rail }
const choices = {
  trick: tricks,
  noseSide: ['Right', 'Left'],
  difficulty: ['Easy', 'Normal', 'Expert', 'Ridiculous'],
} as const
type Selection = { -readonly [K in keyof typeof choices]: (typeof choices)[K][number] }
export interface GrindSettings extends Selection {
  autoCatch: boolean
  magnet: number
  catchRadius: number
  drag: number
  assist: number
}
export const defaults: GrindSettings = {
  autoCatch: true,
  magnet: 0.8,
  trick: 'Noseslide',
  noseSide: 'Right',
  difficulty: 'Normal',
  catchRadius: 0.24,
  drag: 0.23,
  assist: 0.65,
}
/** Direction at press time is independent of the steering used for balance.
 * Grind on the rail queues a trick. Ollie always jumps along the rail. */
export interface GrindInput extends SkateInput {
  grind?: boolean
  grindX?: number
  grindZ?: number
  exitRail?: boolean
}
export interface GrindState extends Selection {
  phase: 'ride' | 'grind' | 'bail'
  railId: string | null
  targetRailId: string | null
  hopReady: boolean
  autoCatch: boolean
  armed: boolean
  queued: Stance | null
  combo: number
  comboDistance: number
  balance: number
  distance: number
  exit: 'end' | 'pop' | 'balance' | 'stall' | 'impact' | null
}
const dt = 1 / 120
const clamp = MathUtils.clamp
const bounds = { catchRadius: [0.06, 0.5], drag: [0, 4], assist: [0, 1], magnet: [0, 1] }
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
    queued: null,
    combo: 0,
    comboDistance: 0,
    phase: 'ride',
    railId: null,
    targetRailId: null,
    hopReady: false,
    balance: 0,
    distance: 0,
    exit: null,
  }
}

/**
 * Own the update loop for one board, its fall controller and its rider.
 * The host owns their lifetimes. Approach assistance adjusts flight velocity.
 */
export function createRailGrind(
  board: ReturnType<typeof createSkateboard>,
  fall: ReturnType<typeof createActiveRagdoll>,
  rider: ReturnType<typeof createRider>,
  rails: readonly Rail[],
  options: Partial<GrindSettings> = {},
) {
  if (
    !board.spin ||
    !board.air ||
    typeof board.releaseSupport !== 'function' ||
    !('railPivot' in board.state.motion)
  )
    throw Error(
      'Rail Grinding needs Skateboard with railPivot, aerial and spin support. Install all modules from the same Git revision.',
    )
  const tracks = prepareRails(rails)
  const probe = createProbe(tracks)
  const sample = board.state
  const magnet = createMagnet(tracks, sample, dt)
  let ollieFlight = false
  const { position, velocity, normal, motion } = sample
  const previous = new Vector3()
  const state = freshState(defaults)
  let settings = { ...defaults }
  let track: Track | undefined
  let skipped: string | null = null
  let bufferedGrind: Direction | undefined
  let bufferedExit = false
  let grindHeld = false
  let exitHeld = false
  let linking: string | null = null
  let selectionAxis = 0
  let selectionBrake = false
  let selecting = false
  let remainder = 0,
    direction = 1,
    along = 0,
    speed = 0,
    angular = 0,
    outside = 0,
    releaseTurn = 0,
    releasePivot = 0,
    releasePitch = 0,
    releaseHeading = 0,
    time = 0
  let holding = false,
    buffered = false,
    disposed = false

  function check() {
    if (disposed) throw Error('Rail grind disposed')
  }
  function clearTarget() {
    state.targetRailId = null
    magnet.reset()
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
    if (!settings.magnet || (!settings.autoCatch && !state.armed)) clearTarget()
    if (!track && !state.armed) selectStance()
  }
  // A live editor change should not teleport the active support across the rail.
  function selectStance() {
    state.armed = selecting = false
    state.queued = null
    selectionAxis = 0
    selectionBrake = false
    state.trick = settings.trick
    state.noseSide = settings.noseSide
  }
  function chooseInAir(choice?: Direction) {
    if (!choice) {
      selecting = false
      return
    }
    // Accept either button order. Centering the stick after a directional
    // press keeps the choice. A fresh neutral press switches back to 50-50.
    const stance = trickFor(choice, settings.noseSide)
    if (!selecting || refine(state, stance)) {
      Object.assign(state, stance)
      const { x, z } = directionFor(stance)
      selectionAxis = x
      selectionBrake = z > 0
    }
    state.armed = selecting = true
  }
  // Build a chord in either order. Releasing one axis of a diagonal
  // before the other must not downgrade it to a different trick.
  function refine(first: Stance, next: Stance) {
    const diagonal = ({ trick }: Stance) => moves[trick].across && !!moves[trick].z
    return next.trick !== '50-50' && (!diagonal(first) || diagonal(next))
  }
  function reset(spawn?: Spawn) {
    check()
    fall.reset(spawn)
    clearTarget()
    ollieFlight = false
    track = undefined
    skipped = null
    bufferedGrind = undefined
    selectionAxis = 0
    selecting = selectionBrake = bufferedExit = grindHeld = exitHeld = false
    linking = null
    buffered = holding = false
    remainder = time = angular = outside = releaseTurn = releasePivot = 0
    Object.assign(state, freshState(settings))
  }
  function leave(exit: GrindState['exit']) {
    clearTarget()
    ollieFlight = false
    if (track) {
      releaseTurn = motion.noseSlide
      releasePivot = motion.railPivot ?? 0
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
    releaseTurn = releasePivot = 0
  }
  function turn() {
    if (!moves[state.trick].across) return 0
    return state.noseSide === 'Right' ? 1 : -1
  }
  function contactTime() {
    return state.targetRailId
      ? magnet.remaining
      : probe.approach(position, velocity, settings.catchRadius, skipped, dt, linking)
  }
  function poseFlight() {
    if (state.phase !== 'ride' || sample.grounded || !sample.airTime) return
    // Unwind a pop, then set up the selected side again only when a catch
    // is predicted. Air styling never rotates the simulation trajectory.
    const spin = sample.air.active || sample.spin.active
    const from =
      releaseTurn || releasePivot ? 1 - MathUtils.smoothstep(sample.airTime, 0, spin ? 0.115 : 0.18) : 0
    const next = moves[state.trick]
    const to =
      (state.armed || state.autoCatch) && (next.across || next.pivot)
        ? 1 - MathUtils.smoothstep(contactTime(), 0, spin ? 0.14 : 0.24)
        : 0
    if (!from && !to) return
    const delta = releaseHeading - sample.heading
    rider.pose({
      ...sample,
      heading: sample.heading + from * Math.atan2(Math.sin(delta), Math.cos(delta)),
      motion: {
        ...motion,
        noseSlide: releaseTurn * from + turn() * to,
        railWeight: Math.min(1, from + to),
        railPivot: from ? releasePivot : next.pivot,
        nose: MathUtils.lerp(MathUtils.lerp(motion.nose, releasePitch, from), next.pitch, to),
      },
    })
  }
  function place(rail: Track) {
    const remaining = direction > 0 ? rail.length - along : along
    const range = speed * (hopImpulse() / 7 - dt)
    state.hopReady = remaining >= range + inset && speed >= 0.42
    position.copy(rail.start).addScaledVector(rail.axis, along).addScaledVector(rail.normal, -hanger)
    normal.copy(rail.normal)
    velocity.copy(rail.axis).multiplyScalar(direction * speed)
    sample.speed = Math.hypot(velocity.x, velocity.z)
    sample.heading = Math.atan2(velocity.x, -velocity.z)
    sample.airTime = 0
    const stance = turn()
    const move = moves[state.trick]
    sample.lean = stance ? 0 : state.balance
    motion.noseSlide = stance
    motion.railPivot = move.pivot
    motion.railWeight = move.pivot || stance ? 1 : 0
    motion.nose = move.pitch - state.balance * stance * (move.pivot ? 0.415 : 0.26)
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
  function hopImpulse() {
    return 3.15 + sample.charge * 1.65
  }
  function grind(rail: Track, input: GrindInput, choice: Direction | undefined, exit: boolean) {
    time += dt
    const steer = clamp(input.steer ?? 0, -1, 1)
    // A fresh press queues a switch without moving the contact point.
    // Don't treat a held button from the previous landing as a new press.
    if (choice && (!grindHeld || state.queued)) {
      const stance = trickFor(choice, settings.noseSide)
      if (!grindHeld || !state.queued || refine(state.queued, stance)) state.queued = stance
    }
    // Ignore a trick chord while the thumb is selecting, plus a short
    // window on landing. Opposite corrections are immediate.
    if (steer * selectionAxis < 0.2 || time > 0.22) selectionAxis = 0
    if (!input.brake || input.brake < 0.2 || time > 0.22) selectionBrake = false
    const queuing = state.queued && choice
    const correction = selectionAxis || queuing ? 0 : steer
    const brake = selectionBrake || queuing ? 0 : clamp(input.brake ?? 0, 0, 1)
    const { drag, difficulty } = settings
    const easy = difficulty === 'Easy'
    const mode = tuning[difficulty]
    const move = moves[state.trick]
    const assist = easy ? 1 : settings.assist * mode.support * (move.across ? 0.82 : 1)
    // Damped inverted pendulum. Steering applies torque, and assistance
    // adds a restoring force. The disturbance depends only on simulated time.
    const sway = (Math.sin(time * 3.1 + 0.4) * 0.86 + 0.32) * mode.sway * move.sway
    angular +=
      dt * ((5 - 8 * assist) * state.balance - (1.1 + 2.2 * assist) * angular + 8.7 * correction + sway)
    const cap = easy ? 0.68 : 1
    state.balance = clamp(state.balance + angular * dt, -cap, cap)
    if (Math.abs(state.balance) === cap && angular * state.balance > 0) angular = 0
    outside = Math.abs(state.balance) > mode.limit ? outside + dt : 0
    const pop = exit || (holding && !input.ollie)
    holding = !!input.ollie
    if (holding) sample.charge = Math.min(1, sample.charge + dt / 0.36)
    const acceleration = -14 * rail.axis.y * direction - drag - brake * 6.5
    const next = clamp(speed + acceleration * dt, easy ? 1.25 : 0, 17)
    const travel = (speed + next) * 0.5 * dt
    const remaining = direction > 0 ? rail.length - along : along
    const travelOnBar = Math.min(travel, remaining)
    speed = next
    state.distance += travelOnBar
    state.comboDistance += travelOnBar
    along += direction * travelOnBar
    place(rail)
    if (outside >= mode.grace) return bail('balance')
    if (pop) {
      const queued = state.queued
      // Vertical lift preserves the existing tangent velocity. The rail
      // grade cancels out of the arc, including on slow uphill combos.
      velocity.y += hopImpulse()
      if (exit) {
        const side = Math.abs(steer) > 0.08 ? Math.sign(steer) : -turn() || (state.balance < 0 ? -1 : 1)
        velocity.addScaledVector(rail.side, direction * side * 1.25)
      }
      leave('pop')
      linking = exit ? null : rail.id
      // Balance and trick directions must never push an ollie off the rail.
      if (!exit) {
        skipped = null
        if (queued) {
          chooseInAir(directionFor(queued))
          selecting = !!choice
        }
      }
      sample.heading = Math.atan2(velocity.x, -velocity.z)
    } else if (travel >= remaining) leave('end')
    else if (speed < 0.42) bail('stall')
  }
  function tick(input: GrindInput, choice: Direction | undefined, exit: boolean) {
    if (track) return grind(track, input, choice, exit)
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
      linking = null
      skipped = null
      return
    }
    if (sample.grounded) {
      clearTarget()
      ollieFlight = false
      linking = null
      // A quick two-button tap may have ended before the takeoff tick.
      if (input.ollie) chooseInAir(choice)
      else if (state.armed) selectStance()
      releaseTurn = releasePivot = 0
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
    if (wasGrounded) ollieFlight = sample.motion.phase === 'pop'
    if (skipped === null) chooseInAir(choice)
    if (!state.autoCatch && !state.armed) return
    const hit = probe.catchRail(
      previous,
      position,
      velocity,
      settings.catchRadius,
      skipped,
      linking,
      state.targetRailId,
    )
    if (!hit) {
      if (settings.magnet && !skipped && !linking && (ollieFlight || state.armed))
        state.targetRailId = magnet.steer(
          settings.magnet,
          settings.catchRadius,
          state.armed,
          ollieFlight,
        )
      if (sample.air.active || sample.spin.active) {
        const time = contactTime()
        if (Number.isFinite(time)) {
          board.air.anticipate(time)
          board.spin.anticipate(Math.max(0, time))
        }
      }
      return
    }
    const guided = state.targetRailId === hit.rail.id
    clearTarget()
    ollieFlight = false
    track = hit.rail
    direction = Math.sign(hit.speed)
    speed = Math.abs(hit.speed)
    along = hit.along
    holding = false
    time = outside = releaseTurn = releasePivot = 0
    const lateral = velocity.dot(track.side) * direction
    angular = (guided ? clamp(lateral, -1.25, 1.25) : lateral) * 0.38
    state.balance = ((direction * hit.offset) / settings.catchRadius) * 0.52
    if (!linking) {
      state.combo = 0
      state.comboDistance = 0
    }
    state.combo++
    linking = null
    state.distance = 0
    state.railId = track.id
    state.phase = 'grind'
    state.armed = selecting = false
    state.exit = null
    board.air.land()
    board.spin.land()
    sample.crouch = motion.bend
    motion.phase = 'ride'
    motion.nose = motion.tuck = motion.impact = 0
    place(track)
  }
  function advance(seconds: number, { flip, spin, ...input }: GrindInput = {}) {
    check()
    if (!Number.isFinite(seconds) || seconds < 0)
      throw RangeError('Expected nonnegative elapsed seconds')
    if (
      ![input.push ?? 0, input.brake ?? 0, input.steer ?? 0].every(Number.isFinite) ||
      [input.grindX, input.grindZ].some((v) => v !== undefined && !Number.isFinite(v)) ||
      [input.ollie, input.tuck, input.grind, input.exitRail].some(
        (v) => v !== undefined && typeof v !== 'boolean',
      )
    )
      throw TypeError('Invalid rail input')
    // The board clock pauses on the rail. Sample Spin and Flip once so a
    // quick tap survives until the next Ollie or Exit, even between ticks.
    if (spin !== undefined && state.phase !== 'bail') board.spin.select(spin)
    if (flip !== undefined && state.phase !== 'bail') board.air.select(flip)
    // Keep a tap that starts and ends between two 120 Hz steps.
    buffered ||= !!input.ollie
    bufferedExit ||= !!input.exitRail
    const choice = input.grind
      ? { x: clamp(input.grindX ?? input.steer ?? 0, -1, 1), z: clamp(input.grindZ ?? 0, -1, 1) }
      : undefined
    if (choice) bufferedGrind = choice
    remainder += Math.min(0.25, seconds)
    while (remainder + 1e-12 >= dt) {
      const active = bufferedGrind ?? choice
      const exit = bufferedExit || !!input.exitRail
      tick(buffered && !input.ollie ? { ...input, ollie: true } : input, active, exit && !exitHeld)
      grindHeld = !!active
      exitHeld = exit
      bufferedExit = false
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
