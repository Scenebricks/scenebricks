import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { beforeAll, expect, it, onTestFinished } from 'vitest'
import { createActiveRagdoll } from '../../physics/active-ragdoll'
import { createSkateboard, type SkateInput } from '../skateboard'
import { createRider } from '../skateboard/rider'
import { createRailGrind, defaults, type Rail } from './index'

beforeAll(async () => {
  await RAPIER.init()
})

const dt = 1 / 120
const bar = (): Rail => ({
  id: 'flat',
  start: new Vector3(0, 0.57, 11),
  end: new Vector3(0, 0.57, 1),
})

function setup(rails = [bar()]) {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  const floor = world.createCollider(RAPIER.ColliderDesc.cuboid(100, 1, 100).setTranslation(0, -1, 0))
  world.step()
  const board = createSkateboard(world)
  const rider = createRider('stylized')
  const fall = createActiveRagdoll(world, board, rider)
  const grind = createRailGrind(board, fall, rider, rails)
  onTestFinished(() => {
    grind.dispose()
    fall.dispose()
    rider.dispose()
    board.dispose()
    world.free()
  })

  function ticks(n: number, input: SkateInput = {}) {
    for (let i = 0; i < n; i++) grind.advance(dt, input)
    return grind.state
  }
  // Prescribe just the incoming trajectory. The board still has to cross
  // the rail under gravity, and the controller must choose whether to lock.
  function drop({ x = 0, y = 0.8, z = 9, vx = 0, vy = -2, vz = -5 } = {}) {
    grind.reset({ x, y, z, heading: Math.atan2(vx, -vz) })
    board.state.velocity.set(vx, vy, vz)
    board.state.speed = Math.hypot(vx, vz)
    return ticks(18)
  }
  return { board, fall, grind, world, floor, rider, drop, ticks }
}

it('requires a descending, aligned crossing inside the finite rail and live catch radius', () => {
  const { drop, grind, board } = setup()
  for (const approach of [
    { y: 0.3 },
    { y: 0.4, vy: 3 },
    { vz: 0 },
    { vz: -1.15 },
    { x: -0.46, vx: 5, vz: -0.2 },
    { z: -1 },
    { x: 1 },
  ]) {
    expect(drop(approach).phase).toBe('ride')
  }
  grind.configure({ catchRadius: 0.06 })
  expect(drop({ x: 0.12 }).phase).toBe('ride')
  grind.configure({ catchRadius: 0.25 })
  expect(drop({ x: 0.12 })).toMatchObject({ phase: 'grind', railId: 'flat' })
  expect(Math.abs(board.state.position.x)).toBeLessThan(0.12)
})

it('chooses the closer of two rails caught on the same tick', () => {
  const other = bar()
  other.id = 'parallel'
  other.start.x = other.end.x = 0.3
  const { drop } = setup([bar(), other])
  expect(drop({ x: 0.21 }).railId).toBe('parallel')
  expect(drop({ x: 0.09 }).railId).toBe('flat')
})

it('tracks an inclined bar across X, gaining speed downhill until the drag increases', () => {
  const rail = { id: 'slope', start: new Vector3(-5, 1.77, 0), end: new Vector3(5, 0.57, 0) }
  const { drop, grind, board, rider, ticks } = setup([rail])
  grind.configure({ drag: 0, assist: 1 })
  expect(drop({ x: -2.5, y: 1.75, z: 0, vx: 4, vy: -3, vz: 0 })).toMatchObject({
    phase: 'grind',
    railId: 'slope',
  })
  const { velocity } = board.state
  const initial = velocity.x
  ticks(30)
  const rolling = velocity.x
  expect(rolling).toBeGreaterThan(initial)
  expect(velocity.y / velocity.x).toBeCloseTo(-0.12, 4)
  // The Stylized deck has truck bottoms at y=0.0335 and z=±0.248.
  // Checking both contacts catches a level deck floating on a slope.
  const deck = rider.root.getObjectByName('Board')!
  for (const z of [-0.248, 0.248]) {
    const point = deck.localToWorld(new Vector3(0, 0.0335, z))
    expect(point.y).toBeCloseTo(1.17 - 0.12 * point.x, 2)
    expect(point.z).toBeCloseTo(0, 2)
  }
  grind.configure({ drag: 4 })
  expect(ticks(30).phase).toBe('grind')
  expect(velocity.x).toBeLessThan(rolling)
})

