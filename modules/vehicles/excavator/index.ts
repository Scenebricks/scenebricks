import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils, Quaternion, Vector3 } from 'three'

export const defaults = {
  driveSpeed: 2.2,
  turnRate: 58,
  slewRate: 66,
  boomRate: 32,
  stickRate: 50,
  bucketRate: 100,
}
export const capacity = 12
export type ExcavatorSettings = typeof defaults
export type ExcavatorInput = Partial<
  Record<'drive' | 'steer' | 'swing' | 'boom' | 'stick' | 'curl', number>
>
export interface ExcavatorSpawn {
  position?: Vector3
  heading?: number
}
export interface DigSite {
  /** Optional world surface sampler for track clearance. */
  heightAt?(x: number, z: number): number
  /** Remove up to count whole clods at the teeth. The tip vector is borrowed. */
  take(tip: Vector3, yaw: number, count: number): number
}
const bounds: Record<keyof ExcavatorSettings, [number, number]> = {
  driveSpeed: [0.5, 4],
  turnRate: [20, 90],
  slewRate: [25, 105],
  boomRate: [14, 55],
  stickRate: [20, 85],
  bucketRate: [45, 155],
}
const { clamp, degToRad } = MathUtils
const side = new Vector3(1, 0, 0),
  up = new Vector3(0, 1, 0)
const fixed = RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS

