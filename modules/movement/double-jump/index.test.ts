import { test, expect, afterEach } from 'vitest'
import { createController, type Controller } from '../../movement/third-person/index'
import { createDoubleJump, defaults } from './index'
import manifest from './manifest.json'
import type { ActorEvent, Input, Level } from '../../../packages/core/index'

const level: Level = {
  spawn: { x: 0, y: 0, z: 0 },
  boxes: [{ center: { x: 0, y: -0.5, z: 0 }, size: { x: 10, y: 1, z: 10 } }],
}
const actors: Controller[] = []
async function make(world: Level = level, settings: Partial<typeof defaults> = {}) {
  const actor = await createController(world, {}, [createDoubleJump(settings)])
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
test('jump cap, height and landing reset', async () => {
  const { state, tick, events } = await make()
  tick(1, { jump: true })
  tick(20)
  const y = state.position.y
  tick(1, { jump: true })
  tick(10)
  tick(1, { jump: true })
  tick(10)
  expect(state.position.y - y).toBeCloseTo(1.65, 1)
  expect(events.filter((e) => e.type === 'jump')).toEqual([
    { type: 'jump', count: 1 },
    { type: 'jump', count: 2 },
  ])
  tick(50)
  tick(1, { jump: true })
  expect(events).toContainEqual({ type: 'jump', count: 1 })
  expect(state.mode).toBe('jump')
  expect(() => createDoubleJump({ jumpCount: 2.1 })).toThrow()
})
test('walking off the lip allows a late first jump only within the grace window', async () => {
  for (const valid of [true, false]) {
    const { tick, state, events } = await make(
      { ...level, spawn: { x: 0, y: 0, z: -4 } },
      { jumpCount: 1 },
    )
    for (let i = 0; i < 60 && state.grounded; i++) tick(1, { z: -1 })
    expect(state.grounded).toBe(false)
    tick(valid ? 3 : 14)
    tick(1, { jump: true })
    expect(events.some((e) => e.type === 'jump')).toBe(valid)
  }
})
test('buffered press before landing triggers on the next ground tick', async () => {
  const { tick, state, events } = await make(level, { jumpCount: 1 })
  tick(1, { jump: true })
  tick(37)
  tick(1, { jump: true })
  tick(8)
  expect(events.filter((e) => e.type === 'jump')).toHaveLength(2)
  expect(state.mode).toBe('jump')
})
test('zero air control preserves horizontal speed and duplicate policies fail', async () => {
  const { actor, tick, state } = await make(level, { airControl: 0 })
  tick(1, { jump: true })
  tick(8, { x: 1 })
  expect(state.velocity.x).toBeCloseTo(0, 3)
  expect(() => actor.use([createDoubleJump(), createDoubleJump()])).toThrow('Duplicate')
  actor.use([])
  tick(1, { jump: true })
  expect(state.velocity.y).toBeLessThan(6)
})
