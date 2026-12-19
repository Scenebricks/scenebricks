import { beforeAll, afterEach, describe, expect, it } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { createSkateboard, type SkateInput } from './index'

const worlds: RAPIER.World[] = []
beforeAll(async () => {
  await RAPIER.init()
})
afterEach(() => {
  for (const w of worlds.splice(0)) w.free()
})

function setup(bank = false) {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  worlds.push(world)
  world.createCollider(RAPIER.ColliderDesc.cuboid(100, 1, 100).setTranslation(0, -1, 0))
  if (bank) {
    const vertices = [-2, 0, -8, 2, 0, -8, -2, 1.2, -11, 2, 1.2, -11]
    world.createCollider(
      RAPIER.ColliderDesc.trimesh(new Float32Array(vertices), new Uint32Array([0, 1, 2, 2, 1, 3])),
    )
  }
  world.step()
  return createSkateboard(world)
}

function run(
  skater: ReturnType<typeof createSkateboard>,
  seconds: number,
  input: SkateInput = {},
  hz = 60,
) {
  for (let n = 0; n < Math.round(seconds * hz); n++) skater.advance(1 / hz, input)
  return skater.state
}

describe('Skateboard', () => {
  it('accelerates in strokes, coasts and brakes without reversing', () => {
    const skater = setup()
    expect(skater.state.grounded).toBe(true)
    expect(run(skater, 0.08, { push: 1 }).speed).toBe(0)
    expect(run(skater, 0.4, { push: 1 }).speed).toBeCloseTo(2.2, 1)
    const peak = run(skater, 3, { push: 1 }).speed
    expect(peak).toBeGreaterThan(7)
    expect(peak).toBeLessThanOrEqual(8.25)
    expect(run(skater, 1).speed).toBeCloseTo(peak - 0.72)
    expect(run(skater, 1, { brake: 1 }).speed).toBe(0)
  })
  it('mirrors left and right turns, then releases steering pressure', () => {
    const left = setup(),
      right = setup()
    run(left, 2, { push: 1 })
    run(right, 2, { push: 1 })
    run(left, 0.5, { steer: -1 })
    run(right, 0.5, { steer: 1 })
    expect(left.state.position.x).toBeLessThan(-0.5)
    expect(left.state.position.x).toBeCloseTo(-right.state.position.x)
    expect(left.state.lean).toBeLessThan(-0.5)
    expect(Math.abs(run(left, 0.6).lean)).toBeLessThan(0.005)
  })
  it('charges on hold and pops only on release, preserving travel', () => {
    const skater = setup()
    run(skater, 1, { push: 1 })
    const speed = run(skater, 0.5, { ollie: true }).speed
    expect(skater.state.charge).toBe(1)
    expect(skater.state.grounded).toBe(true)
    run(skater, 1 / 120, {}, 120)
    expect(skater.state.velocity.y).toBeCloseTo(5.32)
    expect(skater.state.speed).toBeCloseTo(speed, 1)
    expect(run(skater, 0.37).position.y).toBeGreaterThan(1)
    expect(run(skater, 0.5).grounded).toBe(true)
    run(skater, 1 / 120, { ollie: true }, 120)
    expect(run(skater, 0.2).position.y).toBeLessThan(0.4)
  })
  it('launches off a Rapier bank, coasts past its lip and reconnects on flat ground', () => {
    const skater = setup(true)
    let onBank = false,
      launched = false,
      apex = 0
    for (let n = 0; n < 4 * 120; n++) {
      const state = skater.advance(1 / 120, { push: 1 })
      if (state.grounded && state.position.y > 0.9 && state.normal.y < 1) onBank = true
      if (onBank && !state.grounded && state.velocity.y > 0) launched = true
      apex = Math.max(apex, state.position.y)
    }
    expect(onBank && launched).toBe(true)
    expect(apex).toBeGreaterThan(1.3)
    expect(skater.state.position.z).toBeLessThan(-15)
    expect(skater.state.grounded).toBe(true)
    expect(skater.state.position.y).toBeCloseTo(0)
  })
  it('turns away from a solid ramp back without passing through', () => {
    const skater = setup()
    const world = worlds.at(-1)!
    world.createCollider(RAPIER.ColliderDesc.cuboid(2, 1, 0.1).setTranslation(0, 1, -5))
    world.step()
    let closest = 0
    for (let n = 0; n < 240; n++) {
      const z = skater.advance(1 / 120, { push: 1 }).position.z
      closest = Math.min(closest, z)
    }
    expect(closest).toBeGreaterThan(-4.9)
    expect(closest).toBeLessThan(-4.5)
    expect(skater.state.velocity.z).toBeGreaterThan(0)
  })
  it('uses the same 120 Hz steps at different frame rates and resets exactly', () => {
    const a = setup(),
      b = setup()
    for (const hz of [30, 144]) {
      run(a, 2, { push: 1 }, hz)
      run(a, 0.5, { steer: 1 }, hz)
      run(b, 2, { push: 1 })
      run(b, 0.5, { steer: 1 })
      expect(a.state).toEqual(b.state)
      a.reset()
      b.reset()
      expect(a.state.position.length()).toBeLessThan(0.001)
      expect(a.state.speed).toBe(0)
      expect(a.state.lean).toBe(0)
    }
  })
  it('applies live settings and rejects bad values without poisoning future frames', () => {
    const skater = setup()
    skater.configure({ pushSpeed: 4 })
    expect(() => skater.configure({ braking: NaN })).toThrow()
    expect(() => skater.advance(1 / 60, { steer: NaN })).toThrow()
    expect(() => skater.advance(-1)).toThrow()
    expect(run(skater, 3, { push: 1 }).speed).toBeLessThanOrEqual(4)
    skater.dispose()
    expect(() => skater.advance(1 / 60)).toThrow(/disposed/)
  })
})
