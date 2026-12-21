import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils, Vector3 } from 'three'

export const defaults = {
  topSpeed: 16,
  acceleration: 8,
  turnRate: 97,
  waveHeight: 0.32,
  jumpHeight: 1.55,
  swimSpeed: 3.8,
  crash: true,
}
export type JetSettings = typeof defaults
export interface JetInput {
  drive?: number
  steer?: number
  jump?: boolean
  release?: boolean
}
export interface JetSpawn {
  x?: number
  z?: number
  heading?: number
}
export type JetMode = 'ride' | 'air' | 'swim'
const { clamp, damp, degToRad } = MathUtils
const limits = {
  topSpeed: [8, 25],
  acceleration: [5, 15],
  turnRate: [60, 140],
  waveHeight: [0, 0.65],
  jumpHeight: [0.6, 3],
  swimSpeed: [2, 6],
}
const finite = (x: number) => Number.isFinite(x)
const yaw = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** Metres above mean water level. The demo displaces its mesh with the same three components. */
export function waterHeight(x: number, z: number, t: number, amplitude = defaults.waveHeight) {
  return (
    amplitude *
    (0.6 * Math.sin(0.24 * x + 0.43 * z - 1.85 * t) +
      0.28 * Math.sin(0.61 * x - 0.28 * z + 1.33 * t) +
      0.12 * Math.sin(0.77 * z - 0.87 * x - 2.34 * t))
  )
}
/** The host owns the world, gravity and fixed tick. The dynamic hull handles solid contacts.
 * Hydrostatic response is an arcade spring over a travelling height field. */
