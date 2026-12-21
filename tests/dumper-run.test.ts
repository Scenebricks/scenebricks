import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, expect, it, onTestFinished } from 'vitest'
import type { DumperInput } from '../modules/vehicles/dumper'
import { createRun } from '../modules/vehicles/dumper/demo/run'
import { createSite } from '../modules/vehicles/excavator/demo/site'

beforeAll(async () => {
  await RAPIER.init()
})

function haul() {
  const run = createRun()
  onTestFinished(run.dispose)
  function hold(seconds: number, input: DumperInput = {}) {
    for (let i = 0; i < Math.round(seconds * 60); i++) run.advance(1 / 60, input)
  }
  return { ...run, hold }
}

it.each([
  { route: 0, zone: 'south', x: 5.85, z: 26, count: 12 },
  { route: 1, zone: 'north', x: 5.85, z: -21, count: 76 },
  { route: 2, zone: 'east', x: 22, z: 26, count: 76 },
])(
  'guides the $zone route and settles at least 80% of the load before completion',
  ({ route, x, z, count }) => {
    const { reset, status, advance, truck, bodies } = haul()
    reset(route, true)
    const phases = new Set<string>()
    let turned = false
    for (let i = 0; i < 300 && status.replay === 'running'; i++) {
      phases.add(status.phase)
      advance(0.1)
      if (Math.abs(truck.state.articulation) > 0.2) turned = true
    }
    expect(turned).toBe(route === 2)
    for (const phase of ['drive', 'raise', 'pour', 'lower']) expect(phases.has(phase)).toBe(true)
    expect(status).toMatchObject({
      replay: 'done',
      complete: true,
      phase: 'complete',
      atStop: true,
      total: count,
    })
    expect(truck.state).toMatchObject({ tip: 0, gate: 0, speed: 0 })
    expect(Math.hypot(truck.state.position.x - x, truck.state.position.z - z)).toBeLessThan(1.25)
    expect(bodies()).toHaveLength(count)
    expect(bodies().filter((body) => truck.inBed(body.translation()))).toHaveLength(status.onboard)
    const atRest = bodies().filter((body) => {
      const p = body.translation(),
        v = body.linvel()
      return (
        !truck.inBed(p) &&
        Math.abs(p.x - x) <= 3.5 &&
        Math.abs(p.z - (z - 3.5)) <= 3 &&
        p.y <= 1.5 &&
        Math.hypot(v.x, v.y, v.z) < 0.25
      )
    })
    expect(atRest.length).toBe(status.delivered)
    expect(atRest.length).toBeGreaterThanOrEqual(Math.ceil(count * 0.8))
  },
)

it('holds the truck during real excavation and lets the driver move and unload the same bodies', () => {
  const { loader, truck, status, world, hold, bodies, advance } = haul()
  expect(loader.world).toBe(world)
  expect(bodies()).toHaveLength(0)
  hold(0.5, { drive: 1 })
  expect(status.phase).toBe('loading')
  expect(truck.state.position.z).toBe(0)
  let cleared = false
  for (let i = 0; i < 120 && status.phase !== 'drive'; i++) {
    advance(0.1)
    if (status.phase === 'clearing') cleared = true
  }
  expect(cleared).toBe(true)
  expect(loader.status.active).toBe(false)
  expect(loader.status.time).toBeCloseTo(status.time, 6)
  expect(status).toMatchObject({ phase: 'drive', replay: 'idle', onboard: 12, delivered: 0 })
  const clods = loader.machine.clods.map((body) => body.handle)
  expect(clods).toHaveLength(loader.soil.initial - loader.soil.remaining)
  expect(truck.state.position.z).toBe(0)
  hold(8, { drive: 1 })
  expect(status.atStop).toBe(true)
  expect(status.onboard).toBe(12)
  hold(5, { tip: 1 })
  expect(truck.state.gate).toBeGreaterThan(1)
  expect(status.delivered).toBeGreaterThanOrEqual(10)
  expect(status.complete).toBe(false)
  hold(4, { tip: -1 })
  expect(status).toMatchObject({ replay: 'idle', complete: true, onboard: 0 })
  expect(bodies().map((body) => body.handle)).toEqual(clods)
})

it('yields to manual drive and counts no material dumped beyond the stop line and pad', () => {
  const { reset, status, advance, hold, truck, bodies } = haul()
  reset(0, true)
  for (let i = 0; i < 180 && truck.state.position.z < 24; i++) advance(0.1)
  expect(status.replay).toBe('running')
  expect(status.onboard).toBe(12)
  status.assist = false
  hold(1.7, { drive: 1 })
  hold(1, { brake: true })
  expect(status.replay).toBe('idle')
  expect(truck.state.position.z).toBeGreaterThan(34)
  hold(5, { tip: 1 })
  hold(4, { tip: -1 })
  expect(bodies().every((body) => body.translation().z > 26 && body.translation().y < 1.5)).toBe(true)
  expect(status).toMatchObject({ onboard: 0, delivered: 0, complete: false })
})

it('restores the pile and removes transferred and preloaded bodies across route changes', () => {
  const { world, loader, load, hold, reset, bodies, status } = haul()
  const empty = world.bodies.len()
  load()
  hold(10)
  expect(world.bodies.len()).toBe(empty + 12)
  reset(1)
  expect(world.bodies.len()).toBe(empty + 76)
  expect(loader.machine.clods).toHaveLength(0)
  expect(loader.soil.remaining).toBe(loader.soil.initial)
  reset(2)
  expect(world.bodies.len()).toBe(empty + 76)
  reset()
  expect(world.bodies.len()).toBe(empty)
  expect(bodies()).toHaveLength(0)
  expect(status).toMatchObject({ time: 0, phase: 'parked', delivered: 0, onboard: 0, complete: false })
})

it('keeps the standalone excavator independent and rejects double stepping a shared world', () => {
  const { loader, load, hold } = haul()
  const standalone = createSite()
  onTestFinished(standalone.dispose)
  expect(standalone.world).not.toBe(loader.world)
  expect(() => loader.advance(1 / 60)).toThrow(/shared world/)
  load()
  hold(3)
  expect(standalone.status.time).toBe(0)
  expect(standalone.soil.remaining).toBe(standalone.soil.initial)
  standalone.reset(0, true)
  for (let i = 0; i < 120 && standalone.status.active; i++) standalone.advance(0.1)
  expect(standalone.status.complete).toBe(true)
  expect(loader.status.time).toBeCloseTo(3, 6)
  expect(loader.machine.clods).toHaveLength(0)
})
