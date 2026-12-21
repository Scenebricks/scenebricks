import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils, Quaternion, Vector3 } from 'three'
import {
  createForklift,
  defaults,
  type ForkliftInput,
  type ForkliftSettings,
  type ForkliftSpawn,
} from './index'

const worlds: RAPIER.World[] = []

beforeAll(async () => {
  await RAPIER.init()
})

afterEach(() => {
  for (const world of worlds.splice(0)) world.free()
})

function setup(hz = 60, spawn?: ForkliftSpawn) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  worlds.push(world)
  world.timestep = 1 / hz
  const lift = createForklift(world, {}, spawn)
  function run(seconds: number, input: ForkliftInput = {}) {
    for (let i = 0; i < Math.round(seconds * hz); i++) {
      lift.step(input)
      world.step()
    }
    return lift.state
  }
  return { world, lift, run }
}

describe('Forklift', () => {
  it('accelerates along -Z, brakes against throttle and backs up at a reduced speed', () => {
    const { run } = setup()
    const s = run(0.25, { drive: 1 })
    expect(s.speed).toBeGreaterThan(0)
    expect(s.speed).toBeLessThan(defaults.speed)
    run(1, { drive: 2 })
    expect(s.speed).toBe(defaults.speed)
    expect(s.position.z).toBeCloseTo(-s.wheelTravel)
    const start = s.position.z
    run(0.5, { drive: 1, brake: true })
    expect(s.speed).toBe(0)
    expect(start - s.position.z).toBeLessThan(0.65)
    run(1.5, { drive: -1 })
    expect(s.speed).toBeLessThan(0)
    expect(-s.speed).toBeLessThan(defaults.speed)
    expect(s.position.z).toBeGreaterThan(start)
    expect(s.position.z).toBeCloseTo(-s.wheelTravel)
  })

  it('turns toward the right under forward drive and reverses yaw when backing up', () => {
    const { lift, run } = setup()
    const s = run(0.5, { steer: 1 })
    expect(s.steerAngle).toBeCloseTo(MathUtils.degToRad(defaults.steering))
    expect(s.heading).toBe(0)
    run(0.75, { drive: 1, steer: 1 })
    expect(s.heading).toBeLessThan(0)
    expect(s.position.x).toBeGreaterThan(0)
    lift.reset()
    run(0.75, { drive: -1, steer: 1 })
    expect(s.heading).toBeGreaterThan(0)
    expect(s.position.z).toBeGreaterThan(0)
    run(0.5)
    expect(s.steerAngle).toBe(0)
  })

  it('converges across 30, 60 and 120 Hz while steering, lifting and extending', () => {
    function drive(hz: number) {
      return setup(hz).run(2, { drive: 1, steer: 0.18, lift: 1, reach: 0.4 })
    }
    const reference = drive(120)
    expect(reference.speed).toBeLessThan(defaults.speed)
    for (const hz of [30, 60]) {
      const result = drive(hz)
      expect(result.position.distanceTo(reference.position)).toBeLessThan(0.04)
      expect(Math.abs(result.heading - reference.heading)).toBeLessThan(0.005)
      expect(Math.abs(result.height - reference.height)).toBeLessThan(0.02)
      expect(result.reach).toBeCloseTo(reference.reach)
    }
  })

  it('stops the fork tips short of a wall, ignores sensors and still permits lift and retreat', () => {
    const { world, run } = setup()
    world.createCollider(RAPIER.ColliderDesc.cuboid(2, 1, 0.1).setTranslation(0, 1, -3.1))
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(2, 1, 0.1).setTranslation(0, 1, -2.4).setSensor(true),
    )
    world.step()
    const s = run(2, { drive: 1 })
    expect(s.blocked).toBe(true)
    expect(s.speed).toBe(0)
    expect(s.tips[0].z).toBeGreaterThanOrEqual(-3)
    expect(s.tips[0].z).toBeLessThan(-2.95)
    const travel = s.wheelTravel
    run(0.35, { drive: 1, lift: 1 })
    expect(s.wheelTravel).toBe(travel)
    expect(s.height).toBeGreaterThan(0.4)
    run(0.5, { drive: -1 })
    expect(s.blocked).toBe(false)
    expect(s.wheelTravel).toBeLessThan(travel)
  })

  it('rejects reach into a fixed obstacle and forward tilt through the floor', () => {
    const { world, run } = setup()
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.6, 0.2, 0.1).setTranslation(0, 0.2, -2.3))
    world.step()
    const s = run(1, { reach: 1 })
    expect(s.blocked).toBe(true)
    expect(s.reach).toBeGreaterThan(0.3)
    expect(s.tips[0].z).toBeGreaterThanOrEqual(-2.2)
    run(1, { reach: -1, lift: -1 })
    expect(s.reach).toBe(0)
    run(0.5, { tilt: -1 })
    expect(s.blocked).toBe(true)
    expect(s.tips[0].y).toBeGreaterThanOrEqual(0.074)
    run(0.5, { level: true })
    expect(s.blocked).toBe(false)
    expect(s.tilt).toBe(0)
  })

  it('honors updated speeds, steering lock and hydraulic rates', () => {
    const { lift, run } = setup()
    lift.configure({
      speed: 1,
      steering: 30,
      liftRate: 0.5,
      tiltRate: 6,
      spreadRate: 0.12,
      reachRate: 0.3,
    })
    const s = run(1, { drive: 1, steer: 1 })
    expect(s.steerAngle).toBeCloseTo(Math.PI / 6)
    expect(s.speed).toBe(1)
    run(1, { lift: 1, tilt: 1, spread: 1, reach: 1 })
    expect(s.liftSpeed).toBeCloseTo(0.5)
    expect(s.tilt).toBeCloseTo(MathUtils.degToRad(6))
    expect(s.reach).toBeCloseTo(0.3)
    expect(s.spread).toBeCloseTo(0.78)
  })

  it('saturates every actuator, levels the forks and reaches the upper storage tier', () => {
    const { run } = setup()
    const s = run(6, { lift: 1, tilt: 1, spread: 1, reach: 1 })
    expect(s).toMatchObject({ height: 4.95, spread: 1.08, reach: 0.78, liftSpeed: 0 })
    expect(s.tilt).toBeCloseTo(MathUtils.degToRad(12))
    run(2, { tilt: -1 })
    expect(s.tilt).toBeCloseTo(MathUtils.degToRad(-7))
    run(1, { level: true })
    expect(s.tilt).toBe(0)
    expect(s.tips[0].y).toBeCloseTo(4.95)
    expect(s.tips[0].z).toBeCloseTo(-2.65)
    run(6, { lift: -1, spread: -1, reach: -1 })
    expect(s).toMatchObject({ height: 0.1, spread: 0.32, reach: 0, liftSpeed: 0 })
  })

  it('matches both moving physical blades to the published tips and fork center', () => {
    const { world, run } = setup()
    const s = run(1, { drive: 0.6, steer: 0.4, lift: 1, tilt: 0.5, spread: 0.6, reach: 0.5 })
    const tips: Vector3[] = []
    world.forEachCollider((collider) => {
      const half = collider.halfExtents()
      if (!half || Math.abs(half.z - 0.58) > 0.001) return
      const { x, y, z, w } = collider.rotation()
      const { x: px, y: py, z: pz } = collider.translation()
      tips.push(
        new Vector3(0, half.y, -half.z)
          .applyQuaternion(new Quaternion(x, y, z, w))
          .add(new Vector3(px, py, pz)),
      )
    })
    expect(tips).toHaveLength(2)
    tips.sort((a, b) => a.x - b.x)
    for (const [i, tip] of tips.entries()) expect(tip.distanceTo(s.tips[i])).toBeLessThan(1e-5)
    expect(tips[0].distanceTo(tips[1])).toBeCloseTo(s.spread)
    const midpoint = tips[0].clone().lerp(tips[1], 0.5)
    expect(midpoint.distanceTo(s.forkCenter)).toBeCloseTo(0.58)
  })

  it('lifts a free body on both forks and excludes a second load supported by one fork', () => {
    const { world, lift, run } = setup()
    function load(x: number, z: number, halfWidth: number) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 0.32, z))
      world.createCollider(RAPIER.ColliderDesc.cuboid(halfWidth, 0.14, 0.16), body)
      return body
    }
    const crate = load(0, -1.5, 0.48)
    const small = load(0.33, -1.04, 0.045)
    run(0.5)
    expect(lift.supported().map((body) => body.handle)).toEqual([crate.handle])
    run(1, { lift: 1 })
    const s = run(0.25)
    expect(crate.translation().y).toBeCloseTo(s.height + 0.14)
    expect(small.translation().y).toBeCloseTo(s.height + 0.14)
    expect(lift.supported().map((body) => body.handle)).toEqual([crate.handle])
    lift.reset()
    run(0.1)
    expect(lift.supported()).toHaveLength(0)
    expect(crate.linvel().y).toBeLessThan(0)
  })

  it('releases a sleeping load onto a fixed pedestal even when Rapier retains contact pairs', () => {
    const { world, lift, run } = setup()
    // The pedestal fits between the blades, leaving a 6 cm air gap at full descent.
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.14, 0.08, 0.2).setTranslation(0, 0.08, -1.3))
    const load = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 0.32, -1.3))
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.48, 0.14, 0.22), load)
    run(0.5)
    expect(lift.supported()).toHaveLength(0)
    run(0.6, { lift: 1 })
    run(3)
    expect(load.isSleeping()).toBe(true)
    expect(lift.supported().map((body) => body.handle)).toEqual([load.handle])
    run(0.8, { lift: -1 })
    run(2)
    expect(load.translation().y).toBeCloseTo(0.3)
    expect(lift.state.height).toBeCloseTo(0.1)
    expect(lift.supported()).toHaveLength(0)
  })

  it('restores the original spawn, clears motion and disposes only its own bodies', () => {
    const position = new Vector3(1, 0, 2)
    const { world, lift, run } = setup(60, { position, heading: Math.PI / 2, height: 1, spread: 0.7 })
    position.set(8, 8, 8)
    const host = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    run(0.75, { drive: 1, steer: 1, lift: 1, tilt: 1, spread: 1, reach: 1 })
    const s = lift.reset()
    world.step()
    expect(s.position).toEqual(new Vector3(1, 0, 2))
    expect(s.forkCenter.x).toBeCloseTo(-0.29)
    expect(s).toMatchObject({
      heading: Math.PI / 2,
      height: 1,
      spread: 0.7,
      reach: 0,
      tilt: 0,
      steerAngle: 0,
      speed: 0,
      wheelTravel: 0,
      liftSpeed: 0,
      blocked: false,
    })
    lift.dispose()
    lift.dispose()
    expect(world.bodies.len()).toBe(1)
    expect(host.isValid()).toBe(true)
    expect(world.colliders.len()).toBe(0)
    for (const op of [
      () => lift.step(),
      () => lift.configure({}),
      () => lift.reset(),
      () => lift.supported(),
    ])
      expect(op).toThrow(/disposed/)
  })

  it('rejects invalid settings, poses, inputs and timesteps without partial updates or leaked bodies', () => {
    const { world, lift, run } = setup()
    const count = world.bodies.len()
    expect(() => createForklift(world, {}, { height: 6 })).toThrow(RangeError)
    expect(world.bodies.len()).toBe(count)
    expect(() => lift.reset({ position: new Vector3(0, NaN, 0) })).toThrow(RangeError)
    expect(() => lift.configure({ speed: 1, steering: 90 })).toThrow(RangeError)
    expect(() => lift.configure({ boost: true } as unknown as ForkliftSettings)).toThrow(RangeError)
    expect(() => lift.step({ drive: 1, reach: Infinity })).toThrow(RangeError)
    expect(() => lift.step({ level: 1 } as unknown as ForkliftInput)).toThrow(RangeError)
    expect(lift.state.speed).toBe(0)
    expect(run(2, { drive: 1 }).speed).toBe(defaults.speed)
    world.timestep = 1 / 20
    expect(() => lift.step()).toThrow(/timestep/)
  })
})
