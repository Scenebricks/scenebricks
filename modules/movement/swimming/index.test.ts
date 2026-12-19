import { test, expect, afterEach } from 'vitest'
import { createController, type Controller } from '../../movement/third-person/index'
import { createSwimming, defaults } from './index'
import manifest from './manifest.json'
import type { ActorEvent, Input, Level } from '../../../packages/core/index'

const level: Level = {
  spawn: { x: 0, y: 1, z: 2 },
  boxes: [{ center: { x: 0, y: -4, z: 0 }, size: { x: 16, y: 1, z: 16 } }],
  water: [{ center: { x: 0, y: -1.75, z: 0 }, size: { x: 16, y: 3.5, z: 16 } }],
}
const actors: Controller[] = []
async function make(world: Level = level, settings: Partial<typeof defaults> = {}) {
  const actor = await createController(world, {}, [createSwimming(settings)])
  actors.push(actor)
  const events: ActorEvent[] = []
  actor.on((e) => events.push(e))
  function tick(frames: number, input: Partial<Input> = {}) {
    for (let i = 0; i < frames; i++) actor.advance(1 / 60, input)
  }
  return { actor, state: actor.state, events, tick }
}
afterEach(() => {
  for (const actor of actors.splice(0)) actor.dispose()
})
test('manifest matches runtime defaults', () => {
  expect(
    Object.fromEntries(Object.entries(manifest.parameters).map(([k, p]) => [k, p.default])),
  ).toEqual(defaults)
})
test('falls into the volume, floats, dives and resurfaces', async () => {
  const { tick, events, state } = await make()
  tick(8)
  expect(state.mode).toBe('fall')
  tick(150)
  expect(events.filter((e) => e.type === 'water-enter')).toHaveLength(1)
  expect(state.position.y).toBeCloseTo(-1.26, 1)
  tick(44, { dive: true, z: -1 })
  expect(state.mode).toBe('dive')
  expect(state.position.y).toBeLessThan(-2.5)
  expect(state.position.z).toBeLessThan(1)
  tick(80, { jump: true })
  expect(state.mode).toBe('swim')
  expect(state.position.y).toBeCloseTo(-0.86, 1)
})
test('leaving a volume returns control and removing the extension stops buoyancy', async () => {
  const { tick, state, actor, events } = await make({
    ...level,
    boxes: [{ center: { x: 0, y: -4, z: 0 }, size: { x: 16, y: 1, z: 48 } }],
  })
  tick(180, { z: -1 })
  expect(events).toContainEqual({ type: 'water-exit' })
  expect(state.mode).toBe('run')
  actor.reset({ x: 0, y: -1, z: 0 })
  tick(2)
  expect(state.mode).toBe('swim')
  actor.use([])
  tick(10)
  expect(state.mode).toBe('fall')
})
test('a stiffer buoyancy setting restores from a dive sooner', async () => {
  const deep = { ...level, spawn: { x: 0, y: -3, z: 0 } }
  const stiff = await make(deep, { buoyancy: 36 })
  const soft = await make(deep, { buoyancy: 4 })
  stiff.tick(30)
  soft.tick(30)
  expect(stiff.state.position.y).toBeGreaterThan(soft.state.position.y + 0.5)
})
test('a sloped bank carries a swimmer onto solid ground', async () => {
  const bank = {
    center: { x: 0, y: -1.75, z: -3 },
    size: { x: 5, y: 0.5, z: Math.hypot(10, 4) },
    rotationX: Math.atan(0.4),
  }
  const shore = { center: { x: 0, y: 0, z: -14 }, size: { x: 12, y: 1, z: 12 } }
  const { state, tick, events } = await make({ ...level, boxes: [...level.boxes, bank, shore] })
  tick(220, { z: -1 })
  expect(events).toContainEqual({ type: 'water-enter' })
  expect(events).toContainEqual({ type: 'water-exit' })
  expect(state.position.z).toBeLessThan(-9)
  expect(state.mode).toBe('run')
  expect(state.grounded).toBe(true)
})
test('passing below a suspended volume cannot launch a character', async () => {
  const { state, tick } = await make({ ...level, boxes: [], spawn: { x: 0, y: -4, z: 0 } })
  tick(1)
  expect(state.mode).toBe('fall')
  expect(state.velocity.y).toBeLessThan(0)
})
