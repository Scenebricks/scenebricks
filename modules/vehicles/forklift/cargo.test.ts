import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { beforeAll, expect, it, onTestFinished } from 'vitest'
import { cargoSize, createCargo } from './cargo'

beforeAll(async () => {
  await RAPIER.init()
})

function bay(spread = 0.66) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = 1 / 120
  onTestFinished(() => world.free())
  world.createCollider(RAPIER.ColliderDesc.cuboid(10, 0.1, 10).setTranslation(0, -0.1, 0))
  let y = 0.12,
    z = 2
  const forks = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, y, z),
  )
  for (const side of [-1, 1])
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.06, 0.03, 0.58)
        .setTranslation((side * spread) / 2, 0, 0)
        .setFriction(0.95),
      forks,
    )
  function move(height: number, depth: number, frames = 120) {
    for (let i = 1; i <= frames; i++) {
      const t = 0.5 - 0.5 * Math.cos((Math.PI * i) / frames)
      forks.setNextKinematicTranslation({ x: 0, y: y + t * (height - y), z: z + t * (depth - z) })
      world.step()
    }
    y = height
    z = depth
  }
  return { world, move }
}

it('enters both pockets, lifts, carries, stacks and backs out without a joint', () => {
  const { world, move } = bay()
  const top = createCargo(world, new Vector3()).body
  const base = createCargo(world, new Vector3(0, 0, -2.4)).body
  move(0.12, 0)
  expect(top.translation().z).toBeCloseTo(0, 2)
  move(1.52, 0, 180)
  expect(top.translation().y).toBeCloseTo(1.52 + 0.03 - cargoSize.clearance, 2)
  move(1.52, -2.4, 240)
  expect(top.translation().z).toBeCloseTo(-2.4, 1)
  move(1.22, -2.4)
  move(1.22, 0, 180)
  move(1.22, 0, 240)
  expect(top.translation().y).toBeCloseTo(cargoSize.height, 2)
  expect(base.translation().y).toBeCloseTo(0, 2)
  expect(top.translation().z).toBeCloseTo(base.translation().z, 1)
  expect(top.rotation().w).toBeCloseTo(1, 2)
})

it('pushing into the skids with wide forks moves the load instead of attaching', () => {
  const { world, move } = bay(1.08)
  const cargo = createCargo(world, new Vector3())
  move(0.12, 0, 240)
  expect(cargo.body.translation().z).toBeLessThan(-0.65)
  expect(cargo.body.translation().y).toBeCloseTo(0, 2)
})

it('restores the original bottom center and clears impulses without touching the host world', () => {
  const { world, move } = bay()
  const spawn = new Vector3(3, 2, 2)
  const load = createCargo(world, spawn)
  const { body } = load
  spawn.setScalar(0)
  expect(body.mass()).toBeCloseTo(70)
  body.addForce({ x: 100, y: 0, z: 0 }, true)
  body.addTorque({ x: 0, y: 100, z: 0 }, true)
  move(0.12, 0, 60)
  expect(body.translation().x).toBeGreaterThan(3)
  load.reset()
  expect(body.translation()).toMatchObject({ x: 3, y: 2, z: 2 })
  expect(body.rotation().w).toBe(1)
  expect(body.linvel()).toMatchObject({ x: 0, y: 0, z: 0 })
  expect(body.angvel()).toMatchObject({ x: 0, y: 0, z: 0 })
  world.step()
  expect(body.linvel().x).toBe(0)
  expect(body.angvel().y).toBe(0)
  load.dispose()
  load.dispose()
  expect(body.isValid()).toBe(false)
  expect(world.bodies.len()).toBe(1)
  expect(() => load.reset()).toThrow(/disposed/)
  expect(() => createCargo(world, new Vector3(NaN, 0, 0))).toThrow(/finite/)
})
