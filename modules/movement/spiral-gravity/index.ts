import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils, Quaternion, Vector3 } from 'three'
import { createSpiralTrack, type SpiralTrack } from './track'

export { createSpiralTrack, type SpiralFrame, type SpiralTrack, type SpiralShape } from './track'

export const defaults = {
  runSpeed: 7,
  sprintMultiplier: 1.6,
  acceleration: 38,
  gravity: 22,
  jumpHeight: 1.65,
}
export type SpiralSettings = typeof defaults
export interface SpiralInput {
  /** Signed movement along the track. Positive always advances. */
  forward?: number
  right?: number
  sprint?: boolean
  jump?: boolean
}
const limits: Record<keyof SpiralSettings, [number, number]> = {
  runSpeed: [3, 11],
  sprintMultiplier: [1, 2],
  acceleration: [10, 80],
  gravity: [8, 40],
  jumpHeight: [0.4, 3],
}
function settings(base: SpiralSettings, patch: Partial<SpiralSettings>) {
  for (const [k, v] of Object.entries(patch)) {
    if (!Object.hasOwn(limits, k)) throw RangeError('Unknown spiral setting: ' + k)
    const [min, max] = limits[k as keyof SpiralSettings]
    if (!Number.isFinite(v) || v < min || v > max) throw RangeError('Invalid ' + k)
  }
  return { ...base, ...patch }
}

const tick = 1 / 120
const capsule = 0.86
const radius = 0.29
const localY = new Vector3(0, 1, 0)

/**
 * Initialize Rapier before construction. This controller owns an isolated
 * unrolled Rapier world. Local X is lane, Y is jump height, −Z is distance.
 * Roll the pose into world space after each substep. Rotation never depends
 * on crossing a particular threshold in the global up direction.
 */
export function createSpiralGravity(
  track: SpiralTrack = createSpiralTrack(),
  options: Partial<SpiralSettings> = {},
) {
  let config = settings(defaults, options)
  const world = new RAPIER.World({ x: 0, y: -config.gravity, z: 0 })
  world.timestep = tick
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(track.width / 2, 0.25, track.length / 2)
      .setTranslation(0, -0.25, -track.length / 2)
      .setFriction(0),
  )
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations().setCanSleep(false))
  world.createCollider(
    RAPIER.ColliderDesc.capsule(capsule - radius, radius)
      .setRestitution(0)
      .setFriction(0),
    body,
  )
  const laneLimit = track.width / 2 - radius
  const surface = track.sample(0)
  const yaw = new Quaternion()
  const state = {
    surface,
    position: new Vector3(),
    rotation: new Quaternion(),
    gravity: new Vector3(),
    distance: 0,
    lane: 0,
    height: 0,
    speed: 0,
    lift: 0,
    time: 0,
    facing: 0,
    grounded: true,
    inverted: false,
    jumps: 0,
    landings: 0,
  }
  let disposed = false,
    held = false,
    pending = false,
    remainder = 0
  function check() {
    if (disposed) throw Error('Spiral Gravity disposed')
  }
  function sync() {
    track.sample(state.distance, state.lane, surface)
    state.position.copy(surface.position).addScaledVector(surface.up, state.height)
    state.gravity.copy(surface.up).multiplyScalar(-config.gravity)
    state.inverted = surface.up.y < 0
    state.rotation.copy(surface.rotation).multiply(yaw.setFromAxisAngle(localY, -state.facing))
  }
  function reset(distance = 0, lane = 0) {
    check()
    if (
      !Number.isFinite(distance) ||
      distance < 0 ||
      distance > track.length ||
      !Number.isFinite(lane) ||
      Math.abs(lane) > laneLimit
    )
      throw RangeError('Spawn outside spiral')
    body.setTranslation({ x: lane, y: capsule, z: -distance }, true)
    body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    Object.assign(state, {
      distance,
      lane,
      height: 0,
      speed: 0,
      lift: 0,
      time: 0,
      facing: 0,
      grounded: true,
      jumps: 0,
      landings: 0,
    })
    remainder = 0
    held = pending = false
    sync()
    return state
  }
  function step(x: number, z: number) {
    const v = body.linvel()
    const gain = Math.min(
      1,
      (config.acceleration * tick * (state.grounded ? 1 : 0.45)) / (Math.hypot(x - v.x, z - v.z) || 1),
    )
    v.x += (x - v.x) * gain
    v.z += (z - v.z) * gain
    if (pending && state.grounded) {
      v.y = Math.sqrt(2 * config.gravity * config.jumpHeight)
      state.jumps++
    }
    pending = false
    body.setLinvel(v, true)
    world.step()
    const p = body.translation(),
      velocity = body.linvel()
    // Soft stop at the edges. The finite course never wraps to its start.
    const distance = MathUtils.clamp(-p.z, 0, track.length)
    const lane = MathUtils.clamp(p.x, -laneLimit, laneLimit)
    if (lane !== p.x || distance !== -p.z) {
      if (lane !== p.x) velocity.x = 0
      if (distance !== -p.z) velocity.z = 0
      body.setTranslation({ x: lane, y: p.y, z: -distance }, true)
      body.setLinvel(velocity, true)
    }
    state.distance = distance
    state.lane = lane
    state.speed = Math.hypot(velocity.x, velocity.z)
    state.height = Math.max(0, p.y - capsule)
    const supported = state.height <= 0.002 && velocity.y <= 0.01
    if (supported && !state.grounded) state.landings++
    state.grounded = supported
    if (supported) state.height = 0
    state.lift = supported ? 0 : velocity.y
    if (state.speed > 0.04) {
      const error = Math.atan2(velocity.x, -velocity.z) - state.facing
      state.facing += Math.atan2(Math.sin(error), Math.cos(error)) * (1 - Math.exp(-18 * tick))
    }
    state.time += tick
    sync()
  }
  function advance(
    seconds: number,
    { forward = 0, right = 0, jump = false, sprint = false }: SpiralInput = {},
  ) {
    check()
    if (
      !Number.isFinite(seconds) ||
      seconds < 0 ||
      !Number.isFinite(forward) ||
      !Number.isFinite(right) ||
      typeof jump !== 'boolean' ||
      typeof sprint !== 'boolean'
    )
      throw RangeError('Expected finite time and axes and boolean actions')
    pending ||= jump && !held
    held = jump
    const speed = config.runSpeed * (sprint ? config.sprintMultiplier : 1)
    const x = MathUtils.clamp(right, -1, 1),
      z = -MathUtils.clamp(forward, -1, 1)
    const scale = speed / Math.max(1, Math.hypot(x, z))
    remainder += Math.min(0.25, seconds)
    while (remainder + 1e-12 >= tick) {
      step(x * scale, z * scale)
      remainder -= tick
    }
    return state
  }
  reset()
  return {
    track,
    state,
    advance,
    reset,
    configure(patch: Partial<SpiralSettings>) {
      check()
      config = settings(config, patch)
      world.gravity = { x: 0, y: -config.gravity, z: 0 }
      sync()
    },
    dispose() {
      if (disposed) return
      disposed = true
      world.free()
    },
  }
}
