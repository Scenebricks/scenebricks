import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils, Quaternion, Vector3, Euler } from 'three'

export const wheelbase = 1.54
export const wheelRadius = 0.35
export const defaults = {
  topSpeed: 22,
  acceleration: 8,
  braking: 13,
  grip: 4.5,
  pivotRate: 184,
  balanceAssist: 1,
}
export type BikeSettings = typeof defaults
export type BikeInput = {
  throttle?: number
  steer?: number
  brake?: number
  wheelie?: boolean
  drift?: boolean
}
export type BikeSpawn = { position?: Vector3; heading?: number }
export type RideMode = 'ride' | 'drift' | 'wheelie' | 'stoppie' | 'recovery'
const bounds: Record<keyof BikeSettings, [number, number]> = {
  topSpeed: [10, 36],
  acceleration: [4, 14],
  braking: [8, 20],
  grip: [2, 9],
  pivotRate: [90, 320],
  balanceAssist: [0, 1],
}
const { clamp, degToRad, damp } = MathUtils
const radius = wheelRadius,
  axle = wheelbase / 2
const fixed = RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS
const sign = (v: number) => (v < 0 ? -1 : 1)
const target = (front: boolean) => degToRad(front ? 53 : 48)
const band = degToRad(15)

/** Arcade controller. A fixed level deck, rigid axles and rolling contact at the supporting wheel.
 * Positions are world metres. Body angles are radians. The host steps Rapier once after all actors.
 */
