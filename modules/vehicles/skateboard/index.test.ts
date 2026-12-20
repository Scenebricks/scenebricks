import { beforeAll, afterEach, describe, expect, it } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { Scene, Vector3 } from 'three'
import { createSkateboard, defaults, type SkateInput } from './index'
import { createSkateChase } from './chase'
import { createRider } from './rider'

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
  it('plants the pushing foot on flat ground and returns it to the deck', () => {
    const board = setup()
    const rider = createRider()
    const rear = rider.root.getObjectByName('Rear foot')!
    const front = rider.root.getObjectByName('Front foot')!
    const point = new Vector3()
    let plant: Vector3 | undefined
    let samples = 0,
      contacts = 0,
      lift = 0
    for (let i = 0; i < 116; i++) {
      const state = board.advance(1 / 120, { push: 1 })
      rider.pose(state)
      expect(front.position.y).toBeCloseTo(0.186)
      if (state.motion.planted) {
        rear.getWorldPosition(point)
        if (!plant) {
          plant = point.clone()
          contacts++
        }
        expect(point.distanceTo(plant)).toBeLessThan(0.001)
        expect(point.y).toBeCloseTo(0.0745, 4)
        expect(point.x).toBeLessThan(-0.2)
        samples++
      } else {
        plant = undefined
        if (contacts > 0) lift = Math.max(lift, rear.position.y)
      }
    }
    expect(contacts).toBe(2)
    expect(samples).toBeGreaterThan(25)
    expect(lift).toBeGreaterThan(0.32)
    expect(rear.position.y).toBeCloseTo(0.186, 2)
    expect(rear.position.z).toBeCloseTo(0.223, 2)
    rider.dispose()
    board.dispose()
  })

  it('leads with the front foot, levels at the apex and compresses after touchdown', () => {
    const board = setup()
    const rider = createRider()
    const front = rider.root.getObjectByName('Front foot')!
    const rear = rider.root.getObjectByName('Rear foot')!
    const hips = rider.root.getObjectByName('Hips')!
    const phases = new Set<string>()
    const a = new Vector3(),
      b = new Vector3()
    let touchdown = 0,
      compressed = Infinity,
      extension = 0,
      peak = 0
    for (let i = 0; i < 230; i++) {
      const state = board.advance(1 / 120, { ollie: i < 60 })
      rider.pose(state)
      const { phase, nose } = state.motion
      phases.add(phase)
      if (phase === 'pop') {
        extension = Math.max(extension, front.getWorldPosition(a).y - rear.getWorldPosition(b).y)
      }
      if (state.position.y > peak) {
        peak = state.position.y
        if (state.velocity.y < 0.2) expect(nose).toBeCloseTo(0)
      }
      if (phase === 'land') {
        touchdown ||= hips.position.y
        compressed = Math.min(compressed, hips.position.y)
      }
    }
    expect([...phases]).toEqual(['load', 'pop', 'float', 'descend', 'land', 'ride'])
    expect(peak).toBeGreaterThan(1)
    expect(extension).toBeGreaterThan(0.2)
    expect(compressed).toBeLessThan(touchdown - 0.09)
    expect(hips.position.y).toBeCloseTo(0.964, 2)
    rider.dispose()
    board.dispose()
  })

  it('scales the landing with impact speed, clears a cancelled push and resets the rig', () => {
    const board = setup()
    function peakImpact(charge: number) {
      board.reset()
      run(board, charge, { ollie: true })
      let peak = 0
      for (let i = 0; i < 145; i++) peak = Math.max(peak, board.advance(1 / 120).motion.impact)
      return peak
    }
    expect(peakImpact(0.5)).toBeGreaterThan(peakImpact(0.05) + 0.3)
    board.reset()
    const start = { ...board.state.motion }
    run(board, 0.18, { push: 1 })
    expect(board.state.motion.planted).toBe(true)
    expect(board.advance(1 / 120, { brake: 1 }).motion.planted).toBe(false)
    run(board, 0.3, { ollie: true })
    run(board, 0.12)
    expect(board.state.motion.nose).toBeGreaterThan(0.3)
    board.reset()
    expect(board.state.motion).toEqual(start)
    const scene = new Scene()
    const rider = createRider()
    scene.add(rider.root)
    rider.pose(board.state)
    rider.dispose()
    rider.dispose()
    expect(scene.children).toHaveLength(0)
    expect(() => rider.pose(board.state)).toThrow(/disposed/)
    board.dispose()
  })
  it('accelerates in strokes, coasts and brakes without reversing', () => {
    const skater = setup()
    expect(skater.state.grounded).toBe(true)
    expect(run(skater, 0.08, { push: 1 }).speed).toBe(0)
    expect(run(skater, 0.4, { push: 1 }).speed).toBeCloseTo(2.2, 1)
    const peak = run(skater, 3, { push: 1 }).speed
    expect(peak).toBeGreaterThan(7)
    expect(peak).toBeLessThanOrEqual(defaults.pushSpeed)
    expect(run(skater, 1).speed).toBeCloseTo(peak - 0.72)
    expect(run(skater, 1, { brake: 1 }).speed).toBe(0)
  })
  it('builds speed through a full carve, diagonal stick input and a tuck', () => {
    const board = setup()
    for (const input of [
      { push: 1, steer: 1 },
      { push: Math.SQRT1_2, steer: -Math.SQRT1_2 },
      { push: 1, tuck: true },
    ]) {
      board.reset()
      let top = 0
      for (let i = 0; i < 360; i++) top = Math.max(top, board.advance(1 / 120, input).speed)
      expect(top).toBeLessThanOrEqual(defaults.pushSpeed)
      expect(board.state.speed).toBeGreaterThan(8)
      if (input.steer) expect(board.state.heading * Math.sign(input.steer)).toBeGreaterThan(Math.PI)
    }
    board.configure({ pushSpeed: 8.25 })
    board.reset()
    for (let i = 0; i < 360; i++)
      expect(board.advance(1 / 120, { push: 1 }).speed).toBeLessThanOrEqual(8.25)
  })
  it('can steer at speed and tighten the turn with grip', () => {
    const board = setup()
    function carve(grip: number) {
      board.configure({ grip })
      board.reset()
      run(board, 3, { push: 1 })
      return run(board, 0.5, { push: 1, steer: 1 }).heading
    }
    const angle = carve(defaults.grip)
    expect(angle).toBeGreaterThan(0.7)
    expect(carve(10.6)).toBeLessThan(angle * 0.8)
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
  it('launches a spin and flip at an open bank lip without an ollie or trajectory change', () => {
    const regular = setup(true)
    const trick = setup(true)
    trick.advance(0, { spin: -180, flip: 'Heelflip' })
    let rotating = false
    for (let i = 0; i < 480; i++) {
      const reference = regular.advance(1 / 120, { push: 1 })
      const sample = trick.advance(1 / 120, { push: 1 })
      expect(sample.position).toEqual(reference.position)
      expect(sample.heading).toBe(reference.heading)
      if (sample.spin.yaw < -0.5 && sample.air.active === 'Heelflip') rotating = true
    }
    expect(rotating).toBe(true)
    expect(trick.state.spin).toMatchObject({ count: 1, landed: -180, switched: true })
    expect(trick.state.air).toMatchObject({ count: 1, landed: 'Heelflip' })
  })
  it('follows a rollback down a bank, then keeps looking downhill on the next push', () => {
    const board = setup(true)
    const chase = createSkateChase()
    let uphill = 0,
      downhill = 0
    for (let i = 0; i < 240; i++) {
      const state = board.advance(1 / 60, { push: i < 60 ? 1 : 0 })
      const previous = chase.heading
      const heading = chase.follow(1 / 60, state)
      expect(Math.abs(heading - previous)).toBeLessThan(0.12)
      if (state.velocity.z < 0) {
        uphill = Math.max(uphill, state.position.y)
        expect(heading).toBeCloseTo(0)
      }
      if (state.velocity.z > 0) downhill = Math.max(downhill, Math.abs(heading))
    }
    expect(uphill).toBeGreaterThan(0.25)
    expect(downhill).toBeCloseTo(Math.PI, 2)
    expect(board.state.heading).toBeCloseTo(0)
    let facing = 0
    for (let i = 0; i < 60; i++) {
      const state = board.advance(1 / 60, { push: 1 })
      expect(Math.abs(chase.follow(1 / 60, state))).toBeCloseTo(Math.PI, 2)
      const next = state.heading - state.motion.revert
      expect(Math.abs(next - facing)).toBeLessThan(0.3)
      if (state.motion.revert) expect(state.motion.planted).toBe(false)
      facing = next
    }
    expect(facing).toBeCloseTo(Math.PI)
    expect(board.state.heading).toBeCloseTo(Math.PI)
    expect(board.state.velocity.z).toBeGreaterThan(4)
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
