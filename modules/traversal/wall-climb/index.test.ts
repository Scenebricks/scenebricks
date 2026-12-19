import { test, expect, afterEach } from 'vitest'
import { createController, type Controller } from '../../movement/third-person/index'
import { createWallClimb, defaults } from './index'
import manifest from './manifest.json'
import type { ActorEvent, Input, Level } from '../../../packages/core/index'

const level: Level = {
  spawn: { x: 0, y: 0, z: 1 },
  boxes: [
    { center: { x: 0, y: -0.5, z: 0 }, size: { x: 12, y: 1, z: 12 } },
    { center: { x: 0, y: 1.6, z: -2 }, size: { x: 6, y: 3.2, z: 4 }, climbable: true },
  ],
}
const actors: Controller[] = []
async function make(world: Level = level, settings: Partial<typeof defaults> = {}) {
  const actor = await createController(world, {}, [createWallClimb(settings)])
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
test('can hang, shimmy, descend and traverse a ledge', async () => {
  const { tick, state, events } = await make()
  const up = { z: -1, climb: true }
  tick(60, up)
  expect(state.mode).toBe('ledge')
  const height = state.position.y
  tick(20, { climb: true, x: 1 })
  expect(state.position.x).toBeGreaterThan(0.7)
  expect(state.position.y).toBeCloseTo(height, 2)
  tick(10, { climb: true, z: 1 })
  expect(state.position.y).toBeLessThan(height - 0.4)
  tick(54, up)
  expect(events).toContainEqual({ type: 'mantle' })
  expect(state.grounded).toBe(true)
  expect(state.position.y).toBeCloseTo(3.2, 1)
  expect(state.position.z).toBeLessThan(-0.38)
})
test('unmarked boxes cannot be climbed, and removing a grip makes the player fall', async () => {
  const { actor, tick, state } = await make()
  tick(34, { z: -1, climb: true })
  expect(state.mode).toBe('climb')
  actor.use([])
  tick(4)
  expect(state.mode).toBe('fall')
  const other = await make({ ...level, boxes: level.boxes.map((b) => ({ ...b, climbable: false })) })
  other.tick(60, { z: -1, climb: true })
  expect(other.state.position.y).toBeLessThan(0.05)
})
test('detects X-axis walls and respects climbing speed', async () => {
  const { tick, state } = await make({ ...level, spawn: { x: 3.4, y: 0, z: -2 } }, { climbSpeed: 1 })
  tick(60, { climb: true, z: -1, x: 1 })
  expect(state.position.y).toBeCloseTo(1, 1)
  expect(state.position.z).toBeLessThan(-3.5)
  expect(state.facing).toBeCloseTo(Math.PI / 2)
})
test('a blocked pull-up cannot lock the player into a ledge state', async () => {
  const obstacle = { center: { x: 0, y: 4, z: -0.55 }, size: { x: 3, y: 1.6, z: 1 } }
  const { tick, state, events } = await make({ ...level, boxes: [...level.boxes, obstacle] })
  tick(83, { z: -1, climb: true })
  expect(events).toContainEqual({ type: 'mantle' })
  tick(60, { z: 1 })
  expect(state.mode).not.toBe('ledge')
  expect(state.position.z).toBeGreaterThan(0.6)
})