it('carries momentum off either end and returns to rolling on the actual floor', () => {
  const { drop, grind, board, ticks } = setup()
  grind.configure({ assist: 1, drag: 0 })
  for (const sign of [-1, 1]) {
    const end = sign < 0 ? 1 : 11
    expect(drop({ z: end - sign * 3, vz: sign * 5 }).phase).toBe('grind')
    for (let i = 0; i < 120 && grind.state.phase === 'grind'; i++) grind.advance(dt)
    expect(grind.state).toMatchObject({ phase: 'ride', exit: 'end' })
    expect(grind.state.distance).toBeGreaterThan(1.8)
    expect(board.state.velocity.z * sign).toBeGreaterThan(4)
    expect(Math.abs(board.state.position.z - end)).toBeLessThan(0.5)
    expect(board.state.grounded).toBe(false)
    const distance = grind.state.distance
    ticks(60)
    expect(board.state.grounded).toBe(true)
    expect(board.state.position.y).toBeCloseTo(0, 4)
    expect(grind.state.distance).toBe(distance)
  }
})

it('pops out before the end without recatching the same bar on descent', () => {
  const { drop, grind, board, ticks } = setup()
  expect(drop().phase).toBe('grind')
  ticks(10, { ollie: true })
  expect(grind.advance(dt)).toMatchObject({ phase: 'ride', exit: 'pop' })
  expect(board.state.velocity.y).toBeGreaterThan(0)
  expect(board.state.velocity.z).toBeLessThan(-3)
  expect(board.state.motion.phase).toBe('pop')
  // Force a descent directly over the bar to exercise the lockout,
  // independent of the sideways speed normally provided by a pop.
  expect(Math.abs(board.state.velocity.x)).toBeGreaterThan(0)
  board.state.velocity.x = 0
  ticks(6)
  expect(board.state.motion.nose).toBeGreaterThan(0.1)
  expect(ticks(120)).toMatchObject({ phase: 'ride', exit: 'pop' })
  expect(board.state.grounded).toBe(true)
})

it('buffers a quick tap between two simulation steps for a single pop out', () => {
  const { grind, drop } = setup()
  drop()
  grind.advance(dt * 0.25, { ollie: true })
  grind.advance(dt * 0.75)
  expect(grind.state.phase).toBe('grind')
  expect(grind.advance(dt).exit).toBe('pop')
})

it('rolls off level without replaying the approach ollie', () => {
  const { board, grind, ticks } = setup()
  grind.reset({ x: 0, y: 0, z: 17.5 })
  ticks(120, { push: 1 })
  ticks(56, { ollie: true })
  ticks(18)
  expect(board.state.motion.nose).toBeGreaterThan(0.3)
  for (let i = 0; i < 550 && !grind.state.exit; i++) ticks(1)
  expect(grind.state.exit).toBe('end')
  for (let i = 0; i < 26; i++) {
    ticks(1)
    expect(board.state.motion.nose).toBe(0)
    expect(board.state.grounded).toBe(false)
  }
})

it('replays the same push, ollie, grind and rollout at 30, 60 and 120 Hz', () => {
  const { board, grind } = setup()
  grind.configure({ drag: 0.2, assist: 1 })
  function trace(hz: number) {
    grind.reset({ x: 0, y: 0, z: 17.5 })
    const frames = []
    for (let i = 0; i < hz * 6; i++) {
      const tick = (i * 120) / hz
      const state = grind.advance(1 / hz, {
        push: tick < 120 ? 1 : 0,
        ollie: tick >= 120 && tick < 176,
      })
      if ((i + 1) % (hz / 30)) continue
      const values = [
        ...board.state.position.toArray(),
        board.state.speed,
        state.distance,
        state.balance,
      ]
      frames.push([state.phase, state.exit, ...values.map((v) => Math.round(v * 1e5))])
    }
    expect(grind.state).toMatchObject({ phase: 'ride', exit: 'end' })
    expect(grind.state.distance).toBeGreaterThan(8)
    expect(board.state.grounded).toBe(true)
    return frames
  }
  const reference = trace(120)
  expect(trace(60)).toEqual(reference)
  expect(trace(30)).toEqual(reference)
})

