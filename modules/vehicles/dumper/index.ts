import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils, Quaternion, Vector3, type Vector3Like } from 'three'

export const defaults = { driveSpeed: 7, acceleration: 3, brakePower: 6, steeringRate: 48, tipRate: 24 }
export type DumperSettings = typeof defaults
export interface DumperInput {
  drive?: number
  steer?: number
  tip?: number
  brake?: boolean
  openGate?: boolean
}
export interface DumperSpawn {
  position?: Vector3
  heading?: number
}
const limits: Record<keyof DumperSettings, [number, number]> = {
  driveSpeed: [3, 11],
  acceleration: [1.2, 4.5],
  brakePower: [4, 9],
  steeringRate: [22, 72],
  tipRate: [9, 38],
}
const { degToRad, clamp } = MathUtils
const pitchAxis = new Vector3(1, 0, 0),
  vertical = new Vector3(0, 1, 0)
const fixed = RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS
export const maxTip = degToRad(59),
  maxGate = degToRad(140),
  maxSteer = degToRad(36)
export const tub = { halfWidth: 1.55, halfLength: 2.35, floor: 1.14, rim: 2.24 }
const approach = (value: number, target: number, by: number) => value + clamp(target - value, -by, by)

/** Ground under the bed center is the origin. Y up and -Z forward.
 * All cargo remains in the host world, attached only by contact and gravity. */
