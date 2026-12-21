import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils, Quaternion, Vector3 } from 'three'

export const defaults = {
  speed: 3,
  steering: 54,
  liftRate: 1.15,
  tiltRate: 12,
  spreadRate: 0.38,
  reachRate: 0.6,
}
export type ForkliftSettings = typeof defaults
export interface ForkliftInput {
  drive?: number
  steer?: number
  lift?: number
  tilt?: number
  spread?: number
  reach?: number
  level?: boolean
  brake?: boolean
}
export interface ForkliftSpawn {
  position?: Vector3
  heading?: number
  height?: number
  spread?: number
}
const limits: Record<keyof ForkliftSettings, [number, number]> = {
  speed: [1, 5],
  steering: [25, 65],
  liftRate: [0.4, 2],
  tiltRate: [5, 25],
  spreadRate: [0.1, 0.8],
  reachRate: [0.2, 1.2],
}
const { clamp, degToRad } = MathUtils
const up = new Vector3(0, 1, 0),
  side = new Vector3(1, 0, 0)
const approach = (x: number, goal: number, change: number) => x + clamp(goal - x, -change, change)
const axis = (x: number) => {
  if (!Number.isFinite(x)) throw RangeError('Expected a finite input axis')
  return clamp(x, -1, 1)
}
export const forkLimits = {
  minHeight: 0.1,
  maxHeight: 4.95,
  minSpread: 0.32,
  maxSpread: 1.08,
  maxReach: 0.78,
  forwardTilt: degToRad(-7),
  backTilt: degToRad(12),
}
const fixed = RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS

/** Front axle origin at floor height. Y up, forward -Z. Call once BEFORE each
 * host world.step(). Kinematic steel, free dynamic cargo, no attachment joint. */
