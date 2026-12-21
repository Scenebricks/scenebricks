import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { beforeAll, expect, it, onTestFinished } from 'vitest'
import { createExcavator, capacity, type ExcavatorInput } from './index'
import { createSoil } from './soil'
import { example } from './example'

beforeAll(async () => {
  await RAPIER.init()
})
function rig(hz = 120) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = 1 / hz
  world.createCollider(RAPIER.ColliderDesc.cuboid(16, 0.1, 16).setTranslation(0, -0.1, 0))
  const machine = createExcavator(world)
  const soil = createSoil(new Vector3(0, 0, -5.85))
  world.step()
  onTestFinished(() => {
    machine.dispose()
    world.free()
  })
  function run(seconds: number, input: ExcavatorInput = {}) {
    for (let i = 0; i < Math.round(seconds * hz); i++) {
      machine.step(input, soil)
      world.step()
    }
  }
  return { world, machine, soil, run, s: machine.state }
}
it('turns in place and slews the house independently of the tracks', () => {
  const { s, run } = rig()
  run(0.5, { steer: 1 })
  expect(s.position.length()).toBe(0)
  expect(s.heading).toBeLessThan(-0.5)
  expect(s.leftTravel).toBeCloseTo(-s.rightTravel)
  const base = s.heading
  run(0.5, { swing: -1 })
  expect(s.heading).toBe(base)
  expect(s.yaw).toBeGreaterThan(0)
  run(0.5, { drive: 1 })
  expect(s.position.x).toBeGreaterThan(0.5)
  expect(s.position.z).toBeLessThan(-0.9)
  expect(s.pivot.distanceTo(s.elbow)).toBeCloseTo(3.6)
  expect(s.elbow.distanceTo(s.wrist)).toBeCloseTo(2.6)
  expect(s.tip.distanceTo(s.wrist)).toBeCloseTo(1.09)
})
it('accepts rate changes, rejects bad input atomically and respects fixed obstacles', () => {
  const { machine, world, s, run } = rig()
  machine.configure({ driveSpeed: 1 })
  expect(() => machine.configure({ driveSpeed: 3, slewRate: 0 })).toThrow()
  expect(() => machine.step({ drive: 1, boom: NaN })).toThrow()
  run(0.5, { drive: 1 })
  expect(s.position.z).toBeCloseTo(-0.5)
  world.createCollider(RAPIER.ColliderDesc.cuboid(3, 0.35, 0.08).setTranslation(0, 0.35, -3))
  world.step()
  run(1, { drive: 1 })
  expect(s.blocked).toBe(true)
  expect(s.position.z).toBeCloseTo(-1.12, 1)
  run(0.6, { drive: -1 })
  expect(s.blocked).toBe(false)
  world.timestep = 0.1
  expect(() => machine.step()).toThrow()
})
it('stops at the ground, can recover, and never creates soil in air', () => {
  const { s, run } = rig()
  run(2, { boom: -1 })
  expect(s.blocked).toBe(true)
  expect(s.tip.y).toBeGreaterThanOrEqual(0.02)
  run(2, { boom: 1 })
  expect(s.boom).toBeCloseTo(1.22)
  run(3, { curl: 1 })
  expect(s.bucket).toBe(-2.4)
  expect(s.load).toBe(0)
  run(3, { stick: 1 })
  expect(s.stick).toBeCloseTo(-0.65)
})
it.each([30, 60, 120])('conserves a scoop at %i Hz, then removes only owned bodies', (hz) => {
  const { world, machine, s, run, soil } = rig(hz)
  const count = world.bodies.len()
  run(0.6, { boom: -1 })
  expect(s.load).toBe(0)
  run(1.4, { curl: 1 })
  expect(s.load).toBe(capacity)
  expect(soil.initial - soil.remaining).toBe(s.load)
  run(0.9, { boom: 1 })
  run(1.4, { swing: 1 })
  expect(machine.clods.length).toBe(0)
  run(1.5, { curl: -1 })
  run(2)
  expect(machine.clods.length).toBe(capacity)
  expect(s.load).toBe(0)
  expect(s.dug).toBe(s.released)
  expect(
    machine.clods.every((b) => b.isDynamic() && b.translation().y < 1 && b.translation().x > 3),
  ).toBe(true)
  expect(world.bodies.len()).toBe(count + capacity)
  machine.reset()
  expect(world.bodies.len()).toBe(count)
  expect(machine.clods.length).toBe(0)
  expect(s.dug).toBe(0)
  expect(soil.initial - soil.remaining).toBe(capacity)
  soil.reset()
  expect(soil.remaining).toBe(soil.initial)
  machine.dispose()
  expect(world.bodies.len()).toBe(0)
  expect(world.colliders.len()).toBe(1)
  expect(() => machine.step()).toThrow()
})
it('stops the tracks at raised soil and permits reversing clear', () => {
  const { run, s } = rig()
  run(3, { drive: 1 })
  expect(s.blocked).toBe(true)
  expect(s.position.z).toBeGreaterThan(-3)
  expect(s.position.z).toBeLessThan(-1)
  run(0.5, { drive: -1 })
  expect(s.blocked).toBe(false)
})
it('picks up and resets using the standalone integration', async () => {
  const demo = await example()
  try {
    for (let i = 0; i < 72; i++) demo.tick({ boom: -1 })
    for (let i = 0; i < 168; i++) demo.tick({ curl: 1 })
    expect(demo.machine.state.load).toBe(capacity)
    demo.reset()
    expect(demo.machine.state.load).toBe(0)
    expect(demo.soil.remaining).toBe(demo.soil.initial)
  } finally {
    demo.dispose()
  }
})
