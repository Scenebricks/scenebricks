import type RAPIER from '@dimforge/rapier3d-compat'
import { Euler, MathUtils, Quaternion, Vector3, type Vector3Like } from 'three'

export const defaults = {
  cruiseSpeed: 9,
  climbSpeed: 4.5,
  turnSpeed: 85,
  response: 2.8,
  winchSpeed: 2.5,
}
export type HelicopterSettings = typeof defaults
export type HelicopterInput = Partial<Record<'forward' | 'right' | 'lift' | 'turn' | 'winch', number>>
export type HelicopterSpawn = { position?: Vector3Like; heading?: number }
const ranges: Record<keyof HelicopterSettings, [number, number]> = {
  cruiseSpeed: [4, 18],
  climbSpeed: [2, 8],
  turnSpeed: [35, 160],
  response: [1.5, 6],
  winchSpeed: [1, 5],
}
const { clamp, degToRad, damp } = MathUtils
const valid = (v: Vector3Like) => [v.x, v.y, v.z].every(Number.isFinite)
const tau = Math.PI * 2
export const minLine = 1.35,
  maxLine = 8

/**
 * Reference point is the middle of the skids at ground level. Zero heading faces -Z.
 * One fixed step before advancing the host world, then sync() for the live sling endpoint.
 * Host owns all physical cargo, environment colliders and landing surface heights.
 */
