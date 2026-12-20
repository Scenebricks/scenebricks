import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { createMotion, plantStart } from './motion'

/** SI units. Heading is right-positive in radians, with zero facing -Z. */
export interface SkateInput {
  push?: number
  brake?: number
  steer?: number
  tuck?: boolean
  /** Hold to charge. Release on the ground to pop. */
  ollie?: boolean
}

export const defaults = {
  pushSpeed: 8.25,
  pushImpulse: 2.48,
  braking: 10,
  grip: 10.6,
  ollieSpeed: 5.32,
}

export type SkateSettings = typeof defaults
export type Spawn = { x: number; y: number; z: number; heading?: number }

const bounds: Record<keyof SkateSettings, [number, number]> = {
  pushSpeed: [4, 12],
  pushImpulse: [1, 4],
  braking: [4, 16],
  grip: [6, 15],
  ollieSpeed: [3.1, 7],
}
const dt = 1 / 120
const gravity = 14
const tickDuration = 0.48
const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))
const smooth = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n))
const approach = (start: number, target: number, rate: number) =>
  target + (start - target) * Math.exp(-dt * rate)

/**
 * Kinematic board on fixed Rapier surfaces. The host owns the world, steps it
 * after editing terrain and remains responsible for freeing it. No DOM access.
 */