export function createForklift(
  world: RAPIER.World,
  options: Partial<ForkliftSettings> = {},
  spawn: ForkliftSpawn = {},
) {
  const start = { ...spawn, position: spawn.position?.clone() }
  let config = { ...defaults },
    disposed = false
  function check() {
    if (disposed) throw Error('Forklift disposed')
  }
  function configure(patch: Partial<ForkliftSettings>) {
    check()
    for (const [key, value] of Object.entries(patch)) {
      if (!Object.hasOwn(limits, key)) throw RangeError('Unknown forklift setting ' + key)
      const [min, max] = limits[key as keyof ForkliftSettings]
      if (!Number.isFinite(value) || value < min || value > max) throw RangeError('Invalid ' + key)
    }
    config = { ...config, ...patch }
  }
  configure(options)
  const state = {
    position: new Vector3(),
    heading: 0,
    steerAngle: 0,
    speed: 0,
    wheelTravel: 0,
    height: 0.15,
    liftSpeed: 0,
    tilt: 0,
    spread: 0.66,
    reach: 0,
    blocked: false,
    forkCenter: new Vector3(),
    tips: [new Vector3(), new Vector3()],
  }
  function part(w: number, h: number, d: number, friction = 0.45) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
    const collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setFriction(friction)
        .setRestitution(0),
      body,
    )
    return {
      body,
      collider,
      shape: new RAPIER.Cuboid(w / 2, h / 2, d / 2),
      p: new Vector3(),
      q: new Quaternion(),
    }
  }
  const chassis = part(1.37, 2.15, 2.47)
  const mast = part(1.16, 2.26, 0.135)
  const stage = part(1.08, 1.85, 0.11)
  const back = part(1.24, 0.95, 0.115)
  const blades = [part(0.12, 0.06, 1.16, 0.97), part(0.12, 0.06, 1.16, 0.97)]
  const parts = [chassis, mast, stage, back, ...blades]
  const yaw = new Quaternion(),
    pitch = new Quaternion(),
    pivot = new Vector3()
  const base = new Vector3()
  function pose() {
    yaw.setFromAxisAngle(up, state.heading)
    pitch.setFromAxisAngle(side, state.tilt).premultiply(yaw)
    chassis.p.set(0, 1.13, 0.905).applyQuaternion(yaw).add(state.position)
    chassis.q.copy(yaw)
    pivot.set(0, 0.16, -0.47).applyQuaternion(yaw).add(state.position)
    mast.p.set(0, 1.06, 0).applyQuaternion(pitch).add(pivot)
    mast.q.copy(pitch)
    stage.p
      .set(0, Math.max(2.35, state.height + 0.64) - 0.16 - 0.925, -0.05)
      .applyQuaternion(pitch)
      .add(pivot)
    stage.q.copy(pitch)
    base
      .set(0, state.height - 0.16, -0.24 - state.reach)
      .applyQuaternion(pitch)
      .add(pivot)
    back.p.set(0, 0.42, 0.059).applyQuaternion(pitch).add(base)
    back.q.copy(pitch)
    state.forkCenter.set(0, 0, -0.58).applyQuaternion(pitch).add(base)
    for (const [i, blade] of blades.entries()) {
      const x = (i - 0.5) * state.spread
      blade.p.set(x, -0.03, -0.58).applyQuaternion(pitch).add(base)
      blade.q.copy(pitch)
      state.tips[i].set(x, 0, -1.16).applyQuaternion(pitch).add(base)
    }
  }
  function apply(teleport = false) {
    for (const { body, p, q } of parts) {
      if (teleport) {
        body.setTranslation(p, true)
        body.setRotation(q, true)
      }
      body.setNextKinematicTranslation(p)
      body.setNextKinematicRotation(q)
    }
  }
  // Each axis group is rejected separately, so a fork against a beam
  // can still retract or lower and the truck can still reverse away.
  function obstructed() {
    for (const { shape, p, q } of parts) {
      if (world.intersectionWithShape(p, q, shape, fixed)) return true
    }
    return false
  }
  const { minHeight, maxHeight, minSpread, maxSpread, maxReach, forwardTilt, backTilt } = forkLimits
  function reset({
    position = new Vector3(),
    heading = 0,
    height = 0.15,
    spread = 0.66,
  }: ForkliftSpawn = start) {
    check()
    if (
      ![position.x, position.y, position.z, heading, height, spread].every(Number.isFinite) ||
      height < minHeight ||
      height > maxHeight ||
      spread < minSpread ||
      spread > maxSpread
    )
      throw RangeError('Invalid forklift spawn')
    state.position.copy(position)
    Object.assign(state, {
      heading,
      height,
      spread,
      tilt: 0,
      reach: 0,
      speed: 0,
      liftSpeed: 0,
      steerAngle: 0,
      wheelTravel: 0,
      blocked: false,
    })
    pose()
    apply(true)
    return state
  }
  const previous = new Vector3()
  function step({
    drive = 0,
    steer = 0,
    lift = 0,
    tilt = 0,
    spread = 0,
    reach = 0,
    level = false,
    brake = false,
  }: ForkliftInput = {}) {
    check()
    const dt = world.timestep
    if (!(dt > 0 && dt <= 1 / 30 + 1e-7))
      throw RangeError('Use a fixed physics timestep of 1/30 s or smaller')
    if (typeof level !== 'boolean' || typeof brake !== 'boolean')
      throw RangeError('Invalid forklift button')
    drive = axis(drive)
    steer = axis(steer)
    lift = axis(lift)
    tilt = axis(tilt)
    spread = axis(spread)
    reach = axis(reach)
    state.blocked = false
    state.steerAngle = approach(state.steerAngle, degToRad(config.steering) * steer, dt * 3.25)
    const limit = config.speed / (1 + 0.19 * Math.max(0, state.height - 0.65) + 0.22 * state.reach)
    const desired = brake ? 0 : drive * limit * (drive < 0 ? 0.76 : 1)
    const decel = !drive || state.speed * drive < 0
    state.speed = approach(state.speed, desired, dt * (brake ? 7.5 : decel ? 4.8 : 2.5))
    if (state.speed !== 0) {
      previous.copy(state.position)
      const facing = state.heading
      const travel = state.speed * dt
      const angle = (-travel * Math.tan(state.steerAngle)) / 1.54
      state.heading += angle
      state.position.x -= Math.sin(facing + angle / 2) * travel
      state.position.z -= Math.cos(facing + angle / 2) * travel
      pose()
      if (obstructed()) {
        state.heading = facing
        state.position.copy(previous)
        state.speed = 0
        state.blocked = true
      } else state.wheelTravel += travel
    }
    if (lift || state.liftSpeed || tilt || level || spread || reach) {
      const old = { height: state.height, tilt: state.tilt, spread: state.spread, reach: state.reach }
      // Keep vertical deceleration below gravity to avoid launching a supported load.
      const stop = lift > 0 ? maxHeight - state.height : state.height - minHeight
      const target = Math.sign(lift) * Math.min(Math.abs(lift) * config.liftRate, Math.sqrt(12 * stop))
      state.liftSpeed = approach(state.liftSpeed, target, 7 * dt)
      state.height = clamp(state.height + state.liftSpeed * dt, minHeight, maxHeight)
      state.tilt = level
        ? approach(state.tilt, 0, degToRad(config.tiltRate) * dt)
        : clamp(state.tilt + tilt * degToRad(config.tiltRate) * dt, forwardTilt, backTilt)
      state.spread = clamp(state.spread + spread * config.spreadRate * dt, minSpread, maxSpread)
      state.reach = clamp(state.reach + reach * config.reachRate * dt, 0, maxReach)
      pose()
      if (state.tips[0].y < state.position.y + 0.074 || obstructed()) {
        Object.assign(state, old)
        state.liftSpeed = 0
        state.blocked = true
      }
    }
    pose()
    apply()
    return state
  }
  /** Query actual dynamic bodies touching the upper side of both tines after the solver step. */
  function supported() {
    check()
    const first = new Set<number>()
    const loads: RAPIER.RigidBody[] = []
    for (const [i, blade] of blades.entries())
      world.contactPairsWith(blade.collider, (other) => {
        const body = other.parent()
        if (!body?.isDynamic()) return
        world.contactPair(blade.collider, other, (m, flipped) => {
          const n = m.normal()
          if (!m.numSolverContacts() || n.y * (flipped ? -1 : 1) < 0.6) return
          // Rapier can retain separated predictive contacts for a sleeping pallet.
          if (!blade.collider.contactCollider(other, 0.003)) return
          if (!i) first.add(body.handle)
          else if (first.delete(body.handle)) loads.push(body)
        })
      })
    return loads
  }
  function dispose() {
    if (disposed) return
    disposed = true
    for (const { body } of parts) world.removeRigidBody(body)
  }
  try {
    reset()
  } catch (error) {
    dispose()
    throw error
  }
  return { state, configure, step, supported, reset, dispose }
}
export type Forklift = ReturnType<typeof createForklift>
