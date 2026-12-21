import RAPIER from '@dimforge/rapier3d-compat'
import type { Vector3 } from 'three'

/** Case and pallet are one 70 kg load. Origin is the bottom center in metres. */
export const cargoSize = { width: 1.44, depth: 1.16, height: 1.1, clearance: 0.2, deck: 0.065 } as const
export const skids = [
  { x: -0.65, width: 0.14 },
  { x: 0, width: 0.16 },
  { x: 0.65, width: 0.14 },
] as const

/** The host advances its world and owns any fork colliders.
 * Dispose this load before freeing the host world. */
export function createCargo(world: RAPIER.World, position: Vector3) {
  const { x, y, z } = position
  if (![x, y, z].every(Number.isFinite)) throw RangeError('Cargo needs a finite spawn position')
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setCcdEnabled(true)
      .setAdditionalSolverIterations(5)
      .setLinearDamping(0.15)
      .setAngularDamping(0.65),
  )
  const { width, depth, height, clearance, deck } = cargoSize
  function part(cx: number, base: number, w: number, h: number, d: number, kg: number) {
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setTranslation(cx, base + h / 2, 0)
        .setMass(kg)
        .setFriction(1.06)
        .setRestitution(0),
      body,
    )
  }
  // Keep both pockets open across the entire depth. The forks can miss,
  // slide out under a load or push a skid if their spacing is wrong.
  for (const rail of skids) part(rail.x, 0, rail.width, clearance, depth, 4)
  part(0, clearance, width, deck, depth, 6)
  part(0, clearance + deck, width - 0.04, height - clearance - deck, depth - 0.04, 52)

  let disposed = false
  function reset() {
    if (disposed) throw Error('Cargo disposed')
    const zero = { x: 0, y: 0, z: 0 }
    body.resetForces(false)
    body.resetTorques(false)
    body.setLinvel(zero, false)
    body.setAngvel(zero, false)
    body.setRotation({ ...zero, w: 1 }, false)
    body.setTranslation({ x, y, z }, true)
  }
  function dispose() {
    if (disposed) return
    world.removeRigidBody(body)
    disposed = true
  }
  return { body, reset, dispose }
}
