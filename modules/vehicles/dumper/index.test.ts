import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils, Quaternion, Vector3 } from 'three'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import {
  createDumper,
  defaults,
  maxGate,
  maxSteer,
  maxTip,
  type DumperInput,
  type DumperSettings,
  type DumperSpawn,
} from './index'
import { createPayload } from './payload'

const worlds: RAPIER.World[] = []
beforeAll(async () => {
  await RAPIER.init()
})
afterEach(() => {
  for (const world of worlds.splice(0)) world.free()
})

function setup(hz = 60, spawn?: DumperSpawn) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  worlds.push(world)
  world.timestep = 1 / hz
  world.createCollider(RAPIER.ColliderDesc.cuboid(100, 0.1, 100).setTranslation(0, -0.1, 0))
  const truck = createDumper(world, {}, spawn)
  function run(seconds: number, input: DumperInput = {}) {
    for (let i = 0; i < Math.round(seconds * hz); i++) {
      truck.step(input)
      world.step()
    }
    return truck.state
  }
  return { world, truck, run }
}

describe('Articulated dumper', () => {
  it('accelerates along -Z, coasts to a stop and brakes faster than coasting', () => {
    const { truck, run } = setup()
    const s = run(1, { drive: 1 })
    expect(s.speed).toBeCloseTo(defaults.acceleration)
    expect(s.position.z).toBeLessThan(-1)
    expect(s.frontTravel).toBeCloseTo(-s.position.z)
    run(0.5)
    expect(s.speed).toBeGreaterThan(0)
    run(0.5)
    expect(s.speed).toBe(0)
    const coast = s.frontTravel
    truck.reset()
    run(1, { drive: 1 })
    run(0.55, { drive: 1, brake: true })
    expect(s.speed).toBe(0)
    expect(s.braking).toBe(true)
    expect(s.frontTravel).toBeLessThan(coast)
    run(2, { drive: -1 })
    expect(s.speed).toBeLessThan(0)
    expect(-s.speed).toBeLessThan(defaults.driveSpeed)
    expect(s.position.z).toBeGreaterThan(0)
  })

  it('articulates at rest, turns right under forward power and reverses yaw when backing', () => {
    const { truck, run } = setup()
    const s = run(1, { steer: 1 })
    expect(s.articulation).toBeCloseTo(-MathUtils.degToRad(36))
    expect(s.position.length()).toBe(0)
    expect(s.cab.x).toBeGreaterThan(0)
    run(1.5, { drive: 1, steer: 1 })
    expect(s.heading).toBeLessThan(0)
    expect(s.position.x).toBeGreaterThan(0)
    expect(s.leftTravel).toBeGreaterThan(s.rightTravel)
    expect(s.rightTravel).toBeGreaterThan(0)
    truck.reset()
    run(1.5, { drive: -1, steer: 1 })
    expect(s.heading).toBeGreaterThan(0)
    expect(s.position.z).toBeGreaterThan(0)
    expect(s.leftTravel).toBeLessThan(s.rightTravel)
    run(1)
    expect(s.articulation).toBe(0)
  })

  it('converges across 30, 60 and 120 Hz for a two-second powered turn', () => {
    const turn = (hz: number) => setup(hz).run(2, { drive: 1, steer: 0.54 })
    const reference = turn(120)
    for (const hz of [30, 60]) {
      const s = turn(hz)
      expect(s.position.distanceTo(reference.position)).toBeLessThan(0.08)
      expect(Math.abs(s.heading - reference.heading)).toBeLessThan(0.006)
      expect(s.speed).toBeCloseTo(reference.speed)
    }
  })

  it('brakes before tipping, opens the gate, limits raised travel and closes on descent', () => {
    const { run } = setup()
    const s = run(1, { drive: 1 })
    run(0.3, { tip: 1, drive: 1 })
    expect(s.braking).toBe(true)
    expect(s.speed).toBeGreaterThan(0)
    expect(s.tip).toBe(0)
    expect(s.gate).toBe(0)
    run(0.7, { tip: 1, drive: 1 })
    expect(s.speed).toBe(0)
    expect(s.tip).toBeGreaterThan(0)
    expect(s.gate).toBeGreaterThan(0)
    expect(s.gate).toBeLessThan(maxGate)
    run(3, { tip: 1 })
    expect(s.tip).toBeCloseTo(MathUtils.degToRad(59))
    expect(s.gate).toBeCloseTo(MathUtils.degToRad(140))
    run(1, { drive: 1 })
    expect(s.speed).toBe(1)
    run(1, { drive: -1 })
    expect(s.speed).toBe(-1)
    run(3, { tip: -1 })
    expect(s.speed).toBe(0)
    expect(s.tip).toBe(0)
    expect(s.gate).toBe(0)
  })

  it('keeps the cab and tip pins in the yawed frame as the gate hinge slides up and back', () => {
    const position = new Vector3(-2, 0.36, 5)
    const { world, truck, run } = setup(60, { position, heading: Math.PI / 2 })
    const s = run(1, { tip: 1, steer: -1 })
    expect(s.pivot.distanceTo(new Vector3(-4.93, 0.36, 5))).toBeLessThan(1e-6)
    expect(s.hinge.distanceTo(new Vector3(0.35, 1.5, 5))).toBeLessThan(1e-6)
    expect(s.cab.distanceTo(s.pivot)).toBeCloseTo(Math.hypot(2.145, 1.66))
    expect(s.cab.z).toBeGreaterThan(s.pivot.z)
    expect(s.bedCenter.y - s.hinge.y).toBeCloseTo(2.35 * Math.sin(s.tip))
    const localToWorld = (x: number, y: number, z: number) =>
      new Vector3(x, y, z).applyQuaternion(s.bedRotation).add(s.bedCenter)
    expect(truck.inBed(localToWorld(1.54, 0.8, -2.34))).toBe(true)
    expect(truck.inBed(localToWorld(1.56, 0.8, 0))).toBe(false)
    expect(truck.inBed(localToWorld(0, 0.8, 2.36))).toBe(false)
    expect(truck.inBed(localToWorld(0, -0.1, 0))).toBe(false)
    run(1, { openGate: true })
    expect(s.gate).toBe(maxGate)
    expect(s.gateHinge.distanceTo(localToWorld(0, 1.88, 2.665))).toBeLessThan(1e-6)
    // Confirm the live Rapier gate follows the hinge instead of rotating at its center.
    const axis = new Vector3(1, 0, 0)
    const opening = new Quaternion().setFromAxisAngle(axis, -s.gate)
    const center = new Vector3(0, -0.55, 0)
      .applyQuaternion(opening)
      .applyQuaternion(s.bedRotation)
      .add(s.gateHinge)
    const gates: RAPIER.Collider[] = []
    world.forEachCollider((c) => {
      const half = c.halfExtents()
      if (half && half.x > 1.69 && half.y > 0.54 && half.z < 0.08 && c.parent()?.numColliders() === 1)
        gates.push(c)
    })
    expect(gates).toHaveLength(1)
    expect(center.distanceTo(gates[0].translation())).toBeLessThan(1e-5)
  })

  it('stops the cab against a fixed wall, ignores sensors and can reverse clear', () => {
    const { world, run } = setup()
    world.createCollider(RAPIER.ColliderDesc.cuboid(2, 1, 0.1).setTranslation(0, 1, -8.1))
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(2, 1, 0.1).setTranslation(0, 1, -7.3).setSensor(true),
    )
    world.step()
    const s = run(2, { drive: 1 })
    expect(s.blocked).toBe(true)
    expect(s.speed).toBe(0)
    expect(s.cab.z - 1.625).toBeCloseTo(-8, 2)
    const stop = s.frontTravel
    run(0.2, { drive: 1 })
    expect(s.frontTravel).toBe(stop)
    run(0.8, { drive: -1 })
    expect(s.frontTravel).toBeLessThan(stop)
    expect(s.blocked).toBe(false)
  })

  it('rejects steering into a wall without locking the opposite direction', () => {
    const { world, run } = setup()
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.1, 1, 2).setTranslation(2.21, 1, -5))
    world.step()
    const s = run(1, { steer: 1 })
    expect(s.articulation).toBeLessThan(0)
    expect(s.articulation).toBeGreaterThan(-maxSteer)
    expect(s.blocked).toBe(true)
    run(1.5, { steer: -1 })
    expect(s.articulation).toBe(maxSteer)
    expect(s.blocked).toBe(false)
  })

  it('holds the bed below an overhead beam and permits lowering', () => {
    const { world, run } = setup()
    world.createCollider(RAPIER.ColliderDesc.cuboid(2, 0.1, 1.3).setTranslation(0, 3.7, -1.56))
    world.step()
    const s = run(3, { tip: 1 })
    expect(s.tip).toBeGreaterThan(0)
    expect(s.tip).toBeLessThan(maxTip)
    expect(s.blocked).toBe(true)
    const held = s.tip
    run(0.3, { tip: 1 })
    expect(s.tip).toBe(held)
    run(2, { tip: -1 })
    expect(s.blocked).toBe(false)
    expect(s.tip).toBe(0)
  })

  it('opens the gate independently, stopping and retracting before a rear barrier', () => {
    const { world, run } = setup()
    world.createCollider(RAPIER.ColliderDesc.cuboid(3, 1, 0.1).setTranslation(0, 2, 3.3))
    world.step()
    const s = run(1, { openGate: true })
    expect(s.tip).toBe(0)
    expect(s.gate).toBeGreaterThan(0)
    expect(s.gate).toBeLessThan(maxGate)
    expect(s.blocked).toBe(true)
    run(1)
    expect(s.gate).toBe(0)
    expect(s.blocked).toBe(false)
  })

  it.each([60, 120])('carries loose rocks and empties through the raised tailgate at %i Hz', (hz) => {
    const { world, truck, run } = setup(hz)
    const payload = createPayload(world, new Vector3(), 0)
    const inside = () => payload.bodies.filter((body) => truck.inBed(body.translation())).length
    const count = world.colliders.len()
    run(1)
    run(0.85, { drive: 0.36 })
    const s = run(1, { brake: true })
    expect(s.position.z).toBeLessThan(-1)
    expect(inside()).toBe(payload.bodies.length)
    run(3.4, { tip: 1 })
    run(1.5)
    expect(inside()).toBe(0)
    expect(world.colliders.len()).toBe(count)
    expect(payload.bodies.every((b) => b.translation().y > 0 && b.translation().y < s.hinge.y)).toBe(
      true,
    )
    const behind = payload.bodies.filter((b) => b.translation().z > s.hinge.z)
    expect(behind.length).toBeGreaterThan(0.8 * payload.bodies.length)
    truck.dispose()
    expect(world.bodies.len()).toBe(payload.bodies.length)
    payload.dispose()
  })

  it('applies live rate settings and rejects invalid patches, controls and timesteps', () => {
    const { world, truck, run } = setup()
    truck.configure({ driveSpeed: 4, acceleration: 2, steeringRate: 27, brakePower: 4, tipRate: 16 })
    expect(() => truck.configure({ driveSpeed: 9, tipRate: 41 })).toThrow(RangeError)
    expect(() => truck.configure({ boost: true } as unknown as DumperSettings)).toThrow(RangeError)
    expect(() => truck.step({ drive: 1, steer: NaN })).toThrow(RangeError)
    expect(() => truck.step({ tip: Infinity })).toThrow(RangeError)
    expect(() => truck.step({ brake: 1 } as unknown as DumperInput)).toThrow(RangeError)
    expect(truck.state.speed).toBe(0)
    const s = run(1, { drive: 2, steer: -1 })
    expect(s.articulation).toBeCloseTo(MathUtils.degToRad(27))
    expect(s.speed).toBeCloseTo(2)
    run(2, { drive: 1 })
    expect(s.speed).toBe(4)
    run(0.5, { brake: true })
    expect(s.speed).toBeCloseTo(2)
    run(0.5, { brake: true })
    run(1, { tip: 1 })
    expect(s.tip).toBeCloseTo(MathUtils.degToRad(16))
    world.timestep = 1 / 20
    expect(() => truck.step()).toThrow(/timestep/)
  })

  it('restores the initial spawn and frees only truck-owned objects even on invalid setup', () => {
    const position = new Vector3(1, 0, 3)
    const { world, truck, run } = setup(60, { position, heading: Math.PI })
    position.set(9, 9, 9)
    const count = world.bodies.len()
    expect(() => createDumper(world, {}, { heading: Infinity })).toThrow(RangeError)
    expect(world.bodies.len()).toBe(count)
    expect(() => truck.reset({ position: new Vector3(NaN, 0, 0) })).toThrow(RangeError)
    run(0.5, { drive: 1, steer: 0.5 })
    run(1.5, { tip: 1 })
    truck.reset()
    const s = truck.state
    world.step()
    expect(s.position).toEqual(new Vector3(1, 0, 3))
    expect(s.gateHinge.z).toBeCloseTo(0.575)
    expect(s).toMatchObject({
      heading: Math.PI,
      tip: 0,
      gate: 0,
      articulation: 0,
      leftTravel: 0,
      rightTravel: 0,
      frontTravel: 0,
      braking: false,
      speed: 0,
      blocked: false,
    })
    truck.dispose()
    truck.dispose()
    expect(world.bodies.len()).toBe(0)
    expect(world.colliders.len()).toBe(1)
    for (const op of [
      () => truck.step(),
      () => truck.reset(),
      () => truck.configure({}),
      () => truck.inBed(position),
    ])
      expect(op).toThrow(/disposed/)
  })
})
