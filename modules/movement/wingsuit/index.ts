import RAPIER from '@dimforge/rapier3d-compat'
import { Euler, MathUtils, Quaternion, Vector3 } from 'three'

export const defaults = { glideRatio: 3.3, cruiseSpeed: 32, bankAngle: 58, response: 5, flare: 24 }
export type WingsuitSettings = typeof defaults
export interface FlightInput {
  launch?: boolean
  /** Positive banks right. */
  right?: number
  /** Positive tucks into a dive, negative spreads the suit to flare. */
  dive?: number
}
export interface Launch {
  position?: Vector3
  /** Radians clockwise from -Z. */
  heading?: number
  /** Flight path angle in radians above the horizon. */
  pitch?: number
  speed?: number
}
export type FloorAt = (x: number, z: number) => number
const limits: Record<keyof WingsuitSettings, [number, number]> = {
  glideRatio: [2, 5],
  cruiseSpeed: [20, 44],
  bankAngle: [15, 72],
  response: [2, 10],
  flare: [10, 38],
}
function settings(base: WingsuitSettings, patch: Partial<WingsuitSettings>) {
  for (const [key, value] of Object.entries(patch)) {
    if (!Object.hasOwn(limits, key)) throw RangeError('Unknown wingsuit setting ' + key)
    const [low, high] = limits[key as keyof WingsuitSettings]
    if (!Number.isFinite(value) || value < low || value > high) throw RangeError('Invalid ' + key)
  }
  return { ...base, ...patch }
}
const dt = 1 / 120,
  gravity = 9.81,
  radius = 0.6
const { clamp, degToRad } = MathUtils

/** An assisted, unpowered flight controller. Supply world heights in metres.
 * Await RAPIER.init() once before constructing a pilot. -Z is forward, +Y up. */
