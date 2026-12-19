import RAPIER from '@dimforge/rapier3d-compat'
import { finite, type Frame, type Vec, type State, type Level, type Box } from './runtime'

let initialized: Promise<void> | undefined
export const layers = { solid: 0x00010002, actor: 0x00020001 } as const
export const capsule = { radius: 0.32, height: 1.8, skin: 0.014 }
const half = capsule.height / 2
const center = ({ x, y, z }: Vec) => ({ x, y: y + half, z })
export function validateVector(v: Vec) {
  finite(v.x, 'x')
  finite(v.y, 'y')
  finite(v.z, 'z')
}
function validateLevel(level: Level) {
  validateVector(level.spawn)
  level.anchors?.forEach(validateVector)
  for (const box of [...level.boxes, ...(level.water ?? [])]) {
    validateVector(box.center)
    validateVector(box.size)
    if (Math.min(box.size.x, box.size.y, box.size.z) <= 0)
      throw new RangeError('Expected positive box dimensions')
    finite(box.rotationX ?? 0, 'rotationX')
  }
  if (level.water?.some((w) => w.rotationX)) throw new Error('Water volumes must be axis aligned')
}

export async function createPhysics(level: Level, dt: number) {
  validateLevel(level)
  await (initialized ??= RAPIER.init())
  // Acceleration is integrated once by the actor, not again by the kinematic world.
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
  world.timestep = dt
  const map = new Map<number, Box>()
  for (const box of level.boxes) {
    const { size, center: p, rotationX = 0 } = box
    const solid = world.createCollider(
      RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2)
        .setTranslation(p.x, p.y, p.z)
        .setRotation({ x: Math.sin(rotationX / 2), y: 0, z: 0, w: Math.cos(rotationX / 2) })
        .setCollisionGroups(layers.solid),
    )
    map.set(solid.handle, box)
  }
  const actor = world.createCollider(
    RAPIER.ColliderDesc.capsule(half - capsule.radius, capsule.radius).setCollisionGroups(layers.actor),
  )
  const kcc = world.createCharacterController(capsule.skin)
  let contacts = new Set<number>()
  let disposed = false
  return {
    terrain(stepHeight: number, slopeAngle: number) {
      if (stepHeight) kcc.enableAutostep(stepHeight, 0.23, false)
      else kcc.disableAutostep()
      kcc.enableSnapToGround(Math.max(0.1, stepHeight))
      kcc.setMaxSlopeClimbAngle((slopeAngle * Math.PI) / 180)
      kcc.setMinSlopeSlideAngle(((slopeAngle + 0.1) * Math.PI) / 180)
    },
    reset(state: State) {
      contacts.clear()
      state.position.y += capsule.skin
      actor.setTranslation(center(state.position))
      world.step()
      kcc.computeColliderMovement(actor, { x: 0, y: -0.05, z: 0 }, undefined, layers.actor)
      state.grounded = kcc.computedGrounded()
    },
    visible(point: Vec) {
      const at = actor.translation()
      const direction = { x: point.x - at.x, y: point.y - at.y, z: point.z - at.z }
      return !world.castRay(new RAPIER.Ray(at, direction), 0.999, true, undefined, layers.actor, actor)
    },
    move(state: State, emit: Frame['emit']) {
      const { velocity: v, position: p } = state
      // Pushing into a supporting plane on every tick can consume Rapier's
      // slide iterations on numerical contacts. First try a tangent sweep.
      const supported = state.grounded && v.y < 0 && (v.x !== 0 || v.z !== 0)
      const change = { x: v.x * dt, y: supported ? 0 : v.y * dt, z: v.z * dt }
      kcc.computeColliderMovement(actor, change, undefined, layers.actor)
      if (supported && !kcc.computedGrounded()) {
        change.y = v.y * dt
        kcc.computeColliderMovement(actor, change, undefined, layers.actor)
      }
      const delta = kcc.computedMovement()
      p.x += delta.x
      p.y += delta.y
      p.z += delta.z
      actor.setTranslation(center(p))
      world.step()
      const landed = !state.grounded
      state.grounded = v.y <= 0 && kcc.computedGrounded()
      if (state.grounded) {
        v.y = 0
        if (landed) emit({ type: 'land' })
      }
      const next = new Set<number>()
      for (let i = 0; i < kcc.numComputedCollisions(); i++) {
        const hit = kcc.computedCollision(i)
        if (!hit?.collider) continue
        const id = hit.collider.handle
        const box = map.get(id)
        const n = hit.normal1
        if (n.y < -0.7 && v.y > 0) v.y = 0
        if (Math.abs(n.y) < 0.05) {
          const inward = Math.min(0, v.x * n.x + v.z * n.z)
          v.x -= inward * n.x
          v.z -= inward * n.z
        }
        if (box && !contacts.has(id) && !next.has(id))
          emit({ type: 'collision', box, normal: { x: n.x, y: n.y, z: n.z } })
        next.add(id)
      }
      contacts = next
    },
    debug() {
      return world.debugRender()
    },
    dispose() {
      if (!disposed) {
        disposed = true
        world.free()
      }
    },
  }
}