export function createMotorcycle(
  world: RAPIER.World,
  settings: Partial<BikeSettings> = {},
  spawn: BikeSpawn = {},
) {
  const origin = { position: spawn.position?.clone() ?? new Vector3(), heading: spawn.heading ?? 0 }
  const cfg = { ...defaults }
  const s = {
    position: new Vector3(),
    rotation: new Quaternion(),
    front: new Vector3(),
    rear: new Vector3(),
    heading: 0,
    pitch: 0,
    roll: 0,
    steer: 0,
    frontSpin: 0,
    rearSpin: 0,
    speed: 0,
    tuck: 0,
    slip: 0,
    mode: 'ride' as RideMode,
    contact: 'both' as 'rear' | 'front' | 'both',
    blocked: false,
    balance: 0,
    distance: 0,
    spin: 0,
    time: 0,
    stuntTime: 0,
    falls: 0,
  }
  const pivot = new Vector3(),
    previous = new Vector3(),
    center = new Vector3(),
    rot = new Euler(0, 0, 0, 'YXZ')
  const hull = new RAPIER.Cuboid(0.34, 0.52, 1.12)
  const upright = new Quaternion(),
    up = new Vector3(0, 1, 0)
  let disposed = false,
    velocity = 0,
    turn = 0,
    returnTime = 0,
    locked = false
  let frontRate = 0,
    rearRate = 0
  function check() {
    if (disposed) throw Error('Motorcycle disposed')
  }
  function configure(patch: Partial<BikeSettings>) {
    check()
    for (const [k, v] of Object.entries(patch)) {
      if (!Object.hasOwn(bounds, k)) throw RangeError('Unknown motorcycle setting ' + k)
      const [min, max] = bounds[k as keyof BikeSettings]
      if (!Number.isFinite(v) || v < min || v > max) throw RangeError('Invalid ' + k)
    }
    Object.assign(cfg, patch)
  }
  function pose() {
    s.rotation.setFromEuler(rot.set(s.pitch, s.heading, s.roll, 'YXZ'))
    // Pin the supporting axle at tyre height, even while yawing around the front contact.
    const z = s.contact === 'both' ? 0 : s.contact === 'front' ? -axle : axle
    s.position.set(0, radius, z).applyQuaternion(s.rotation).negate().add(pivot)
    s.position.y += radius
    s.front.set(0, radius, -axle).applyQuaternion(s.rotation).add(s.position)
    s.rear.set(0, radius, axle).applyQuaternion(s.rotation).add(s.position)
  }
  function reset({ position = origin.position, heading = origin.heading }: BikeSpawn = origin) {
    check()
    if (![position.x, position.y, position.z, heading].every(Number.isFinite))
      throw RangeError('Invalid motorcycle spawn')
    pivot.copy(position)
    Object.assign(s, {
      heading,
      pitch: 0,
      roll: 0,
      steer: 0,
      frontSpin: 0,
      rearSpin: 0,
      speed: 0,
      tuck: 0,
      slip: 0,
      mode: 'ride',
      contact: 'both',
      blocked: false,
      balance: 0,
      distance: 0,
      spin: 0,
      time: 0,
      stuntTime: 0,
      falls: 0,
    })
    locked = false
    velocity = turn = returnTime = frontRate = rearRate = 0
    pose()
  }
  function lift(front: boolean) {
    const p = front ? s.front : s.rear
    pivot.set(p.x, pivot.y, p.z)
    s.mode = front ? 'stoppie' : 'wheelie'
    s.contact = front ? 'front' : 'rear'
    s.stuntTime = s.spin = velocity = turn = 0
  }
  function land() {
    s.pitch = 0
    pose()
    pivot.set((s.front.x + s.rear.x) / 2, pivot.y, (s.front.z + s.rear.z) / 2)
    s.contact = 'both'
    if (s.mode !== 'recovery') s.mode = 'ride'
    s.stuntTime = s.balance = velocity = 0
  }
  function balance(front: boolean, held: boolean, dt: number) {
    const goal = target(front),
      angle = Math.abs(s.pitch)
    // A damped assisted torque at full help. With reduced help sustained input
    // carries the rider past the balance point, so feather the control.
    const instability = 1 - cfg.balanceAssist
    const push = instability * (0.1 + s.stuntTime * 0.34) + 0.022 * Math.sin(s.stuntTime * 5.4)
    const torque = held ? (goal - angle) * 28 + push * 7.5 : -6.9
    velocity += dt * (torque - velocity * (held ? 9 : 3.6))
    const next = Math.max(0, angle + velocity * dt)
    s.pitch = (front ? -1 : 1) * next
    s.balance = (next - goal) / band
    if (next > goal + band) {
      s.mode = 'recovery'
      s.falls++
      turn = velocity = 0
      returnTime = 1.1
      locked = true
    } else if (!held && next < 0.002) land()
  }
  function step({ throttle = 0, steer = 0, brake = 0, wheelie = false, drift = false }: BikeInput = {}) {
    check()
    const dt = world.timestep
    if (!(dt > 0 && dt <= 1 / 30 + 1e-7)) throw RangeError('Expected a fixed step at 30 Hz or faster')
    if (
      ![throttle, steer, brake].every(Number.isFinite) ||
      typeof wheelie !== 'boolean' ||
      typeof drift !== 'boolean'
    )
      throw RangeError('Invalid motorcycle input')
    throttle = clamp(throttle, 0, 1)
    brake = clamp(brake, 0, 1)
    steer = clamp(steer, -1, 1)
    s.time += dt
    if (!wheelie && brake < 0.5) locked = false
    if (s.mode === 'recovery') {
      returnTime -= dt
      if (s.contact !== 'both') {
        velocity += 16 * dt
        s.pitch = sign(s.pitch) * Math.max(0, Math.abs(s.pitch) - velocity * dt)
        if (!s.pitch) land()
      }
      throttle = steer = 0
      brake = 1
      drift = wheelie = false
      if (returnTime <= 0) s.mode = 'ride'
    } else if (s.contact === 'both') {
      if (!locked && brake > 0.74 && s.speed >= 5.2 && !drift) lift(true)
      else if (!locked && wheelie && s.speed >= 2.5 && brake < 0.1 && !drift) lift(false)
      else s.mode = drift && s.speed > 2 ? 'drift' : 'ride'
    }
    const front = s.contact === 'front',
      rear = s.contact === 'rear',
      slide = s.mode === 'drift'
    if (s.contact !== 'both' && s.mode !== 'recovery') {
      s.stuntTime += dt
      balance(front, front ? brake > 0.55 : wheelie && brake < 0.1 && !drift, dt)
    }
    const effort = wheelie && !locked && !drift ? Math.max(0.58, throttle) : throttle
    const stopping = brake > 0 || front || s.mode === 'recovery'
    const force = stopping
      ? -Math.max(brake, front ? 0.8 : 0) * cfg.braking
      : slide
        ? effort * cfg.acceleration * 0.54 - 4.3
        : effort * cfg.acceleration * (1 - (0.72 * s.speed) / cfg.topSpeed) - (effort ? 0 : 1.95)
    s.speed = clamp(s.speed + dt * force, 0, cfg.topSpeed)
    const intensity = clamp(s.speed / 6, 0, 1)
    const yaw = front
      ? degToRad(cfg.pivotRate) * clamp(-s.pitch / 0.7, 0, 1)
      : (intensity * (slide ? 2.55 : rear ? 0.84 : 1.77)) / (1 + 0.022 * s.speed)
    turn = damp(turn, -steer * yaw, front ? 10 : slide ? 6 : 12, dt)
    if (front && Math.abs(steer) < 0.01 && Math.abs(turn) < 0.005) turn = 0
    s.slip = damp(s.slip, slide ? steer * 1.04 : 0, slide ? 3.2 : cfg.grip, dt)
    s.steer = damp(s.steer, (slide ? 0.34 : front ? -0.52 : -0.38) * steer, 13, dt)
    const lean =
      s.mode === 'recovery'
        ? sign(s.roll) * 0.98 * Math.sin((Math.PI * returnTime) / 1.1)
        : front
          ? 0
          : -steer * intensity * (slide ? 0.65 : rear ? 0.18 : 0.49)
    s.roll = damp(s.roll, lean, 9, dt)
    s.tuck = damp(s.tuck, front ? 1 : rear ? 0 : clamp(s.speed / cfg.topSpeed, 0, 1) * 0.8, 6, dt)
    previous.copy(pivot)
    const delta = turn * dt,
      travel = s.speed * dt
    pivot.x -= Math.sin(s.heading + s.slip + delta / 2) * travel
    pivot.z -= Math.cos(s.heading + s.slip + delta / 2) * travel
    s.heading += delta
    pose()
    // Sweeping the full upright footprint conservatively reserves landing space.
    center.lerpVectors(s.front, s.rear, 0.5)
    center.y = pivot.y + 0.63
    upright.setFromAxisAngle(up, s.heading)
    s.blocked = !!world.intersectionWithShape(center, upright, hull, fixed)
    if (s.blocked) {
      s.heading -= delta
      pivot.copy(previous)
      s.speed = turn = 0
      pose()
    } else {
      if (front) s.spin += delta
      s.distance += travel
      frontRate = rear ? damp(frontRate, 0, 0.55, dt) : s.speed / radius
      rearRate = front
        ? damp(rearRate, 0, 0.94, dt)
        : (s.speed / radius) * (slide ? (effort > 0.3 ? 1.65 : 0) : 1)
      s.frontSpin -= frontRate * dt
      s.rearSpin -= rearRate * dt
    }
    return s
  }
  function dispose() {
    disposed = true
  }
  configure(settings)
  reset()
  return { state: s, step, configure, reset, dispose }
}
export type Motorcycle = ReturnType<typeof createMotorcycle>