it('allows countersteering to save an unassisted grind that would otherwise tip', () => {
  const { drop, grind } = setup()
  grind.configure({ drag: 0, assist: 0 })
  function run(correction: number) {
    const state = drop({ vz: -3.5 })
    for (let i = 0; i < 360 && state.phase === 'grind'; i++)
      grind.advance(dt, { steer: -correction * state.balance })
    return state.exit
  }
  expect(run(0)).toBe('balance')
  expect(run(1.5)).toBe('end')
  grind.configure({ assist: 1 })
  expect(run(0)).toBe('end')
})

it('stalls when braking to a stop before the end', () => {
  const { drop, ticks, world } = setup()
  expect(drop({ vz: -3.5 }).phase).toBe('grind')
  expect(ticks(72, { brake: 1 })).toMatchObject({ phase: 'bail', exit: 'stall' })
  expect(world.bodies.len()).toBeGreaterThan(1)
})

it('hands excessive lean to Rapier, recovers and accepts steering again', () => {
  const { drop, grind, world, fall, board, ticks } = setup()
  grind.configure({ assist: 0 })
  expect(drop().phase).toBe('grind')
  for (let i = 0; i < 180 && grind.state.phase === 'grind'; i++) grind.advance(dt, { steer: 1 })
  expect(grind.state).toMatchObject({ phase: 'bail', exit: 'balance' })
  expect(world.bodies.len()).toBeGreaterThan(1)
  expect(world.impulseJoints.len()).toBeGreaterThan(0)
  expect(ticks(540)).toMatchObject({ phase: 'ride', exit: 'balance' })
  expect(fall.state.peakImpact).toBeGreaterThan(0)
  expect(world.bodies.len()).toBe(0)
  const heading = board.state.heading
  ticks(80, { push: 1, steer: -1 })
  expect(board.state.heading).toBeLessThan(heading)
})

it('hits the rail if the skater skips the ollie and resets cleanly during the fall', () => {
  const { grind, world, fall } = setup()
  grind.reset({ x: 0, y: 0, z: 17.5 })
  for (let i = 0; i < 300 && grind.state.phase === 'ride'; i++) grind.advance(dt, { push: 1 })
  expect(grind.state).toMatchObject({ phase: 'bail', exit: 'impact', distance: 0 })
  expect(world.bodies.len()).toBeGreaterThan(1)
  grind.reset()
  expect(fall.state.phase).toBe('ride')
  expect(world.bodies.len()).toBe(0)
  expect(world.impulseJoints.len()).toBe(0)
})

it('resets mid-grind and releases control without disposing the host', () => {
  const { drop, grind, board, fall, world, floor } = setup()
  expect(drop().distance).toBeGreaterThan(0)
  grind.reset({ x: 2, y: 0, z: 14 })
  expect(grind.state).toMatchObject({ phase: 'ride', balance: 0, distance: 0, exit: null, railId: null })
  expect(board.state.position.x).toBe(2)
  expect(drop().phase).toBe('grind')
  grind.dispose()
  grind.dispose()
  expect(() => grind.advance(dt)).toThrow()
  expect(floor.isValid()).toBe(true)
  expect(world.bodies.len()).toBe(0)
  fall.reset()
  fall.advance(0.25, { push: 1 })
  expect(board.state.speed).toBeGreaterThan(0)
})

it('rejects invalid geometry, settings and samples before moving the rider', () => {
  const { board, fall, rider, grind } = setup()
  const before = board.state.position.clone()
  for (const rails of [
    [bar(), bar()],
    [{ ...bar(), end: bar().start }],
    [{ ...bar(), end: new Vector3(0, 6, 1) }],
    [{ ...bar(), end: new Vector3(NaN, 0, 1) }],
  ]) {
    expect(() => createRailGrind(board, fall, rider, rails)).toThrow()
  }
  for (const patch of [{ catchRadius: 0 }, { assist: 1.01 }, { drag: NaN }])
    expect(() => grind.configure(patch)).toThrow()
  grind.configure(defaults)
  for (const t of [Infinity, NaN, -1]) expect(() => grind.advance(t)).toThrow()
  expect(() => grind.advance(dt, { steer: NaN })).toThrow()
  expect(board.state.position).toEqual(before)
})