/** +Y up, -Z forward. Call step once before each world.step(). */
export function createExcavator(
  world: RAPIER.World,
  settings: Partial<ExcavatorSettings> = {},
  spawn: ExcavatorSpawn = {},
) {
  const origin = { ...spawn, position: spawn.position?.clone() }
  let disposed = false,
    cut = 0,
    release = 0
  const config = { ...defaults }
  function check() {
    if (disposed) throw Error('Excavator disposed')
  }
  function configure(patch: Partial<ExcavatorSettings>) {
    check()
    for (const [key, v] of Object.entries(patch)) {
      if (!Object.hasOwn(bounds, key)) throw RangeError('Unknown excavator setting ' + key)
      const [min, max] = bounds[key as keyof ExcavatorSettings]
      if (!Number.isFinite(v) || v < min || v > max) throw RangeError('Invalid ' + key)
    }
    Object.assign(config, patch)
  }
  configure(settings)
  const clods: RAPIER.RigidBody[] = []
  const state = {
    position: new Vector3(),
    heading: 0,
    slew: 0,
    boom: 0,
    stick: 0,
    bucket: 0,
    leftTravel: 0,
    rightTravel: 0,
    yaw: 0,
    angle: 0,
    pivot: new Vector3(),
    elbow: new Vector3(),
    wrist: new Vector3(),
    tip: new Vector3(),
    blocked: false,
    load: 0,
    dug: 0,
    released: 0,
  }
  const s = state
  function link(w: number, h: number, d: number) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
    world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setFriction(0.72), body)
    return { body, p: new Vector3(), q: new Quaternion(), shape: new RAPIER.Cuboid(w / 2, h / 2, d / 2) }
  }
  const tracks = link(2.55, 0.89, 3.6),
    house = link(2.43, 1.4, 3.13)
  const boom = link(0.44, 0.46, 3.6),
    stick = link(0.36, 0.38, 2.6)
  const bowl = link(1.16, 0.41, 0.77),
    edge = link(1.15, 0.08, 0.2)
  const parts = [tracks, house, boom, stick, bowl, edge]
  const pitch = new Quaternion()
  function pose() {
    s.yaw = s.heading + s.slew
    s.angle = s.boom + s.stick + s.bucket
    tracks.p.copy(s.position).y += 0.47
    tracks.q.setFromAxisAngle(up, s.heading)
    house.q.setFromAxisAngle(up, s.yaw)
    house.p.set(0, 1.67, 0.34).applyQuaternion(house.q).add(s.position)
    s.pivot.set(0, 1.48, -0.55).applyQuaternion(house.q).add(s.position)
    function joint(piece: typeof boom, from: Vector3, to: Vector3, length: number, angle: number) {
      piece.q.copy(house.q).multiply(pitch.setFromAxisAngle(side, angle))
      to.set(0, 0, -length).applyQuaternion(piece.q).add(from)
      piece.p.lerpVectors(from, to, 0.5)
    }
    joint(boom, s.pivot, s.elbow, 3.6, s.boom)
    joint(stick, s.elbow, s.wrist, 2.6, s.boom + s.stick)
    joint(bowl, s.wrist, s.tip, 1.09, s.angle)
    bowl.p.set(0, 0.32, -0.5).applyQuaternion(bowl.q).add(s.wrist)
    edge.p.set(0, 0.045, -0.99).applyQuaternion(bowl.q).add(s.wrist)
    edge.q.copy(bowl.q)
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
  function blocked() {
    if (s.tip.y < s.position.y + 0.02 || s.wrist.y < s.position.y + 0.2) return true
    // Keep a folded bucket out of the cab and tracks.
    if (
      s.tip.y - s.position.y < 2.55 &&
      Math.hypot(s.tip.x - s.position.x, s.tip.z - s.position.z) < 1.86
    )
      return true
    return parts.some(({ p, q, shape }) => world.intersectionWithShape(p, q, shape, fixed) !== null)
  }
  function clearLoads() {
    for (const body of clods) world.removeRigidBody(body)
    clods.length = 0
  }
  function reset({ position = new Vector3(), heading = 0 }: ExcavatorSpawn = origin) {
    check()
    if (![position.x, position.y, position.z, heading].every(Number.isFinite))
      throw RangeError('Invalid spawn')
    clearLoads()
    cut = release = 0
    s.position.copy(position)
    Object.assign(s, {
      heading,
      slew: 0,
      boom: 0.8,
      stick: -1.26,
      bucket: -0.2,
      leftTravel: 0,
      rightTravel: 0,
      load: 0,
      dug: 0,
      released: 0,
      blocked: false,
    })
    pose()
    apply(true)
  }
  function pour() {
    // Three staggered streams keep successive clods separated at the lip.
    const i = s.released
    const lateral = ((i % 3) - 1) * 0.38
    const x = s.tip.x + Math.cos(s.yaw) * lateral
    const z = s.tip.z - Math.sin(s.yaw) * lateral
    const speed = 1.1 + 0.17 * (i % 4)
    const rigid = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, Math.max(s.position.y + 0.18, s.tip.y - 0.19), z)
        .setLinvel(-Math.sin(s.yaw) * speed, -1.28, -Math.cos(s.yaw) * speed)
        .setAngvel({ x: 2.7, y: lateral * 5, z: -2 })
        .setCcdEnabled(true)
        .setAngularDamping(1.85),
    )
    world.createCollider(
      RAPIER.ColliderDesc.roundCuboid(0.119, 0.106, 0.117, 0.04)
        .setMass(35)
        .setFriction(0.98)
        .setRestitution(0.04),
      rigid,
    )
    clods.push(rigid)
    s.load--
    s.released++
  }
  function transfer(dt: number, site: DigSite | undefined, curlTravel: number) {
    const digging = site && curlTravel > 0 && s.angle < -1.5 && s.angle > -3.25 && s.load < capacity
    if (digging) {
      // Distance metering makes a fast and a slow stroke cut the same volume.
      cut += curlTravel * 18
      const requested = Math.min(capacity - s.load, Math.floor(cut))
      if (requested) {
        const n = site.take(s.tip, s.yaw, requested)
        if (!Number.isInteger(n) || n < 0 || n > requested) throw RangeError('Invalid dig site transfer')
        cut -= requested
        s.load += n
        s.dug += n
      }
    } else cut = 0
    if (s.load && s.angle > -1.5 && curlTravel <= 0) {
      release -= dt
      if (release <= 0) {
        pour()
        release += 0.052
      }
    } else release = 0
  }
  const before = new Vector3()
  function trackIntersects(site?: DigSite) {
    if (!site?.heightAt) return false
    const sin = Math.sin(s.heading),
      cos = Math.cos(s.heading)
    for (const offset of [-1, 1]) {
      for (let i = -5; i <= 5; i++) {
        const x = s.position.x + cos * offset + sin * i * 0.35
        const z = s.position.z - sin * offset + cos * i * 0.35
        if (site.heightAt(x, z) > s.position.y + 0.22) return true
      }
    }
    return false
  }
  function step(
    { drive = 0, steer = 0, swing = 0, boom: lift = 0, stick: reach = 0, curl = 0 }: ExcavatorInput = {},
    site?: DigSite,
  ) {
    check()
    const dt = world.timestep
    if (!(dt > 0 && dt <= 1 / 30 + 1e-7))
      throw RangeError('Use a fixed physics timestep of 1/30 s or smaller')
    if (![drive, steer, swing, lift, reach, curl].every(Number.isFinite))
      throw RangeError('Invalid control axis')
    s.blocked = false
    const travel = clamp(drive, -1, 1) * dt * config.driveSpeed
    const turn = -clamp(steer, -1, 1) * dt * degToRad(config.turnRate)
    if (travel || turn) {
      before.copy(s.position)
      s.position.x -= Math.sin(s.heading + turn / 2) * travel
      s.position.z -= Math.cos(s.heading + turn / 2) * travel
      s.heading += turn
      pose()
      if (blocked() || trackIntersects(site)) {
        s.position.copy(before)
        s.heading -= turn
        s.blocked = true
        pose()
      } else {
        s.leftTravel += travel - turn
        s.rightTravel += travel + turn
      }
    }
    function move(
      key: 'slew' | 'boom' | 'stick' | 'bucket',
      axis: number,
      rate: number,
      min: number,
      max: number,
    ) {
      if (!axis) return 0
      const old = s[key]
      s[key] = clamp(old + clamp(axis, -1, 1) * dt * degToRad(rate), min, max)
      pose()
      if (blocked()) {
        s[key] = old
        s.blocked = true
        pose()
      }
      return old - s[key]
    }
    move('boom', lift, config.boomRate, 0.04, 1.22)
    const pull = move('stick', reach, config.stickRate, -2.58, -0.65)
    const closing = move('bucket', -curl, config.bucketRate, -2.4, 0.48)
    move('slew', -swing, config.slewRate, -Infinity, Infinity)
    apply()
    transfer(dt, site, closing + pull)
    return s
  }
  function dispose() {
    if (disposed) return
    clearLoads()
    for (const { body } of parts) world.removeRigidBody(body)
    disposed = true
  }
  try {
    reset()
  } catch (error) {
    dispose()
    throw error
  }
  return { state, clods: clods as readonly RAPIER.RigidBody[], configure, step, reset, dispose }
}
export type Excavator = ReturnType<typeof createExcavator>
