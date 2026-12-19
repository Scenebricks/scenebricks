import { test, expect } from 'vitest'
import { course } from '../apps/playground/course'
import { createExtensions, factories, movementIds } from '../apps/playground/extensions'
import { createCourseReplay } from '../apps/playground/replay'
import { createDoubleJump } from '../modules/movement/double-jump'
import { createSwimming } from '../modules/movement/swimming'
import { createController } from '../modules/movement/third-person'
import { createWallClimb } from '../modules/traversal/wall-climb'
import { createRopeSwing } from '../modules/traversal/rope-swing'
import type { ActorEvent, Input } from '../packages/core'

test('catalog allowlist matches all actual extension factories', () => {
  expect(movementIds).toEqual(['third-person', ...Object.keys(factories)])
  for (const [id, create] of Object.entries(factories)) expect(create().id).toBe(id)
})

test('interactive replay follows the full event sequence at multiple rates and yields to controls', async () => {
  const settings = Object.fromEntries(movementIds.map((id) => [id, {}]))
  const actor = await createController(course('playground'), {}, createExtensions()(settings))
  const replay = createCourseReplay(actor)
  try {
    for (const rate of [10, 60, 144]) {
      replay.start()
      expect(replay.stats().replay).toBe('running')
      for (let i = 0; i < rate * 9; i++) replay.update(1 / rate, {})
      expect(replay.stats()).toEqual({
        replay: 'done',
        events:
          'jump,jump,land,climb,ledge,mantle,land,attach,swing,release,water-enter,swim,water-exit,climb,ledge,mantle,land',
      })
      expect(actor.state.position.z).toBeCloseTo(-31.79, 1)
      expect(actor.state.grounded).toBe(true)
    }
    replay.start()
    replay.update(0.1, { x: 1 })
    expect(actor.state.position.x).toBeGreaterThan(0)
    expect(replay.stats().replay).toBe('idle')
    replay.start()
    replay.update(0.1, { yaw: 1 })
    expect(replay.stats().replay).toBe('running')
    actor.reset()
    expect(replay.stats()).toEqual({ replay: 'idle', events: '' })
  } finally {
    actor.dispose()
  }
})

test('full playground, two runs with different extension registration order', async () => {
  const systems = [createDoubleJump(), createSwimming(), createWallClimb(), createRopeSwing()]
  const actor = await createController(course('playground'), {}, systems)
  try {
    function run() {
      const events: ActorEvent[] = []
      const off = actor.on((e) => events.push(e))
      const { state } = actor
      function move(frames: number, keys: Partial<Input> = {}) {
        for (let i = 0; i < frames; i++) actor.advance(1 / 60, { z: -1, ...keys })
      }
      move(18)
      expect(state.mode).toBe('run')
      move(1, { jump: true })
      move(16)
      move(1, { jump: true })
      expect(events.filter((e) => e.type === 'jump')).toEqual([
        { type: 'jump', count: 1 },
        { type: 'jump', count: 2 },
      ])
      move(48)
      move(54, { climb: true })
      expect(state.mode).toBe('ledge')
      move(72, { climb: true })
      expect(state.position.y).toBeCloseTo(3.2, 1)
      expect(state.grounded).toBe(true)
      move(50, { grapple: true })
      expect(state.mode).toBe('swing')
      expect(state.anchor).toBeDefined()
      expect(state.position.z).toBeLessThan(-14)
      move(16)
      expect(state.anchor).toBeUndefined()
      expect(state.mode).toBe('fall')
      move(100)
      expect(state.mode).toBe('swim')
      expect(state.position.y).toBeLessThan(-1)
      move(120, { climb: true })
      expect(state.mode).toBe('run')
      expect(state.position.y).toBeCloseTo(0.5, 1)
      expect(state.position.z).toBeLessThan(-27)
      expect(state.grounded).toBe(true)
      expect(events.filter((e) => e.type === 'mantle')).toHaveLength(2)
      expect(events.filter((e) => e.type.startsWith('water'))).toEqual([
        { type: 'water-enter' },
        { type: 'water-exit' },
      ])
      off()
      return structuredClone(state)
    }
    const outcome = run()
    actor.reset()
    actor.use([...systems].reverse())
    expect(run()).toEqual(outcome)
  } finally {
    actor.dispose()
  }
})

test('swim takes control over grapple, then defers to a wall grip', async () => {
  const actor = await createController(course('playground'), {}, [
    createRopeSwing(),
    createWallClimb(),
    createSwimming(),
  ])
  try {
    actor.reset({ x: 0, y: -1.5, z: -16 })
    actor.advance(0.1, { grapple: true })
    expect(actor.state.mode).toBe('swim')
    expect(actor.state.anchor).toBeUndefined()
    actor.reset({ x: 0, y: -1.5, z: -24.6 })
    actor.advance(0.1, { z: -1, climb: true, grapple: true })
    expect(actor.state.mode).toBe('climb')
    actor.advance(0.1)
    expect(actor.state.mode).toBe('swim')
  } finally {
    actor.dispose()
  }
})
test('an unrelated configuration edit preserves a live tether', async () => {
  const resolve = createExtensions()
  const systems = resolve({
    'rope-swing': { damping: 0.12, reach: 16 },
    'double-jump': { jumpCount: 2 },
  })
  const actor = await createController(course('rope-swing'), {}, systems)
  const events: ActorEvent[] = []
  actor.on((e) => events.push(e))
  try {
    actor.advance(0.1, { grapple: true })
    actor.use(resolve({ 'rope-swing': { reach: 16, damping: 0.12 }, 'double-jump': { jumpCount: 3 } }))
    actor.advance(0.1, { grapple: true })
    expect(events.filter((e) => e.type === 'attach')).toHaveLength(1)
    expect(events.filter((e) => e.type === 'release')).toHaveLength(0)
    actor.use(resolve({ 'double-jump': { jumpCount: 3 } }))
    expect(events.filter((e) => e.type === 'release')).toHaveLength(1)
    expect(actor.state.anchor).toBeUndefined()
  } finally {
    actor.dispose()
  }
})
test('swimming-only course exits on the ramp without any traversal dependency', async () => {
  const actor = await createController(course('swimming'), {}, [createSwimming()])
  try {
    for (let i = 0; i < 60; i++) actor.advance(1 / 60, { z: -1 })
    expect(actor.state.mode).toBe('swim')
    for (let i = 0; i < 160; i++) actor.advance(1 / 60, { z: -1 })
    expect(actor.state.mode).toBe('run')
    expect(actor.state.grounded).toBe(true)
    expect(actor.state.position.z).toBeLessThan(-27)
  } finally {
    actor.dispose()
  }
})