export function createJetSki(
  world: RAPIER.World,
  settings: Partial<JetSettings> = {},
  spawn: JetSpawn = {},
) {
  const config = { ...defaults }
  const initial = { x: spawn.x ?? 0, z: spawn.z ?? 0, heading: spawn.heading ?? 0 }
  const state = {
    position: new Vector3(),
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    mode: 'ride' as JetMode,
    rider: new Vector3(),
    riderYaw: 0,
    steering: 0,
    time: 0,
    jumps: 0,
    falls: 0,
    landings: 0,
    clearance: 0,
  }
  const s = state,
    p = s.position,
    r = s.rider
  let disposed = false,
    jumped = false,
    released = false,
    boardDelay = 0,
    priorSpeed = 0,
    coast = 0,
    prevForward = 0
  function alive() {
    if (disposed) throw Error('Jet ski disposed')
  }
  function configure(patch: Partial<JetSettings>) {
    alive()
    for (const [key, value] of Object.entries(patch)) {
      if (key === 'crash' && typeof value === 'boolean') continue
      if (typeof value !== 'number' || !finite(value) || !Object.hasOwn(limits, key))
        throw RangeError('Invalid jet ski setting ' + key)
      const [min, max] = limits[key as keyof typeof limits]
      if (value < min || value > max) throw RangeError('Invalid jet ski setting ' + key)
    }
    Object.assign(config, patch)
  }
  configure(settings)
  if (![initial.x, initial.z, initial.heading].every(finite)) throw RangeError('Invalid jet ski spawn')
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().lockRotations().setCanSleep(false).setCcdEnabled(true),
  )
  world.createCollider(
    RAPIER.ColliderDesc.roundCuboid(0.33, 0.12, 1.03, 0.18)
      .setMass(245)
      .setFriction(0.15)
      .setRestitution(0.08),
    body,
  )
  const v = new Vector3(),
    zero = new Vector3()
  const surface = (x: number, z: number, time = s.time) => waterHeight(x, z, time, config.waveHeight)
  function reset() {
    alive()
    boardDelay = priorSpeed = coast = prevForward = 0
    jumped = released = false
    Object.assign(s, {
      heading: initial.heading,
      pitch: 0,
      roll: 0,
      speed: 0,
      mode: 'ride',
      riderYaw: initial.heading,
      steering: 0,
      time: 0,
      jumps: 0,
      falls: 0,
      landings: 0,
      clearance: 0,
    })
    p.set(initial.x, surface(initial.x, initial.z), initial.z)
    r.copy(p)
    body.setTranslation(p, true)
    body.setRotation({ x: 0, y: Math.sin(s.heading / 2), z: 0, w: Math.cos(s.heading / 2) }, true)
    body.setLinvel(zero, true)
  }
  function sync() {
    alive()
    p.copy(body.translation())
    v.copy(body.linvel())
    s.speed = -(Math.sin(s.heading) * v.x + Math.cos(s.heading) * v.z)
    s.clearance = p.y - surface(p.x, p.z)
    if (s.mode !== 'swim') {
      r.copy(p)
      s.riderYaw = s.heading
    }
    return s
  }
  function eject() {
    s.mode = 'swim'
    s.falls++
    boardDelay = 0.65
    // Start just outside the hull and coast before swimming control takes effect.
    r.set(p.x + 1.35 * Math.cos(s.heading), p.y + 0.6, p.z - 1.35 * Math.sin(s.heading))
    coast = 3.6
    s.riderYaw = s.heading
  }
  function step({ drive = 0, steer = 0, jump = false, release = false }: JetInput = {}) {
    alive()
    const dt = world.timestep,
      g = -world.gravity.y
    if (!(dt > 0 && dt <= 1 / 30 + 1e-7 && g > 0 && finite(g)))
      throw RangeError('Expected downward gravity and a fixed step no larger than 1/30 s')
    if (![drive, steer].every(finite) || typeof jump !== 'boolean' || typeof release !== 'boolean')
      throw RangeError('Invalid jet ski input')
    sync()
    drive = clamp(drive, -1, 1)
    steer = clamp(steer, -1, 1)
    const impact = priorSpeed - Math.hypot(v.x, v.z) > 7
    const pressed = jump && !jumped
    if (s.mode === 'ride' && ((release && !released) || (config.crash && impact))) eject()
    jumped = jump
    released = release
    if (s.mode === 'swim') {
      boardDelay = Math.max(0, boardDelay - dt)
      coast *= Math.exp(-4 * dt)
      r.x += coast * Math.cos(s.heading) * dt
      r.z -= coast * Math.sin(s.heading) * dt
      const dx = p.x - r.x,
        dz = p.z - r.z,
        d = Math.hypot(dx, dz)
      if (release && boardDelay === 0) {
        if (d < 1.48) {
          s.mode = 'ride'
          r.copy(p)
        } else {
          s.riderYaw = Math.atan2(-dx, -dz)
          drive = 1
        }
      } else s.riderYaw -= steer * 2.65 * dt
      r.x -= config.swimSpeed * drive * Math.sin(s.riderYaw) * dt
      r.z -= config.swimSpeed * drive * Math.cos(s.riderYaw) * dt
      r.y = damp(r.y, surface(r.x, r.z), 10, dt)
      drive = steer = 0
    }
    if (s.mode === 'air' && s.clearance <= 0.02 && v.y < 0) {
      s.mode = 'ride'
      s.landings++
      v.y *= 0.17
    }
    const air = s.mode === 'air',
      unmanned = s.mode === 'swim'
    const forward = s.speed
    s.steering = damp(s.steering, steer, 11, dt)
    s.heading = yaw(
      s.heading -
        s.steering *
          degToRad(config.turnRate) *
          (air ? 0.23 : 1) *
          (0.52 + 0.48 * Math.min(1, Math.abs(forward) / 5)) *
          dt,
    )
    const fx = -Math.sin(s.heading),
      fz = -Math.cos(s.heading)
    if (!air) {
      const target = drive * config.topSpeed * (drive < 0 ? 0.36 : 1)
      const rate = unmanned ? 15 : !drive ? 4.8 : drive * forward < 0 ? 13 : config.acceleration
      const speed = forward + clamp(target - forward, -rate * dt, rate * dt)
      const side = (-fz * v.x + fx * v.z) * Math.exp(-dt * 6.3)
      v.x = fx * speed - fz * side
      v.z = fz * speed + fx * side
      const ahead = surface(p.x + fx, p.z + fz),
        behind = surface(p.x - fx, p.z - fz)
      const slope = Math.atan2(ahead - behind, 2)
      const waveSpeed = (surface(p.x + dt * v.x, p.z + dt * v.z, s.time + dt) - surface(p.x, p.z)) / dt
      // Track the moving surface, with a small amount of planing lift under power.
      const planing = Math.min(0.115, 0.009 * Math.abs(speed))
      v.y += dt * (g + 155 * (planing - s.clearance) + 18 * (waveSpeed * 0.8 - v.y))
      s.pitch = damp(
        s.pitch,
        slope + planing + clamp((0.005 * (speed - prevForward)) / dt, -0.08, 0.08),
        9,
        dt,
      )
      if (pressed && !unmanned && speed >= 3) {
        v.y = Math.sqrt(2 * g * config.jumpHeight)
        s.mode = 'air'
        s.jumps++
      }
      prevForward = speed
    } else s.pitch = damp(s.pitch, clamp(v.y * 0.061, -0.38, 0.43), 8, dt)
    s.roll = damp(s.roll, -s.steering * Math.min(0.51, Math.abs(forward) * 0.038), 8, dt)
    s.time += dt
    priorSpeed = Math.hypot(v.x, v.z)
    body.setLinvel(v, true)
    body.setRotation({ x: 0, y: Math.sin(s.heading / 2), z: 0, w: Math.cos(s.heading / 2) }, true)
  }
  function dispose() {
    if (disposed) return
    world.removeRigidBody(body)
    disposed = true
  }
  reset()
  return { state, step, sync, configure, reset, surface, dispose }
}
export type JetSki = ReturnType<typeof createJetSki>
export type JetState = JetSki['state']
