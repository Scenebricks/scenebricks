import { MathUtils } from 'three'
import type { createSkateboard, SkateInput } from '../skateboard'
import { createProfile, type PipeDimensions } from './profile'

export { createProfile, type PipeDimensions, type PipeProfile } from './profile'

export const defaults = { pump: 9.5, speedLimit: 15.1, pop: 1.8, friction: 0.16 }
export type PipeSettings = typeof defaults
const limits = { pump: [0, 12], speedLimit: [8, 18], pop: [0, 3], friction: [0, 1] }
const dt = 1 / 120
const gravity = 14
const { clamp, smoothstep } = MathUtils
type Board = ReturnType<typeof createSkateboard>
export type Halfpipe = ReturnType<typeof createHalfpipe>

/** A finite, fixed-step support for a borrowed skateboard. Use this controller
 * exclusively until exit, then return control to the street on the next frame. */
export function createHalfpipe(
  board: Board,
  dimensions: Partial<PipeDimensions> = {},
  options: Partial<PipeSettings> = {},
) {
  const profile = createProfile(dimensions)
  const { half, edge, width, sample } = profile
  const b = board.state
  const { position, normal, velocity, motion } = b
  const state = {
    phase: 'exit' as 'ride' | 'air' | 'exit',
    distance: 0,
    axialSpeed: 0,
    lateralSpeed: 0,
    wall: 0,
    launches: 0,
    landings: 0,
    height: 0,
    bestAir: 0,
    boost: false,
  }
  let config = { ...defaults }
  let disposed = false,
    held = false
  let remainder = 0,
    flightTime = 0,
    lift = 0,
    landing = Infinity
  let trickTime = 0,
    direction = -1,
    facing = -1
  function check() {
    if (disposed) throw Error('Halfpipe disposed')
  }
  function configure(patch: Partial<PipeSettings>) {
    check()
    for (const [key, value] of Object.entries(patch)) {
      if (!Object.hasOwn(limits, key)) throw RangeError('Unknown halfpipe setting ' + key)
      const [min, max] = limits[key as keyof PipeSettings]
      if (!Number.isFinite(value) || value < min || value > max) throw RangeError('Invalid ' + key)
    }
    config = { ...config, ...patch }
  }
  function canEnter() {
    return (
      !disposed &&
      state.phase === 'exit' &&
      b.grounded &&
      Math.abs(position.y - profile.y) < 0.12 &&
      Math.abs(position.z - profile.z) <= half &&
      Math.abs(position.x - profile.x) < width / 2
    )
  }
  function begin(s: number, axial: number, lateral: number) {
    remainder = lift = flightTime = trickTime = 0
    landing = Infinity
    held = state.boost = false
    state.phase = 'ride'
    state.launches = state.landings = state.bestAir = state.height = 0
    state.distance = s
    state.axialSpeed = axial
    state.lateralSpeed = lateral
    direction = Math.sign(axial) || -1
    facing = direction
    b.heading = axial || lateral ? Math.atan2(lateral, -axial) : 0
    // Clear a street push or rail pose without resetting the stance or
    // consuming any trick queued on the way into the flat.
    motion.weight = motion.sweep = motion.heel = motion.reach = motion.noseSlide = motion.revert = 0
    motion.planted = false
    motion.railPivot = motion.railWeight = undefined
    b.charge = b.pushPhase = b.airTime = b.lean = b.crouch = 0
    pose()
  }
  function enter() {
    check()
    if (!canEnter()) return false
    const flip = b.air.queued,
      spin = b.spin.queued
    board.releaseSupport()
    if (flip) board.air.select(flip)
    if (spin) board.spin.select(spin)
    begin(position.z - profile.z, velocity.z, velocity.x)
    return true
  }
  function reset(speed = 14.8) {
    check()
    if (!Number.isFinite(speed) || Math.abs(speed) > 24) throw RangeError('Expected speed in ±24 m/s')
    board.reset(profile)
    begin(0, -speed, 0)
  }
  function release() {
    check()
    if (state.phase !== 'exit') {
      board.releaseSupport()
      state.phase = 'exit'
    }
  }

  function pose() {
    const support = sample(state.distance)
    const air = state.phase === 'air'
    const t = air ? b.airTime / flightTime : 0
    const level = air ? smoothstep(Math.min(t, 1 - t), 0, 0.34) : 0
    state.wall = Math.abs(state.distance) > half ? Math.sign(state.distance) : 0
    // The rider unweights the board over the coping. Rotate the visible rig
    // to level at the apex, then align with the same wall before contact.
    const pitch = support.pitch * (1 - level)
    normal.set(0, Math.cos(pitch), -Math.sin(pitch))
    position.z = profile.z + support.z
    position.y = profile.y + support.y + state.height
    velocity.set(
      state.lateralSpeed,
      air ? lift - gravity * b.airTime : state.axialSpeed * Math.sin(pitch),
      air ? 0 : state.axialSpeed * Math.cos(pitch),
    )
    b.speed = velocity.length()
    b.grounded = !air
    // Stay fakie on the return instead of snapping the rig 180° at zero speed.
    const carve = Math.atan2(state.lateralSpeed, Math.max(2, Math.abs(state.axialSpeed)))
    const yaw = (facing > 0 ? Math.PI : 0) - direction * carve * (1 - level)
    const delta = yaw - b.heading
    b.heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 13))
    b.crouch = air ? 0.24 + 0.5 * level : 0.25 + 0.24 * Math.sin(2 * pitch) ** 2
    motion.impact = landing < 0.32 ? Math.sin((landing * Math.PI) / 0.32) ** 2 : 0
    motion.bend = b.crouch + 0.28 * motion.impact
    motion.tuck = level
    motion.nose = 0
    motion.spread = air ? 0.8 : 0.38 + 0.25 * Math.abs(Math.sin(pitch))
    motion.phase = air
      ? t < 0.25
        ? 'pop'
        : t < 0.62
          ? 'float'
          : 'descend'
      : landing < 0.32
        ? 'land'
        : 'ride'
  }

  function fly(seconds: number) {
    b.airTime += seconds
    state.axialSpeed = state.wall * (lift - gravity * b.airTime)
    const t = Math.min(b.airTime / flightTime, 1)
    state.height = Math.max(0, b.airTime * (lift - 0.5 * gravity * b.airTime))
    state.bestAir = Math.max(state.bestAir, state.height)
    // A long vert jump gives the player more time to flick. Slow the two
    // ordinary trick clocks together and keep the last 8% for catching.
    const target = Math.min(flightTime, 0.62) * Math.min(t / 0.92, 1)
    while (trickTime + dt <= target + 1e-10) {
      board.spin.advance(dt)
      board.air.step()
      trickTime += dt
    }
    if (t < 1) return
    board.air.land()
    board.spin.land()
    direction = -state.wall
    state.landings++
    state.phase = 'ride'
    // Re-enter with the speed at lip height. Integrate the fraction of a
    // tick after contact on the vertical wall rather than sinking into it.
    const excess = b.airTime - flightTime
    state.axialSpeed = direction * (lift + gravity * excess)
    state.distance += direction * excess * (lift + 0.5 * gravity * excess)
    landing = state.height = b.airTime = 0
  }
  function ride(push: number, brake: number) {
    const { y, pitch } = sample(state.distance)
    let speed = state.axialSpeed
    const slope = -gravity * Math.sin(pitch)
    const cap = Math.sqrt(Math.max(0, config.speedLimit ** 2 - 2 * gravity * y))
    // Add work near the bottom of the transition only. Above the cap a
    // rider can coast, e.g. after popping off the previous lip.
    const drive = config.pump * push * Math.cos(pitch) ** 2
    speed += direction * Math.min(dt * drive, Math.max(0, cap - Math.abs(speed)))
    speed -= Math.sign(speed) * Math.min(Math.abs(speed), dt * (config.friction + brake * 9))
    const next = state.distance + dt * (speed + (slope * dt) / 2)
    const s = clamp(next, -edge, edge)
    // Project gravity onto the path and conserve mechanical energy between
    // samples. A zero-speed turnaround chooses the downhill tangent.
    const energy = speed * speed + 2 * gravity * (y - sample(s).y)
    state.axialSpeed = Math.sign(speed + slope * dt) * Math.sqrt(Math.max(0, energy))
    if (Math.abs(state.axialSpeed) > 0.04) direction = Math.sign(state.axialSpeed)
    state.distance = s
    if (Math.abs(s) < edge) return
    state.wall = Math.sign(s)
    const incoming = Math.abs(state.axialSpeed)
    // A pump can restore energy lost to drag. Successive boosts must never
    // stack into unbounded height as the rider crosses the pipe repeatedly.
    const lipCap = Math.sqrt(Math.max(0, config.speedLimit ** 2 - 2 * gravity * profile.lip))
    lift = incoming + (state.boost ? clamp(lipCap + config.pop - incoming, 0, config.pop) : 0)
    if (lift < 0.6) {
      state.axialSpeed = -state.wall * lift
      return
    }
    state.boost = false
    state.phase = 'air'
    state.launches++
    flightTime = (2 * lift) / gravity
    landing = Infinity
    trickTime = b.airTime = 0
    const duration = Math.min(flightTime, 0.62)
    board.spin.launch(duration)
    board.air.launch(duration)
    fly(Math.min(dt, Math.abs(next - s) / Math.max(lift, 0.6)))
  }
  function advance(seconds: number, input: SkateInput = {}) {
    check()
    const { push = 0, brake = 0, steer = 0, ollie = false, tuck = false } = input
    if (
      ![seconds, push, brake, steer].every(Number.isFinite) ||
      seconds < 0 ||
      typeof ollie !== 'boolean' ||
      typeof tuck !== 'boolean'
    )
      throw RangeError('Invalid halfpipe input')
    if (state.phase === 'exit') return state
    if (input.flip !== undefined) board.air.select(input.flip)
    if (input.spin !== undefined) board.spin.select(input.spin)
    if (ollie && !held && state.phase === 'ride') state.boost = true
    held = ollie
    remainder += Math.min(seconds, 0.25)
    while (remainder + 1e-10 >= dt) {
      remainder -= dt
      landing += dt
      if (state.phase === 'air') fly(dt)
      else {
        const side = clamp(steer, -1, 1)
        state.lateralSpeed += (side * 5.6 - state.lateralSpeed) * (1 - Math.exp(-dt * 5.5))
        b.lean += (side * 0.62 - b.lean) * (1 - Math.exp(-dt * 7))
        ride(clamp(push, 0, 1), clamp(brake, 0, 1))
      }
      position.x += dt * state.lateralSpeed
      pose()
      if (tuck && b.grounded) motion.bend = Math.max(motion.bend, 0.65)
      const x = position.x - profile.x
      if (Math.abs(x) > width / 2) {
        if (Math.abs(state.distance) < half - 0.15) {
          state.phase = 'exit'
          b.heading = Math.atan2(velocity.x, -velocity.z)
          break
        }
        // Contain the lane on the walls and in flight, leaving the ends
        // open where an outgoing street rider can be supported.
        position.x = profile.x + (Math.sign(x) * width) / 2
        state.lateralSpeed = velocity.x = 0
        b.speed = Math.abs(state.axialSpeed)
      }
    }
    return state
  }
  configure(options)
  return {
    board,
    state,
    profile,
    configure,
    reset,
    enter,
    canEnter,
    advance,
    release,
    dispose() {
      if (disposed) return
      release()
      disposed = true
    },
  }
}