export function createDumper(
  world: RAPIER.World,
  settings: Partial<DumperSettings> = {},
  spawn: DumperSpawn = {},
) {
  const origin = { ...spawn, position: spawn.position?.clone() }
  const config = { ...defaults }
  const state = {
    position: new Vector3(),
    heading: 0,
    articulation: 0,
    tip: 0,
    gate: 0,
    speed: 0,
    leftTravel: 0,
    rightTravel: 0,
    frontTravel: 0,
    braking: false,
    blocked: false,
    pivot: new Vector3(),
    hinge: new Vector3(),
    bedCenter: new Vector3(),
    bedRotation: new Quaternion(),
    gateHinge: new Vector3(),
    cab: new Vector3(),
  }
  const s = state
  let disposed = false
  function check() {
    if (disposed) throw Error('Dumper disposed')
  }
  function configure(patch: Partial<DumperSettings>) {
    check()
    for (const [k, v] of Object.entries(patch)) {
      if (!Object.hasOwn(limits, k)) throw RangeError('Unknown dumper setting ' + k)
      const [min, max] = limits[k as keyof DumperSettings]
      if (!Number.isFinite(v) || v < min || v > max) throw RangeError('Invalid ' + k)
    }
    Object.assign(config, patch)
  }
  configure(settings)
  function frame() {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
    const p = new Vector3(),
      q = new Quaternion()
    const boxes: { offset: Vector3; shape: RAPIER.Cuboid }[] = []
    function box(x: number, y: number, z: number, w: number, h: number, d: number, friction = 0.68) {
      boxes.push({ offset: new Vector3(x, y, z), shape: new RAPIER.Cuboid(w / 2, h / 2, d / 2) })
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
          .setTranslation(x, y, z)
          .setFriction(friction)
          .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
          .setRestitution(0.01),
        body,
      )
    }
    return { body, p, q, boxes, box }
  }
  const rear = frame(),
    front = frame(),
    bed = frame(),
    gate = frame()
  const parts = [rear, front, bed, gate]
  rear.box(0, 0.57, 0, 3.15, 1.05, 4.16)
  rear.box(0, 0.71, -2.88, 1.38, 0.62, 1.9)
  front.box(0, 1.66, -2.145, 2.88, 3.18, 3.25)
  // Bed body origin is its rear hinge. The floor is open at the tailgate.
  bed.box(0, -0.075, -2.35, 3.4, 0.15, 4.7, 0.32)
  for (const sign of [-1, 1]) bed.box(1.625 * sign, 0.55, -2.35, 0.15, 1.1, 4.7, 0.11)
  bed.box(0, 0.55, -4.775, 3.4, 1.1, 0.15)
  gate.box(0, -0.55, 0, 3.4, 1.1, 0.15, 0.15)
  const rotation = new Quaternion(),
    inverse = new Quaternion(),
    local = new Vector3()
  function pose() {
    rear.p.copy(s.position)
    rear.q.setFromAxisAngle(vertical, s.heading)
    s.pivot.set(0, 0, -2.93).applyQuaternion(rear.q).add(s.position)
    front.p.copy(s.pivot)
    front.q.setFromAxisAngle(vertical, s.heading + s.articulation)
    s.cab.set(0, 1.66, -2.145).applyQuaternion(front.q).add(s.pivot)
    s.hinge.set(0, tub.floor, tub.halfLength).applyQuaternion(rear.q).add(s.position)
    bed.p.copy(s.hinge)
    bed.q.copy(rear.q).multiply(rotation.setFromAxisAngle(pitchAxis, s.tip))
    s.bedRotation.copy(bed.q)
    inverse.copy(bed.q).invert()
    s.bedCenter.set(0, 0, -tub.halfLength).applyQuaternion(bed.q).add(bed.p)
    const slide = s.gate / maxGate
    s.gateHinge
      .set(0, 1.1 + 0.78 * slide, 0.075 + 0.24 * slide)
      .applyQuaternion(bed.q)
      .add(bed.p)
    gate.p.copy(s.gateHinge)
    gate.q.copy(bed.q).multiply(rotation.setFromAxisAngle(pitchAxis, -s.gate))
  }
  function inBed(point: Vector3Like) {
    check()
    local.copy(point).sub(s.bedCenter).applyQuaternion(inverse)
    return (
      Math.abs(local.x) <= tub.halfWidth &&
      Math.abs(local.z) <= tub.halfLength &&
      local.y >= -0.02 &&
      local.y < 2
    )
  }
  function obstructed() {
    for (const { boxes, p, q } of parts)
      for (const { offset, shape } of boxes) {
        if (world.intersectionWithShape(local.copy(offset).applyQuaternion(q).add(p), q, shape, fixed))
          return true
      }
    return false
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
  function reset({ position = new Vector3(), heading = 0 }: DumperSpawn = origin) {
    check()
    if (![position.x, position.y, position.z, heading].every(Number.isFinite))
      throw RangeError('Invalid spawn')
    s.position.copy(position)
    Object.assign(s, {
      heading,
      speed: 0,
      articulation: 0,
      tip: 0,
      gate: 0,
      leftTravel: 0,
      rightTravel: 0,
      frontTravel: 0,
      blocked: false,
      braking: false,
    })
    pose()
    apply(true)
  }
  const previous = new Vector3()
  function step({ drive = 0, steer = 0, tip = 0, brake = false, openGate = false }: DumperInput = {}) {
    check()
    const dt = world.timestep
    if (!(dt > 0 && dt <= 1 / 30 + 1e-7)) throw RangeError('Expected fixed timestep at most 1/30 s')
    if (
      ![drive, steer, tip].every(Number.isFinite) ||
      typeof brake !== 'boolean' ||
      typeof openGate !== 'boolean'
    )
      throw RangeError('Invalid dumper controls')
    s.blocked = false
    const target = -clamp(steer, -1, 1) * maxSteer
    if (target !== s.articulation) {
      const old = s.articulation
      s.articulation = approach(old, target, dt * degToRad(config.steeringRate))
      pose()
      if (obstructed()) {
        s.articulation = old
        s.blocked = true
        pose()
      }
    }
    // A lift command first applies the service brake. Only creep with the bed raised.
    const stopping = brake || tip !== 0
    const limit = s.tip > 0.03 ? 1 : config.driveSpeed * (drive < 0 ? 0.61 : 1)
    const demand = stopping ? 0 : clamp(drive, -1, 1) * limit
    s.braking = stopping || s.speed * drive < 0 || Math.abs(demand) < Math.abs(s.speed)
    const rate =
      stopping || s.speed * drive < 0
        ? config.brakePower
        : !drive
          ? 0.64 * config.brakePower
          : config.acceleration
    s.speed = approach(s.speed, demand, dt * rate)
    if (s.speed !== 0) {
      const travel = s.speed * dt
      // No-slip approximation with 2.93 m and 2.12 m hinge-to-axle distances.
      const a = s.articulation
      const angle = (travel * Math.sin(a)) / (2.12 + 2.93 * Math.cos(a))
      previous.copy(s.position)
      s.position.x -= Math.sin(s.heading + angle / 2) * travel
      s.position.z -= Math.cos(s.heading + angle / 2) * travel
      s.heading += angle
      pose()
      if (obstructed()) {
        s.position.copy(previous)
        s.heading -= angle
        s.blocked = true
        s.speed = 0
        pose()
      } else {
        s.leftTravel += travel - 1.24 * angle
        s.rightTravel += travel + 1.24 * angle
        s.frontTravel += travel * Math.cos(a) + 2.93 * angle * Math.sin(a)
      }
    }
    const oldTip = s.tip,
      oldGate = s.gate
    if (!s.speed) s.tip = clamp(s.tip + clamp(tip, -1, 1) * dt * degToRad(config.tipRate), 0, maxTip)
    const opening = openGate ? maxGate : maxGate * clamp((s.tip - degToRad(1)) / degToRad(29), 0, 1)
    s.gate = approach(s.gate, opening, dt * degToRad(190))
    if (s.tip !== oldTip || s.gate !== oldGate) {
      pose()
      if (obstructed()) {
        s.tip = oldTip
        s.gate = oldGate
        s.blocked = true
        pose()
      }
    }
    apply()
    return s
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
  return { state, configure, step, inBed, reset, dispose }
}
export type Dumper = ReturnType<typeof createDumper>
