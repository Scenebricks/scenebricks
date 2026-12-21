import RAPIER from '@dimforge/rapier3d-compat'
import { InstancedMesh, Matrix4, Quaternion, Scene, Vector3 } from 'three'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { createPayload } from './payload'
import { createPayloadArt } from './demo/payload-art'

const worlds: RAPIER.World[] = []
beforeAll(async () => {
  await RAPIER.init()
})
afterEach(() => {
  for (const world of worlds.splice(0)) world.free()
})

function setup() {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  worlds.push(world)
  world.timestep = 1 / 120
  const origin = new Vector3(-2, 0.6, 3)
  const heading = 0.74
  const frame = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), heading)
  const inverse = frame.clone().invert()
  const local = (b: RAPIER.RigidBody) =>
    new Vector3().copy(b.translation()).sub(origin).applyQuaternion(inverse)
  world.createCollider(RAPIER.ColliderDesc.cuboid(25, 0.1, 25).setTranslation(0, origin.y - 0.1, 0))
  const hinge = new Vector3(0, 1.14, 2.35).applyQuaternion(frame).add(origin)
  const bed = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(hinge.x, hinge.y, hinge.z)
      .setRotation(frame),
  )
  function panel(x: number, y: number, z: number, w: number, h: number, d: number) {
    return world.createCollider(
      RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setTranslation(x, y, z)
        .setFriction(0.7),
      bed,
    )
  }
  panel(0, -0.075, -2.35, 3.4, 0.15, 4.7)
  for (const sign of [-1, 1]) panel(sign * 1.625, 0.55, -2.35, 0.15, 1.1, 4.7)
  panel(0, 0.55, -4.775, 3.4, 1.1, 0.15)
  const gate = panel(0, 0.55, 0.075, 3.4, 1.1, 0.15)
  const payload = createPayload(world, origin, heading)
  return { world, local, bed, frame, gate, payload }
}

describe('Dumper payload', () => {
  it('starts clear of the closed bed and all neighbouring rocks after rotating the truck', () => {
    const {
      bed,
      payload: { bodies },
    } = setup()
    expect(bodies.length).toBeGreaterThanOrEqual(50)
    expect(bodies.length).toBeLessThanOrEqual(78)
    const colliders = Array.from({ length: bed.numColliders() }, (_, i) => bed.collider(i))
    for (const body of bodies) {
      const current = body.collider(0)
      expect(body.isDynamic()).toBe(true)
      expect(colliders.some((c) => current.contactCollider(c, 0) !== null)).toBe(false)
      colliders.push(current)
    }
  })

  it('settles in a closed tub then pours over the open tail during a 59 degree lift', () => {
    const {
      world,
      local,
      bed,
      frame,
      gate,
      payload: { bodies },
    } = setup()
    for (let i = 0; i < 360; i++) world.step()
    for (const b of bodies) {
      const p = local(b)
      expect(Math.abs(p.x)).toBeLessThan(1.55)
      expect(Math.abs(p.z)).toBeLessThan(2.35)
      expect(p.y).toBeGreaterThan(1.14)
    }
    expect(bodies.some((b) => local(b).y + b.collider(0).roundRadius() > 2.24)).toBe(true)
    world.removeCollider(gate, true)
    const axis = new Vector3(1, 0, 0)
    for (let i = 1; i <= 300; i++) {
      const tilt = new Quaternion().setFromAxisAngle(axis, (((59 * Math.PI) / 180) * i) / 300)
      bed.setNextKinematicRotation(tilt.premultiply(frame))
      world.step()
    }
    for (let i = 0; i < 480; i++) world.step()
    const spilled = bodies.map(local)
    // A few stones roll back under this chassis-free fixture after clearing
    // the lip. Every stone must leave the tub and land below hinge height.
    expect(spilled.every((p) => p.y > 0 && p.y < 1.14)).toBe(true)
    expect(spilled.filter((p) => p.z > 2.35).length).toBeGreaterThan(bodies.length * 0.8)
  })

  it('synchronizes instances, restores all original poses and releases only its own bodies', () => {
    const { world, payload } = setup()
    const scene = new Scene()
    const art = createPayloadArt(scene, payload.bodies)
    const mesh = scene.children[0] as InstancedMesh
    expect(mesh.count).toBe(payload.bodies.length)
    const original = payload.bodies.map((b) => ({ p: b.translation(), q: b.rotation() }))
    payload.bodies[0].setLinvel({ x: 1, y: 3, z: -1 }, true)
    for (let i = 0; i < 12; i++) world.step()
    art.update()
    const matrix = new Matrix4()
    mesh.getMatrixAt(0, matrix)
    expect(new Vector3().setFromMatrixPosition(matrix)).toEqual(
      new Vector3().copy(payload.bodies[0].translation()),
    )
    payload.reset()
    for (const [i, b] of payload.bodies.entries()) {
      expect(b.translation()).toEqual(original[i].p)
      const restored = new Quaternion().copy(b.rotation()).normalize()
      expect(restored.angleTo(new Quaternion().copy(original[i].q).normalize())).toBeLessThan(1e-6)
      expect(b.linvel()).toMatchObject({ x: 0, y: 0, z: 0 })
      expect(b.angvel()).toMatchObject({ x: 0, y: 0, z: 0 })
    }
    payload.dispose()
    payload.dispose()
    expect(world.bodies.len()).toBe(1)
    expect(() => payload.reset()).toThrow(/disposed/)
  })

  it('resizes the same draw for a growing, replaced or emptied stream of smaller clods', () => {
    const { world, payload } = setup()
    const scene = new Scene()
    const clods: RAPIER.RigidBody[] = []
    const art = createPayloadArt(scene, clods, 12)
    const mesh = scene.children[0] as InstancedMesh
    expect(mesh.count).toBe(0)
    const small = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic())
    world.createCollider(RAPIER.ColliderDesc.roundCuboid(0.12, 0.11, 0.12, 0.04), small)
    clods.push(small)
    art.update()
    expect(mesh.count).toBe(1)
    const matrix = new Matrix4()
    mesh.getMatrixAt(0, matrix)
    expect(matrix.getMaxScaleOnAxis()).toBeCloseTo(0.16)
    clods[0] = payload.bodies[0]
    art.update()
    mesh.getMatrixAt(0, matrix)
    expect(matrix.getMaxScaleOnAxis()).toBeGreaterThan(0.22)
    clods.length = 0
    art.update()
    expect(mesh.visible).toBe(false)
    clods.push(...payload.bodies.slice(0, 12))
    art.update()
    expect(mesh.count).toBe(12)
    expect(mesh.visible).toBe(true)
    expect(scene.children).toHaveLength(1)
    clods.push(small)
    expect(() => art.update()).toThrow(/capacity/)
  })
})
