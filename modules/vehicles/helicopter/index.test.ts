import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, expect, it, onTestFinished } from 'vitest'
import { createHelicopter, type HelicopterInput, minLine, maxLine } from './index'
import { createRun } from './demo/run'
import { createModel } from './model'
import { Scene, Vector3 } from 'three'

beforeAll(async () => {
  await RAPIER.init()
})
function flight() {
  const run = createRun()
  onTestFinished(run.dispose)
  const hold = (seconds: number, input: HelicopterInput = {}) => {
    for (let i = 0; i < Math.round(60 * seconds); i++) run.advance(1 / 60, input)
  }
  return { ...run, hold, s: run.helicopter.state }
}
it('hovers without drift, banks right, changes pace and slews to a new heading', () => {
  const { s, hold, configure } = flight()
  hold(2)
  expect(s.position.toArray()).toEqual([0, 6.3, 0])
  hold(0.8, { right: 1 })
  expect(s.roll).toBeLessThan(-0.1)
  expect(s.position.x).toBeGreaterThan(3)
  hold(1, { turn: 1, lift: 1 })
  expect(s.heading).toBeCloseTo((-85 * Math.PI) / 180)
  expect(s.position.y).toBeGreaterThan(9)
  configure({ cruiseSpeed: 4 })
  hold(1.2, { forward: 1 })
  expect(s.velocity.x).toBeCloseTo(4, 0)
  expect(Math.abs(s.velocity.z)).toBeLessThan(0.7)
  hold(3)
  expect(s.velocity.length()).toBeLessThan(0.01)
})
it('accepts only nearby lifting eyes, keeps the suspended body and preserves velocity at release', () => {
  const { cargo, s, hold, helicopter, world } = flight()
  expect(helicopter.attach(cargo, { x: 8, y: 1, z: 0 })).toBe(false)
  expect(helicopter.attach(cargo, { x: 0, y: 0.98, z: 0 })).toBe(true)
  hold(1.8, { lift: 1, winch: 1 })
  hold(0.8)
  expect(s.line).toBe(minLine)
  expect(s.tension).toBeGreaterThan(300)
  expect(cargo.translation().y).toBeGreaterThan(9)
  hold(1, { forward: 1 })
  expect(s.hook.z).toBeGreaterThan(s.anchor.z + 0.25)
  const v = cargo.linvel()
  expect(helicopter.release()).toBe(cargo)
  expect(cargo.linvel()).toEqual(v)
  expect(world.getRigidBody(cargo.handle)).toBe(cargo)
  hold(3, { winch: -1 })
  expect(s.line).toBe(maxLine)
  expect(s.attached).toBe(false)
  expect(s.tension).toBe(0)
  expect(cargo.translation().y).toBeLessThan(1)
})
it('prevents a low crossing through the pier and stops on the landing surface', () => {
  const { s, hold } = flight()
  hold(1, { lift: -1 })
  hold(3.3, { forward: 1 })
  expect(s.blocked).toBe(true)
  expect(s.position.z).toBeGreaterThan(-19)
  hold(2, { lift: -1 })
  expect(s.grounded).toBe(true)
  expect(s.altitude).toBe(0)
  const at = s.position.clone()
  hold(0.75, { forward: 1 })
  expect(s.position).toEqual(at)
})
it.each([30, 60, 144])('delivers into the ring then lands on the roof at %i presentation Hz', (hz) => {
  const { reset, advance, status, cargo, s } = flight()
  reset(true)
  const phases = new Set([status.phase])
  for (let i = 0; i < hz * 16 && !status.complete; i++) {
    advance(1 / hz)
    phases.add(status.phase)
  }
  expect([...phases]).toEqual([
    'pickup',
    'climb',
    'cross',
    'lower',
    'deliver',
    'approach',
    'land',
    'complete',
  ])
  expect(status).toMatchObject({ complete: true, delivered: true, replay: 'done' })
  expect(cargo.translation().y).toBeCloseTo(4.72, 1)
  expect(cargo.translation().z).toBeCloseTo(-27.94, 1)
  expect(s.position.z).toBeCloseTo(-41.14, 1)
  expect(s.position.y).toBe(7)
  expect(s.grounded).toBe(true)
})
it('supports each assisted step independently as well as takeover and a missed drop', () => {
  const { s, status, reset, hold, assist, hook, cargo } = flight()
  assist()
  hold(0.5)
  expect(status.command).toBe('Fly')
  expect(s.attached).toBe(true)
  assist()
  hold(10)
  expect(status.command).toBe('Drop')
  assist()
  hold(3)
  expect(status.command).toBe('Land')
  assist()
  hold(8)
  expect(status.complete).toBe(true)
  reset(true)
  hold(3.5)
  hold(0.2, { lift: 1 })
  expect(status.replay).toBe('idle')
  hook()
  hold(4)
  expect(status.missed).toBe(true)
  expect(status.delivered).toBe(false)
  reset()
  expect(status.command).toBe('Hook')
  expect(s.attached).toBe(false)
  expect(cargo.translation().z).toBeCloseTo(0)
})
it('keeps the reference model separate and mounts the cable exactly on the physical fairlead', () => {
  const { s, hold } = flight(),
    scene = new Scene()
  const model = createModel(scene, { color: '#e64d16' })
  hold(0.7, { lift: 1, forward: 1, turn: 0.4, right: 0.3 })
  model.update(s)
  const point = new Vector3()
  expect(model.mounts.winch.getWorldPosition(point).distanceTo(s.anchor)).toBeLessThan(1e-8)
  expect(model.mounts.mainRotor.rotation.y).toBe(s.rotor)
  expect(model.mounts.tailRotor.rotation.x).toBe(-s.tailRotor)
  const body = model.mounts.hull.position.clone()
  model.dispose()
  model.dispose()
  expect(scene.children).toHaveLength(0)
  hold(1, { forward: 1 })
  expect(s.position.distanceTo(body)).toBeGreaterThan(1)
})
it('rejects invalid settings and leaves external bodies valid after disposal', () => {
  const { world, cargo, helicopter, advance } = flight()
  expect(() => advance(Number.NaN)).toThrow()
  expect(() => helicopter.configure({ winchSpeed: 0 })).toThrow()
  expect(() => helicopter.step({ turn: Infinity })).toThrow()
  expect(() => helicopter.reset({ heading: NaN })).toThrow()
  world.timestep = 1 / 30
  expect(() => helicopter.step()).toThrow()
  const second = createHelicopter(world)
  second.dispose()
  expect(() => second.sync()).toThrow('disposed')
  expect(cargo.isValid()).toBe(true)
})
