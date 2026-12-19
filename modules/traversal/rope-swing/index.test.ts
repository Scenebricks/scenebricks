import { test, expect, afterEach } from 'vitest'
import { createController, type Controller } from '../../movement/third-person/index'
import { createRopeSwing, defaults } from './index'
import manifest from './manifest.json'
import type { ActorEvent, Input, Level } from '../../../packages/core/index'

const level: Level = {
  spawn: { x: 0, y: 3.2, z: -6 },
  boxes: [{ center: { x: 0, y: 1.6, z: -5 }, size: { x: 6, y: 3.2, z: 8 } }],
  anchors: [{ x: 0, y: 10.5, z: -14 }],
}
const actors: Controller[] = []
async function make(world: Level = level, settings: Partial<typeof defaults> = {}) {
  const actor = await createController(world, {}, [createRopeSwing(settings)])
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
test('acquires the visible anchor and crosses the takeoff lip', async () => {
  const { state, tick, events } = await make()
  tick(60, { grapple: true, z: -1 })
  expect(events).toContainEqual({ type: 'attach' })
  expect(state.anchor).toEqual(level.anchors![0])
  expect(state.position.z).toBeLessThan(-12)
  expect(state.mode).toBe('swing')
  const speed = state.velocity.z
  tick(1)
  expect(state.velocity.z).toBeCloseTo(speed, 0)
  expect(state.anchor).toBeUndefined()
  expect(events).toContainEqual({ type: 'release' })
})
test('range, visibility and camera aim gate attachment', async () => {
  const wall = { center: { x: 0, y: 6, z: -10 }, size: { x: 6, y: 12, z: 1 } }
  const near = await make(level, { reach: 5 })
  const blocked = await make({ ...level, boxes: [...level.boxes, wall] })
  const away = await make()
  near.tick(1, { grapple: true })
  blocked.tick(1, { grapple: true })
  away.tick(1, { grapple: true, yaw: Math.PI })
  for (const { state } of [near, blocked, away]) expect(state.anchor).toBeUndefined()
})
test('pendulum reverses, respects length and reels both ways', async () => {
  const { state, tick, actor } = await make({ ...level, boxes: [] })
  let forward = false,
    reverse = false
  for (let i = 0; i < 160; i++) {
    tick(1, { grapple: true })
    forward ||= state.velocity.z < -1
    reverse ||= state.velocity.z > 1
    const p = state.position
    const a = state.anchor!
    expect(Math.hypot(p.x - a.x, p.y + 0.9 - a.y, p.z - a.z)).toBeLessThanOrEqual(
      state.ropeLength + 0.001,
    )
  }
  expect(forward && reverse).toBe(true)
  expect(state.ropeLength).toBeCloseTo(8)
  tick(12, { grapple: true, reel: 1 })
  expect(state.ropeLength).toBeCloseTo(7)
  tick(12, { grapple: true, reel: -1 })
  expect(state.ropeLength).toBeCloseTo(8)
  actor.use([])
  expect(state.anchor).toBeUndefined()
})