export function createSkateboard(world: RAPIER.World, options: Partial<SkateSettings> = {}) {
  let config = { ...defaults }
  const position = new Vector3()
  const velocity = new Vector3()
  const normal = new Vector3(0, 1, 0)
  const travel = new Vector3()
  const probe = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  const bumper = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 })
  const mask = RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS
  let disposed = false
  let remainder = 0
  let pressure = 0
  let stroke = -1
  let strokeTime = 0
  let ready = true
  let held = false
  const motion = createMotion(dt, tickDuration, gravity)
  const state = {
    motion: motion.pose,
    position,
    velocity,
    normal,
    heading: 0,
    speed: 0,
    grounded: false,
    charge: 0,
    crouch: 0,
    lean: 0,
    pushPhase: 0,
    airTime: 0,
  }
  function checkActive() {
    if (disposed) throw new Error('Skateboard disposed')
  }
  function configure(settings: Partial<SkateSettings>) {
    checkActive()
    for (const [key, value] of Object.entries(settings)) {
      if (!Object.hasOwn(bounds, key)) throw new RangeError('Unknown skateboard setting: ' + key)
      const [min, max] = bounds[key as keyof SkateSettings]
      if (!Number.isFinite(value) || value < min || value > max)
        throw new RangeError(key + ' must be between ' + min + ' and ' + max)
    }
    config = { ...config, ...settings }
  }

  function groundAt(x: number, y: number, z: number, depth: number) {
    probe.origin.x = x
    probe.origin.y = y + 0.18
    probe.origin.z = z
    const hit = world.castRayAndGetNormal(probe, depth + 0.18, true, mask)
    if (!hit || hit.normal.y < 0.55) return null
    return { y: probe.origin.y - hit.timeOfImpact, normal: hit.normal }
  }

  function reset(spawn: Spawn = { x: 0, y: 0, z: 0 }) {
    checkActive()
    const { x, y, z, heading = 0 } = spawn
    if (![x, y, z, heading].every(Number.isFinite)) throw new TypeError('Invalid spawn')
    const ground = groundAt(x, y, z, 0.025)
    position.set(x, ground?.y ?? y, z)
    velocity.set(0, 0, 0)
    normal.copy(ground?.normal ?? { x: 0, y: 1, z: 0 })
    Object.assign(state, {
      heading,
      speed: 0,
      grounded: !!ground,
      charge: 0,
      crouch: 0,
      lean: 0,
      pushPhase: 0,
      airTime: 0,
    })
    pressure = strokeTime = remainder = 0
    motion.reset()
    held = false
    ready = true
    stroke = -1
  }

  // Integrate the part of a single foot stroke that intersects this tick.
  // At higher speeds the same kick is delivered in less ground contact time.
  function kick(speed: number, push: number, braking: boolean) {
    if (speed < config.pushSpeed * (7.3 / 8.25)) ready = true
    if (braking || speed >= config.pushSpeed || !state.grounded) {
      stroke = -1
      if (speed >= config.pushSpeed) ready = false
    } else if (stroke < 0 && ready && push > 0 && speed > -0.2) {
      stroke = 0
      strokeTime = clamp(0.296 / (Math.max(0, speed) + config.pushImpulse / 2), 0.05, 0.22)
    }
    state.pushPhase = 0
    if (stroke < 0) return 0
    const start = plantStart(tickDuration, strokeTime)
    const fraction = (t: number) => smooth((t - start) / strokeTime)
    const impulse = (fraction(stroke + dt) - fraction(stroke)) * config.pushImpulse * push
    stroke += dt
    state.pushPhase = stroke / tickDuration
    if (stroke >= tickDuration) {
      stroke = -1
      state.pushPhase = 0
    }
    if (speed + impulse >= config.pushSpeed) ready = false
    return Math.min(impulse, Math.max(0, config.pushSpeed - speed))
  }

  function step({ push = 0, brake = 0, steer = 0, ollie = false, tuck = false }: SkateInput) {
    const pop = held && !ollie && state.grounded
    held = ollie
    if (state.grounded) {
      if (ollie) state.charge = clamp(state.charge + dt / 0.46)
      const low = ollie ? 0.48 + state.charge * 0.52 : tuck ? 0.84 : 0
      state.crouch = approach(state.crouch, low, 14)
      const fast = smooth((state.speed - 2) / 6)
      const stick = clamp((Math.abs(steer) - 0.06) / 0.94)
      const target = Math.sign(steer) * stick * (0.66 + 0.34 * stick * stick)
      pressure = approach(pressure, target, Math.abs(target) < Math.abs(pressure) ? 24 : 17 - 7.5 * fast)
      const grip = config.grip + 2.8 * state.crouch
      const turn = pressure * Math.min(0.57 * state.speed, 2.5, grip / Math.max(0.1, state.speed))
      state.heading += turn * dt
      state.lean = approach(state.lean, clamp((turn * state.speed) / 11.8, -1, 1), 17)
      travel.set(Math.sin(state.heading), 0, -Math.cos(state.heading)).projectOnPlane(normal).normalize()
      let speed = velocity.dot(travel)
      if (push && speed < -0.5 && normal.y > 0.975) {
        state.heading += Math.PI
        travel.negate()
        speed = -speed
      }
      const carving = state.speed > 3.7 && Math.abs(state.lean) > 0.42
      const drive = carving || (tuck && state.speed > 2) ? 0 : push
      const impulse = kick(speed, drive, brake > 0 || ollie || pop)
      speed += impulse - gravity * travel.y * dt
      const drag = 0.72 - 0.3 * state.crouch * fast + 0.31 * state.lean ** 2
      speed -= Math.sign(speed) * Math.min(Math.abs(speed), (brake * config.braking + drag) * dt)
      velocity.copy(travel).multiplyScalar(clamp(speed, -10, 17))
      if (pop) {
        velocity.addScaledVector(normal, 3.1 + state.charge * (config.ollieSpeed - 3.1))
        state.grounded = false
        state.charge = 0
      }
    } else {
      velocity.y -= gravity * dt
      state.crouch = approach(state.crouch, 0.58, 12)
      pressure = approach(pressure, 0, 24)
      state.lean = approach(state.lean, 0, 12)
    }

    // Avoid entering a bank through its closed back or side. This uses the
    // front truck as a probe and redirects the rider at reduced speed.
    const horizontal = Math.hypot(velocity.x, velocity.z)
    if (horizontal > 0.01) {
      bumper.origin.x = position.x
      bumper.origin.y = position.y + 0.19
      bumper.origin.z = position.z
      bumper.dir.x = velocity.x / horizontal
      bumper.dir.z = velocity.z / horizontal
      const hit = world.castRayAndGetNormal(bumper, 0.235 + horizontal * dt, false, mask)
      if (hit && Math.abs(hit.normal.y) < 0.55 && velocity.dot(hit.normal) < 0) {
        const side = travel.set(hit.normal.x, 0, hit.normal.z).normalize()
        velocity.reflect(side)
        velocity.x *= 0.45
        velocity.z *= 0.45
        state.heading = Math.atan2(velocity.x, -velocity.z)
        stroke = -1
      }
    }
    const oldY = position.y
    position.addScaledVector(velocity, dt)
    const ground = groundAt(position.x, oldY, position.z, Math.max(0.08, oldY - position.y + 0.02))
    // Leave a crest on the incoming tangent. Descending a bank does not
    // grant a jump if there is still continuous contact under the trucks.
    const departing = state.grounded && velocity.y > 0.5 && ground && ground.normal.y > normal.y + 0.015
    let touchdown = -1
    if (
      ground &&
      !departing &&
      !pop &&
      (state.grounded || (velocity.dot(ground.normal) <= 0 && position.y <= ground.y))
    ) {
      position.y = ground.y
      if (!state.grounded) {
        touchdown = Math.max(0, -velocity.dot(ground.normal))
        velocity.y = 0
      }
      normal.copy(ground.normal)
      state.grounded = true
      state.airTime = 0
    } else {
      state.grounded = false
      state.charge = state.pushPhase = 0
      stroke = -1
      state.airTime += dt
      normal.lerp({ x: 0, y: 1, z: 0 }, 0.065).normalize()
    }
    state.speed = Math.hypot(velocity.x, velocity.z)
    motion.step(state, stroke, strokeTime, pop, touchdown)
  }

  function advance(elapsed: number, input: SkateInput = {}) {
    checkActive()
    if (!Number.isFinite(elapsed) || elapsed < 0) throw new RangeError('Expected nonnegative seconds')
    const { push = 0, brake = 0, steer = 0, ollie = false, tuck = false } = input
    if (
      ![push, brake, steer].every(Number.isFinite) ||
      typeof ollie !== 'boolean' ||
      typeof tuck !== 'boolean'
    )
      throw new TypeError('Invalid skate input')
    const controls = { push: clamp(push), brake: clamp(brake), steer: clamp(steer, -1, 1), ollie, tuck }
    remainder += Math.min(elapsed, 0.25)
    while (remainder + 1e-12 >= dt) {
      step(controls)
      remainder -= dt
    }
    return state
  }
  // A rail or other external support has already set the outgoing velocity.
  // Start a fresh flight without inheriting the previous ollie's pop timing.
  function releaseSupport(pop = false) {
    checkActive()
    if (typeof pop !== 'boolean') throw new TypeError('Expected a pop flag')
    held = false
    stroke = -1
    pressure = state.pushPhase = state.charge = state.airTime = 0
    state.grounded = false
    state.speed = Math.hypot(velocity.x, velocity.z)
    motion.release(pop ? Math.max(0, velocity.dot(normal)) : 0)
  }
  configure(options)
  reset()
  return {
    state,
    reset,
    configure,
    releaseSupport,
    advance,
    dispose() {
      disposed = true
    },
  }
}