export function createWingsuit(
  options: Partial<WingsuitSettings> = {},
  floorAt: FloorAt = () => 0,
  spawn: Launch = {},
) {
  let config = settings(defaults, options)
  function floor(x: number, z: number) {
    const h = floorAt(x, z)
    if (!Number.isFinite(h)) throw RangeError('Expected finite terrain height')
    return h
  }
  const state = {
    phase: 'ready' as 'ready' | 'flight' | 'contact',
    position: new Vector3(),
    velocity: new Vector3(),
    impactVelocity: new Vector3(),
    rotation: new Quaternion(),
    speed: 0,
    heading: 0,
    pitch: 0,
    bank: 0,
    dive: 0,
    time: 0,
    distance: 0,
    clearance: 0,
    impactSpeed: 0,
  }
  const { position, velocity } = state
  const orientation = new Euler(0, 0, 0, 'YXZ')
  const lift = new Vector3(),
    right = new Vector3(),
    wind = new Vector3()
  const trim = () => -Math.atan(1 / config.glideRatio)
  const world = new RAPIER.World({ x: 0, y: -gravity, z: 0 })
  world.timestep = dt
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().lockRotations().setCanSleep(false).setAdditionalMass(1),
  )
  let remainder = 0,
    disposed = false
  function check() {
    if (disposed) throw Error('Wingsuit disposed')
  }
  function configure(patch: Partial<WingsuitSettings>) {
    check()
    config = settings(config, patch)
  }
  function pose() {
    state.rotation.setFromEuler(orientation.set(state.pitch, -state.heading, -state.bank))
  }
  const initial = { ...spawn, position: spawn.position?.clone() }
  function reset({
    position: origin = new Vector3(0, 300, 0),
    heading = 0,
    pitch = trim(),
    speed = config.cruiseSpeed,
  }: Launch = initial) {
    check()
    if (
      ![origin.x, origin.y, origin.z, heading, pitch, speed].every(Number.isFinite) ||
      Math.abs(pitch) > Math.PI * 0.47 ||
      speed < 1 ||
      speed > 90
    )
      throw RangeError('Invalid wingsuit launch')
    const clearance = origin.y - floor(origin.x, origin.z) - radius
    if (clearance <= 0) throw RangeError('Launch must clear terrain')
    position.copy(origin)
    state.impactVelocity.setScalar(0)
    velocity
      .set(Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), -Math.cos(heading) * Math.cos(pitch))
      .multiplyScalar(speed)
    body.setTranslation(position, true)
    body.setLinvel(velocity, true)
    Object.assign(state, {
      phase: 'ready',
      heading,
      pitch,
      speed,
      bank: 0,
      dive: 0,
      time: 0,
      distance: 0,
      clearance,
      impactSpeed: 0,
    })
    remainder = 0
    pose()
    return state
  }
  function step(steer: number, dive: number) {
    const gain = 1 - Math.exp(-config.response * dt)
    state.bank += (degToRad(config.bankAngle) * steer - state.bank) * gain
    state.dive += (dive - state.dive) * gain
    const { heading, pitch, bank, speed } = state
    const tuck = Math.max(0, state.dive),
      spread = Math.max(0, -state.dive)
    // Lift is perpendicular to air velocity. The pilot changes lift to
    // approach a glide angle, but only has the authority the airspeed allows.
    const pressure = (speed / config.cruiseSpeed) ** 2
    const target = trim() - 0.74 * tuck + degToRad(config.flare) * spread
    const support = gravity * Math.cos(pitch) * (1 + 0.72 * (1 / Math.cos(bank) - 1))
    const normal = clamp(
      support + (target - pitch) * speed * 1.65,
      0,
      Math.min(3.6 * gravity, pressure * gravity * 2.55),
    )
    const drag =
      -gravity *
      Math.sin(trim()) *
      pressure *
      (1 - 0.46 * tuck + 0.86 * spread + 0.21 * Math.sin(bank) ** 2)
    right.set(Math.cos(heading), 0, Math.sin(heading))
    wind.copy(velocity).normalize()
    lift.crossVectors(right, wind).multiplyScalar(Math.cos(bank)).addScaledVector(right, Math.sin(bank))
    body.applyImpulse(lift.multiplyScalar(normal * dt).addScaledVector(wind, -drag * dt), true)
    world.step()
    const p = body.translation()
    const ground = floor(p.x, p.z) + radius
    velocity.copy(body.linvel())
    state.speed = velocity.length()
    state.heading = Math.atan2(velocity.x, -velocity.z)
    state.pitch = Math.atan2(velocity.y, Math.hypot(velocity.z, velocity.x))
    state.clearance = Math.max(0, p.y - ground)
    let fraction = 1
    if (p.y <= ground) {
      // A contact ends the flight. Hand off to the host at the last
      // clear point, even on a steep heightfield discontinuity.
      let low = 0,
        high = 1
      for (let i = 0; i < 12; i++) {
        const t = (low + high) / 2
        const x = position.x + (p.x - position.x) * t
        const z = position.z + (p.z - position.z) * t
        if (position.y + (p.y - position.y) * t > floor(x, z) + radius) low = t
        else high = t
      }
      fraction = low
      state.phase = 'contact'
      state.impactSpeed = state.speed
      state.impactVelocity.copy(velocity)
      state.speed = 0
      velocity.setScalar(0)
    }
    state.distance += Math.hypot(p.x - position.x, p.z - position.z) * fraction
    position.lerp(p, fraction)
    state.time += dt * fraction
  }
  function advance(seconds: number, { launch = false, right = 0, dive = 0 }: FlightInput = {}) {
    check()
    if (![seconds, right, dive].every(Number.isFinite) || seconds < 0 || typeof launch !== 'boolean')
      throw RangeError('Invalid flight input')
    if (launch && state.phase === 'ready') state.phase = 'flight'
    if (state.phase === 'flight') {
      remainder += Math.min(seconds, 0.25)
      while (remainder + 1e-10 >= dt && state.phase === 'flight') {
        step(clamp(right, -1, 1), clamp(dive, -1, 1))
        remainder -= dt
      }
      pose()
    }
    return state
  }
  function dispose() {
    if (disposed) return
    disposed = true
    world.free()
  }
  try {
    // Rapier applies additional mass on the first step. Warm it up
    // before resetting so the first launch receives the same impulse.
    world.step()
    reset()
  } catch (error) {
    dispose()
    throw error
  }
  return { state, advance, reset, configure, dispose }
}
export type Wingsuit = ReturnType<typeof createWingsuit>
