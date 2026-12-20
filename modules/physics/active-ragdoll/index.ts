import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils, Quaternion, Vector3 } from 'three'
import type { createSkateboard, SkateInput, Spawn } from '../../vehicles/skateboard'
import { release, type Rider } from './puppet'
import { createFooting } from './footing'

export const defaults = { force: 3.4, balance: 0.75, recovery: 1.35 }
export type FallSettings = typeof defaults
export type FallInput = SkateInput & { fall?: boolean }
export interface FallState {
  phase: 'ride' | 'brace' | 'fall' | 'down' | 'rise'
  focus: Vector3
  handContact: boolean
  contactPoint: Vector3
  peakImpact: number
  bodyCount: number
  elapsed: number
}
const dt = 1 / 120
const mask = RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS
const clamp = MathUtils.clamp
const ease = MathUtils.smoothstep

/** Exclusive fixed-step owner for a board, a weighted rider and a static skate park. */
export function createActiveRagdoll(
  world: RAPIER.World,
  board: ReturnType<typeof createSkateboard>,
  rider: Rider,
  options: Partial<FallSettings> = {},
) {
  const { root, skeleton } = rider
  const deck = root.getObjectByName('Board')
  if (!skeleton || !deck || !skeleton.getBoneByName('hand_front'))
    throw new Error("Active Ragdoll requires createRider('stylized')")
  const character = skeleton.bones
  // The riding rig writes pitch and roll but assumes a fixed local deck origin.
  // Only the ragdoll gives the board independent translation.
  const deckOrigin = deck.position.clone()
  const deckFrom = new Vector3()
  const footing = createFooting(skeleton)
  const saved = [...character, deck].map((node) => ({
    node,
    p: new Vector3(),
    q: new Quaternion(),
    scale: new Vector3(),
  }))
  const state: FallState = {
    phase: 'ride',
    focus: new Vector3(),
    handContact: false,
    contactPoint: new Vector3(),
    peakImpact: 0,
    bodyCount: 0,
    elapsed: 0,
  }
  const start = new Vector3()
  const originalQ = new Quaternion()
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  const direction = new Vector3()
  const pelvis = skeleton.getBoneByName('pelvis')!
  const chest = skeleton.getBoneByName('chest')!
  const anchor = new Vector3()
  let parameters = { ...defaults }
  let physical: ReturnType<typeof release> | undefined
  let disposed = false,
    pressed = false,
    queued = false
  let remainder = 0,
    downAt = 0,
    progress = 0

  function check() {
    if (disposed) throw Error('Ragdoll disposed')
  }
  function configure(patch: Partial<FallSettings>) {
    check()
    const ranges: Record<string, [number, number]> = {
      force: [0, 8],
      balance: [0, 1],
      recovery: [0.6, 3],
    }
    for (const [key, value] of Object.entries(patch)) {
      if (!Object.hasOwn(ranges, key)) throw Error('Unknown ragdoll setting: ' + key)
      const [min, max] = ranges[key]
      if (!Number.isFinite(value) || value < min || value > max)
        throw RangeError(key + ' must be between ' + min + ' and ' + max)
    }
    parameters = { ...parameters, ...patch }
  }
  function focus() {
    pelvis.getWorldPosition(state.focus).lerp(chest.getWorldPosition(anchor), 0.66)
  }
  function free() {
    physical?.dispose()
    physical = undefined
    state.bodyCount = 0
  }
  function remount() {
    deck!.position.copy(deckOrigin)
    rider.pose(board.state)
  }
  function reset(spawn?: Spawn) {
    check()
    board.reset(spawn)
    free()
    pressed = queued = false
    progress = downAt = remainder = 0
    state.phase = 'ride'
    state.handContact = false
    state.contactPoint.set(0, 0, 0)
    state.elapsed = state.peakImpact = 0
    remount()
    focus()
  }

  function blocked() {
    const { velocity, speed, position, grounded } = board.state
    if (!grounded || speed < 3.8) return false
    direction.set(velocity.x, 0, velocity.z).normalize()
    Object.assign(ray.origin, position)
    ray.origin.y += 0.19
    Object.assign(ray.dir, direction)
    const hit = world.castRayAndGetNormal(ray, 0.245 + speed * dt, false, mask)
    return !!hit && Math.abs(hit.normal.y) < 0.55 && velocity.dot(hit.normal) < -3.6
  }
  function begin() {
    const sample = board.state
    rider.pose(sample)
    start.copy(sample.position)
    state.elapsed = state.peakImpact = progress = 0
    state.handContact = false
    state.contactPoint.set(0, 0, 0)
    physical = release(world, rider, sample.velocity, parameters.force, sample.motion.noseSlide)
    state.bodyCount = physical.count
    state.phase = 'brace'
  }
  function stand() {
    const p = physical!.position()
    Object.assign(ray.origin, p)
    ray.origin.y += 0.35
    Object.assign(ray.dir, { x: 0, y: -1, z: 0 })
    const surface = world.castRayAndGetNormal(ray, 3, true, mask)
    const home =
      surface && surface.normal.y >= 0.65
        ? { x: p.x, y: ray.origin.y - surface.timeOfImpact, z: p.z }
        : start
    free()
    for (const { node, p, q, scale } of saved) {
      p.copy(node.position)
      q.copy(node.quaternion)
      scale.copy(node.scale)
    }
    originalQ.copy(root.quaternion)
    deck!.getWorldPosition(deckFrom)
    board.reset({ x: home.x, y: home.y, z: home.z, heading: board.state.heading })
    start.copy(root.position)
    state.phase = 'rise'
    progress = 0
  }

  // Return via a compact crouch. Blend local joint rotations, never vertex
  // coordinates. The first sample exactly matches the final simulated pose.
  function recover() {
    progress = Math.min(1, progress + dt / parameters.recovery)
    const t = progress
    const target = board.state
    const motion = {
      ...target.motion,
      bend: 0.97 * (1 - ease(t, 0.52, 1)),
      spread: 0.38 * (1 - ease(t, 0.3, 0.92)),
    }
    deck!.position.copy(deckOrigin)
    rider.pose({ ...target, motion })
    const body = ease(t, 0.02, 0.64)
    const lift = ease(t, 0, 0.65)
    root.position.lerp(start, 1 - lift)
    root.quaternion.slerp(originalQ, 1 - lift)
    for (const { node, p, q, scale } of saved) {
      const amount = node === deck ? ease(t, 0.03, 0.55) : body
      node.position.lerp(p, 1 - amount)
      node.quaternion.slerp(q, 1 - amount)
      node.scale.lerp(scale, 1 - amount)
    }
    // The loose deck slides home on the landing surface, independently
    // of the height of the crouching skater's pelvis.
    deck!.position.copy(deckFrom).lerp(target.position, ease(t, 0.03, 0.55))
    root.worldToLocal(deck!.position)
    footing(target.position, target.normal, body)
    focus()
    if (t >= 1) {
      state.phase = 'ride'
      remount()
    }
  }
  function tick(input: FallInput) {
    if (state.phase === 'ride') {
      if (queued || blocked()) begin()
      else {
        rider.pose(board.advance(dt, input))
        focus()
        return
      }
    }
    queued = false
    state.elapsed += dt
    if (state.phase === 'rise') {
      recover()
      return
    }
    const savedDt = world.timestep
    let count: number
    try {
      world.timestep = dt
      count = physical!.step(dt, state, parameters.balance)
    } finally {
      world.timestep = savedDt
    }
    if (state.phase === 'brace' && state.elapsed >= 0.21) state.phase = 'fall'
    if (state.phase === 'fall' && ((count && state.elapsed > 0.66) || state.elapsed > 1.65)) {
      state.phase = 'down'
      downAt = state.elapsed
    }
    if (state.phase === 'down' && state.elapsed - downAt >= 0.46) stand()
  }

  function advance(seconds: number, input: FallInput = {}) {
    check()
    if (!Number.isFinite(seconds) || seconds < 0)
      throw new RangeError('Expected nonnegative elapsed seconds')
    if (
      ![input.push ?? 0, input.brake ?? 0, input.steer ?? 0].every(Number.isFinite) ||
      [input.fall, input.ollie, input.tuck].some((v) => v !== undefined && typeof v !== 'boolean')
    )
      throw new TypeError('Invalid fall input')
    if (input.fall && !pressed && state.phase === 'ride') queued = true
    pressed = !!input.fall
    remainder += Math.min(0.25, seconds)
    while (remainder + 1e-12 >= dt) {
      tick(input)
      remainder -= dt
    }
    return state
  }
  configure(options)
  rider.pose(board.state)
  focus()
  return {
    state,
    advance,
    configure,
    reset,
    dispose() {
      if (disposed) return
      free()
      if (state.phase !== 'ride') remount()
      disposed = true
    },
  }
}