export function createHelicopter(
  world: RAPIER.World,
  settings: Partial<HelicopterSettings> = {},
  spawn: HelicopterSpawn = {},
  floor: (x: number, z: number) => number = () => 0,
) {
  const config = { ...defaults }
  const origin = {
    position: new Vector3().copy(spawn.position ?? { x: 0, y: 6.3, z: 0 }),
    heading: spawn.heading ?? 0,
  }
  const state = {
    position: new Vector3(),
    velocity: new Vector3(),
    rotation: new Quaternion(),
    heading: 0,
    roll: 0,
    pitch: 0,
    rotor: 0,
    tailRotor: 0,
    anchor: new Vector3(),
    hook: new Vector3(),
    line: 4.9,
    tension: 0,
    attached: false,
    grounded: false,
    blocked: false,
    altitude: 0,
  }
  const s = state
  const anchorOffset = new Vector3(0, 0.54, 0)
  const attitude = new Euler(0, 0, 0, 'YXZ')
  const delta = new Vector3(),
    velocity = new Vector3(),
    lastAnchor = new Vector3(),
    point = new Vector3(),
    q = new Quaternion()
  let cargo: RAPIER.RigidBody | undefined
  let disposed = false
  function check() {
    if (disposed) throw Error('Helicopter disposed')
  }
  function height(x: number, z: number) {
    const h = floor(x, z)
    if (!Number.isFinite(h)) throw RangeError('Expected finite landing height')
    return h
  }
  function configure(patch: Partial<HelicopterSettings>) {
    check()
    for (const [key, value] of Object.entries(patch)) {
      if (!Object.hasOwn(ranges, key)) throw RangeError('Unknown helicopter setting ' + key)
      const [min, max] = ranges[key as keyof HelicopterSettings]
      if (!Number.isFinite(value) || value < min || value > max) throw RangeError('Invalid ' + key)
    }
    Object.assign(config, patch)
  }
  function orient() {
    s.rotation.setFromEuler(attitude.set(s.pitch, s.heading, s.roll))
    s.anchor.copy(anchorOffset).applyQuaternion(s.rotation).add(s.position)
  }
  function sync() {
    check()
    if (cargo?.isValid()) {
      s.hook.copy(point).applyQuaternion(q.copy(cargo.rotation())).add(cargo.translation())
    } else {
      cargo = undefined
      s.attached = false
      s.tension = 0
      const { x, y, z } = s.anchor
      s.hook.set(x, Math.max(y - s.line, height(x, z)), z)
    }
    return state
  }
  /** Specify the hoist eye in the body's LOCAL coordinates. */
  function attach(body: RAPIER.RigidBody, eye: Vector3Like = { x: 0, y: 0, z: 0 }) {
    check()
    if (
      !body.isValid() ||
      world.getRigidBody(body.handle) !== body ||
      !body.isDynamic() ||
      !body.mass() ||
      !valid(eye)
    )
      throw RangeError('Expected dynamic cargo and a finite local eye')
    if (cargo) return false
    delta.copy(eye).applyQuaternion(q.copy(body.rotation())).add(body.translation())
    if (delta.distanceTo(s.hook) > 0.96 || s.anchor.y - delta.y < minLine) return false
    point.copy(eye)
    cargo = body
    s.attached = true
    s.line = clamp(delta.distanceTo(s.anchor), minLine, maxLine)
    sync()
    return true
  }
  function release() {
    check()
    const previous = cargo
    cargo = undefined
    sync()
    return previous
  }
  function reset({ position = origin.position, heading = origin.heading }: HelicopterSpawn = origin) {
    check()
    if (!valid(position) || !Number.isFinite(heading)) throw RangeError('Invalid helicopter pose')
    const surface = height(position.x, position.z)
    cargo = undefined
    s.position.copy(position)
    s.position.y = Math.max(surface, position.y)
    s.velocity.set(0, 0, 0)
    Object.assign(s, {
      heading,
      pitch: 0,
      roll: 0,
      rotor: 0,
      tailRotor: 0,
      line: 4.9,
      blocked: false,
      altitude: s.position.y - surface,
      grounded: s.position.y === surface,
    })
    orient()
    sync()
  }
  function step({ forward = 0, right = 0, turn = 0, lift = 0, winch = 0 }: HelicopterInput = {}) {
    check()
    const dt = world.timestep
    if (!(dt > 0 && dt <= 1 / 60 + 1e-7) || ![forward, right, turn, lift, winch].every(Number.isFinite))
      throw RangeError('Use finite axes and a fixed timestep of 1/60 s or less')
    sync()
    lastAnchor.copy(s.anchor)
    const p = s.position,
      v = s.velocity
    const speed = config.cruiseSpeed / Math.max(1, Math.hypot(right, forward))
    const airborne = !s.grounded || lift > 0
    if (airborne) s.heading -= clamp(turn, -1, 1) * degToRad(config.turnSpeed) * dt
    const c = Math.cos(s.heading),
      sn = Math.sin(s.heading)
    const targetX = (right * c - forward * sn) * speed,
      targetZ = (-forward * c - right * sn) * speed
    v.x = airborne ? damp(v.x, targetX, config.response, dt) : 0
    v.z = airborne ? damp(v.z, targetZ, config.response, dt) : 0
    v.y = damp(v.y, clamp(lift, -1, 1) * config.climbSpeed, 5, dt)
    const x = p.x + v.x * dt,
      z = p.z + v.z * dt
    let h = height(x, z)
    s.blocked = h > p.y + 0.001
    if (!s.blocked) {
      p.x = x
      p.z = z
    } else {
      h = height(p.x, p.z)
      v.x = v.z = 0
    }
    p.y = Math.max(h, p.y + v.y * dt)
    s.altitude = p.y - h
    s.grounded = s.altitude === 0
    if (s.grounded) v.set(0, 0, 0)
    const tilt = (clamp(s.altitude / 1.25, 0, 1) * 0.37) / config.cruiseSpeed
    s.pitch = damp(s.pitch, (v.x * sn + v.z * c) * tilt, 5, dt)
    s.roll = damp(s.roll, (v.z * sn - v.x * c) * tilt, 5, dt)
    s.rotor = (s.rotor + dt * 22) % tau
    s.tailRotor = (s.tailRotor + dt * 51) % tau
    orient()
    const initial = s.line
    s.line = clamp(initial - clamp(winch, -1, 1) * dt * config.winchSpeed, minLine, maxLine)
    s.tension = 0
    if (cargo) {
      // Unilateral damped cable. Apply tension at the attachment point so the crate can pitch and swing.
      delta.subVectors(s.anchor, s.hook)
      const distance = delta.length()
      const extension = distance - s.line
      if (extension > 0) {
        delta.multiplyScalar(1 / distance)
        velocity
          .subVectors(s.anchor, lastAnchor)
          .multiplyScalar(1 / dt)
          .sub(cargo.velocityAtPoint(s.hook))
        const rate = velocity.dot(delta) - (s.line - initial) / dt
        s.tension = clamp(650 * extension + 34 * rate, 0, 120) * cargo.mass()
        cargo.applyImpulseAtPoint(delta.multiplyScalar(s.tension * dt), s.hook, true)
      }
    } else sync()
    return s
  }
  function dispose() {
    cargo = undefined
    disposed = true
    s.attached = false
    s.tension = 0
  }
  configure(settings)
  reset()
  return { state, configure, step, sync, attach, release, reset, dispose }
}
export type Helicopter = ReturnType<typeof createHelicopter>
export type HelicopterState = Helicopter['state']
