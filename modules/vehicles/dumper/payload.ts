import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'

const up = new Vector3(0, 1, 0)
const layers = [
  // columns, rows, cell width and depth in metres
  [5, 8, 0.61, 0.575],
  [4, 7, 0.67, 0.62],
  [2, 4, 0.79, 0.74],
]

/** Optional loose load. Position is the ground under the level bed centre.
 * The host owns the truck, gate, ground and fixed-step world. */
export function createPayload(world: RAPIER.World, position: Vector3, heading: number) {
  if (![position.x, position.y, position.z, heading].every(Number.isFinite))
    throw RangeError('Invalid payload pose')
  const frame = new Quaternion().setFromAxisAngle(up, heading)
  const rocks: { body: RAPIER.RigidBody; start: Vector3; rotation: Quaternion }[] = []
  let seed = 173
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296

  for (const [level, [cols, rows, dx, dz]] of layers.entries()) {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const yaw = (random() - 0.5) * (level + 0.35) + (Math.floor(random() * 4) * Math.PI) / 2
        const c = Math.abs(Math.cos(yaw)),
          s = Math.abs(Math.sin(yaw))
        const radius = 0.16 + random() * 0.042
        const x = 0.26 + random() * 0.037 - radius
        const z = 0.25 + random() * 0.039 - radius
        const halfHeight = 0.223 + random() * 0.038
        // Fit the rotated core plus its rounded border inside a disjoint slot.
        const width = x * c + z * s,
          depth = x * s + z * c
        const fit = Math.min(1, (dx / 2 - radius - 0.006) / width, (dz / 2 - radius - 0.006) / depth)
        const start = new Vector3(
          (i + 0.5 - cols / 2) * dx + (random() - 0.5) * (dx - 2 * (width * fit + radius + 0.006)),
          1.15 + level * 0.535 + halfHeight,
          (j + 0.5 - rows / 2) * dz + (random() - 0.5) * (dz - 2 * (depth * fit + radius + 0.006)),
        )
          .applyQuaternion(frame)
          .add(position)
        const rotation = new Quaternion().setFromAxisAngle(up, heading + yaw)
        const body = world.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(start.x, start.y, start.z)
            .setRotation(rotation)
            .setLinearDamping(0.15)
            .setAngularDamping(1.1),
        )
        world.createCollider(
          RAPIER.ColliderDesc.roundCuboid(x * fit, halfHeight - radius, z * fit, radius)
            .setFriction(0.7)
            .setRestitution(0.025)
            .setDensity(1450),
          body,
        )
        rocks.push({ body, start, rotation })
      }
    }
  }
  const bodies: readonly RAPIER.RigidBody[] = rocks.map(({ body }) => body)
  let disposed = false
  function reset() {
    if (disposed) throw Error('Payload disposed')
    const zero = { x: 0, y: 0, z: 0 }
    for (const { body, start, rotation } of rocks) {
      body.resetForces(false)
      body.resetTorques(false)
      body.setLinvel(zero, false)
      body.setAngvel(zero, false)
      body.setRotation(rotation, false)
      body.setTranslation(start, true)
    }
  }
  function dispose() {
    if (disposed) return
    disposed = true
    for (const body of bodies) world.removeRigidBody(body)
  }
  return { bodies, reset, dispose }
}
