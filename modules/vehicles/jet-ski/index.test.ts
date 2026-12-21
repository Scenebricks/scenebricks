import RAPIER from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { beforeAll, expect, it, onTestFinished } from 'vitest'
import { createJetSki, waterHeight, type JetInput } from './index'
import { createModel } from './model'
import { createRun, gates } from './demo/run'
import { example } from './example'

beforeAll(async () => {
  await RAPIER.init()
})
function ride(hz = 120) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = 1 / hz
  const ski = createJetSki(world)
  onTestFinished(() => {
    ski.dispose()
    world.free()
  })
  function hold(seconds: number, input: JetInput = {}) {
    for (let i = 0; i < Math.round(seconds * hz); i++) {
      ski.step(input)
      world.step()
      ski.sync()
    }
    return ski.state
  }
  return { world, ski, s: ski.state, hold }
}

it('the consumer example can advance, respawn and release a hull without rendering', async () => {
  const game = await example()
  for (let i = 0; i < 120; i++) game.tick({ drive: 1 })
  expect(game.ski.state.position.z).toBeLessThan(-3.9)
  game.reset()
  expect(game.ski.state.position.z).toBe(0)
  game.dispose()
})
it('settles at wave level with controllable amplitude and follows travelling swells', () => {
  const { s, ski, hold } = ride()
  ski.configure({ waveHeight: 0.6 })
  let maximum = 0
  for (let i = 0; i < 180; i++) {
    hold(0.05)
    maximum = Math.max(maximum, Math.abs(s.position.y))
    expect(Math.abs(s.clearance)).toBeLessThan(0.11)
    expect(ski.surface(0, 0)).toBe(waterHeight(0, 0, s.time, 0.6))
  }
  expect(maximum).toBeGreaterThan(0.3)
  ski.configure({ waveHeight: 0 })
  hold(2)
  expect(Math.abs(s.position.y)).toBeLessThan(0.005)
})

it('preserves forward acceleration and the carving response across fixed tick rates', () => {
  const results = [30, 60, 120].map((hz) => {
    const { hold, s, ski } = ride(hz)
    ski.configure({ topSpeed: 10 })
    hold(2, { drive: 1 })
    expect(s.speed).toBeCloseTo(10, 2)
    hold(0.8, { drive: 1, steer: 0.6 })
    expect(s.position.x).toBeGreaterThan(1.2)
    expect(s.roll).toBeLessThan(-0.1)
    const endpoint = s.position.clone()
    hold(1.4, { drive: -1 })
    expect(s.speed).toBeLessThan(-3)
    return endpoint
  })
  expect(results[0].distanceTo(results[2])).toBeLessThan(0.35)
})

it('launches only at speed, arcs with gravity and needs another press to jump twice', () => {
  const { s, ski, hold } = ride()
  ski.configure({ waveHeight: 0, jumpHeight: 2 })
  hold(0.25, { jump: true })
  expect(s.mode).toBe('ride')
  hold(1.5, { drive: 1 })
  hold(0.61, { jump: true, drive: 1 })
  expect(s.mode).toBe('air')
  expect(s.clearance).toBeGreaterThan(1.95)
  expect(s.clearance).toBeLessThan(2.2)
  hold(1.7, { jump: true, drive: 1 })
  expect(s).toMatchObject({ mode: 'ride', landings: 1, jumps: 1 })
  hold(0.025)
  hold(0.1, { jump: true })
  expect(s.jumps).toBe(2)
})

it('ejects after a hard contact but respects the crash toggle and hull barrier', () => {
  const { world, ski, hold, s } = ride()
  world.createCollider(RAPIER.ColliderDesc.cuboid(6, 2, 0.2).setTranslation(0, 0, -15))
  hold(2.3, { drive: 1 })
  expect(s.mode).toBe('swim')
  expect(s.falls).toBe(1)
  expect(s.position.z).toBeGreaterThan(-14)
  ski.configure({ crash: false })
  ski.reset()
  hold(2.3, { drive: 1 })
  expect(s.mode).toBe('ride')
  expect(s.position.z).toBeGreaterThan(-14)
})

it('separates the rider, allows free swimming, returns on hold and clears edge latches', () => {
  const { s, ski, hold } = ride()
  hold(2, { drive: 1 })
  hold(0.1, { release: true })
  expect(s.mode).toBe('swim')
  hold(1, { drive: -1 })
  expect(s.rider.distanceTo(s.position)).toBeGreaterThan(5)
  hold(6, { release: true })
  expect(s.rider.equals(s.position)).toBe(true)
  expect(s).toMatchObject({ mode: 'ride', falls: 1 })
  ski.reset()
  expect(s).toMatchObject({ mode: 'ride', falls: 0, time: 0 })
  hold(0.1, { release: true })
  expect(s.mode).toBe('swim')
})

it('rejects invalid patches atomically and removes only owned physics resources', () => {
  const { s, ski, hold, world } = ride()
  world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
  expect(() => ski.configure({ topSpeed: 9, turnRate: 0 })).toThrow()
  expect(() => ski.configure({ crash: 1 as unknown as boolean })).toThrow()
  expect(() => ski.step({ drive: NaN })).toThrow()
  hold(3, { drive: 1 })
  expect(s.speed).toBeCloseTo(16, 2)
  ski.dispose()
  ski.dispose()
  expect(world.bodies.len()).toBe(1)
  expect(() => ski.sync()).toThrow()
  expect(() => ski.step()).toThrow()
})

it('a swappable reference model follows independent swimmer and hull transforms', () => {
  const { s, hold } = ride()
  const scene = new T.Scene()
  const marker = new T.Object3D()
  scene.add(marker)
  const model = createModel(scene, { color: '#31d4aa' })
  hold(2, { drive: 1, steer: 0.2 })
  model.update(s)
  const position = new T.Vector3()
  expect(model.mounts.hull.position.equals(s.position)).toBe(true)
  expect(
    model.mounts.rider.position.distanceTo(model.mounts.seat.getWorldPosition(position)),
  ).toBeLessThan(0.001)
  hold(0.6, { release: true })
  model.update(s)
  expect(
    model.mounts.rider.position.distanceTo(model.mounts.seat.getWorldPosition(position)),
  ).toBeGreaterThan(1)
  model.dispose()
  expect(scene.children).toEqual([marker])
  expect(() => model.update(s)).toThrow()
})

it.each([30, 60, 144])('plays a repeatable jump, recovery and finish at %i Hz', (hz) => {
  const run = createRun()
  onTestFinished(run.dispose)
  run.reset(true)
  for (let i = 0; i < 30 * hz && run.route.replay === 'running'; i++) run.advance(1 / hz)
  expect(run.route).toMatchObject({ gates: gates.length, replay: 'done' })
  expect(run.ski.state).toMatchObject({ mode: 'ride', jumps: 1, falls: 1, landings: 1 })
  run.reset(true)
  run.advance(0.05, { steer: 1 })
  expect(run.route).toMatchObject({ gates: 0, replay: 'idle' })
})
