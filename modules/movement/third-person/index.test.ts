import { afterEach, expect, test } from 'vitest'
import { PerspectiveCamera } from 'three'
import {
  createCamera,
  createScope,
  type ActorEvent,
  type Box,
  type Input,
} from '../../../packages/core/index'
import { createController, defaults, type Controller } from './index'
import manifest from './manifest.json'

const spawn = { x: 0, y: 0, z: 0 }
const ground = { center: { x: 0, y: -0.5, z: 0 }, size: { x: 40, y: 1, z: 40 } }
const wall = { center: { x: 0, y: 2, z: -4 }, size: { x: 5, y: 4, z: 1 } }
const actors: Controller[] = []
async function make(...boxes: Box[]) {
  const player = await createController({ spawn, boxes: [ground, ...boxes] })
  actors.push(player)
  return player
}
function simulate(player: Controller, input: Partial<Input>, seconds = 1, fps = 60) {
  for (let i = 0; i < Math.round(fps * seconds); i++) player.advance(1 / fps, input)
}
afterEach(() => {
  for (const actor of actors.splice(0)) actor.dispose()
})

test('fixed step reproduces motion across frame rates and supports live configuration', async () => {
  expect(
    Object.fromEntries(Object.entries(manifest.parameters).map(([k, p]) => [k, p.default])),
  ).toEqual(defaults)
  const player = await make()
  const action = { z: -1, jump: true, sprint: true }
  simulate(player, action, 1, 30)
  const result = structuredClone(player.state)
  expect(result.mode).toBe('sprint')
  expect(result.position.z).toBeLessThan(-6)
  player.reset()
  simulate(player, action, 1, 144)
  expect(player.state).toEqual(result)
  player.configure({ runSpeed: 3 })
  simulate(player, { z: -1 })
  expect(player.state.velocity.z).toBeCloseTo(-3, 1)
  simulate(player, { walk: true, z: -1, yaw: Math.PI / 2 })
  expect(player.state.mode).toBe('walk')
  expect(player.state.velocity.x).toBeCloseTo(-defaults.walkSpeed, 1)
  expect(player.state.facing).toBeCloseTo(Math.PI / 2)
})
test('steady-state motion does not drop frames against a supporting plane', async () => {
  const player = await make()
  simulate(player, { z: -1 }, 0.5)
  for (let i = 0; i < 180; i++) {
    const previous = player.state.position.z
    player.advance(1 / 120, { z: -1 })
    expect(previous - player.state.position.z).toBeCloseTo(defaults.runSpeed / 120, 2)
  }
})
test('retains short jump taps and does not repeat on hold', async () => {
  const player = await make()
  const events: ActorEvent[] = []
  player.on((e) => events.push(e))
  player.advance(0.001, { jump: true })
  player.advance(0.02)
  expect(player.state.mode).toBe('jump')
  simulate(player, { jump: true }, 0.32)
  expect(player.state.position.y).toBeCloseTo(1.5, 1)
  simulate(player, { jump: true }, 1)
  expect(player.state.grounded).toBe(true)
  expect(events.filter((e) => e.type === 'jump')).toHaveLength(1)
  expect(events.some((e) => e.type === 'land')).toBe(true)
})
test('capsule hits solid walls and emits a contact normal', async () => {
  const player = await make(wall)
  const events: ActorEvent[] = []
  player.on((e) => events.push(e))
  simulate(player, { z: -1, sprint: true })
  expect(player.state.position.z).toBeCloseTo(-3.17, 1)
  expect(events.some((e) => e.type === 'collision' && e.box === wall && e.normal.z > 0.95)).toBe(true)
  expect(player.debug().vertices.length).toBeGreaterThan(0)
})
test('steps up a staircase and climbs a ramp', async () => {
  const stairs = [1, 2, 3, 4, 5].map((i) => ({
    center: { x: 0, y: i * 0.125, z: -2 - i },
    size: { x: 6, y: i * 0.25, z: 1 },
  }))
  const player = await make(...stairs)
  simulate(player, { z: -1 }, 1.5)
  expect(player.state.position.y).toBeGreaterThan(1)
  const uphill = await make({
    center: { x: 0, y: 0.88, z: -4 },
    size: { x: 6, y: 0.24, z: 5 },
    rotationX: 0.43,
  })
  simulate(uphill, { z: -1 })
  expect(uphill.state.position.y).toBeGreaterThan(1)
})
test('camera shortens at a wall, recovers and follows yaw', async () => {
  const player = await make()
  const camera = new PerspectiveCamera()
  const rig = createCamera(camera)
  const level = { spawn, boxes: [{ ...wall, center: { x: 0, y: 2, z: 3 } }] }
  rig.update(1 / 60, player.state, 0, 0, level)
  expect(camera.position.z).toBeCloseTo(2.32)
  rig.update(1 / 60, player.state, Math.PI / 2, 0, level)
  expect(camera.position.x).toBeGreaterThan(2.32)
  expect(camera.position.x).toBeLessThan(5)
  rig.reset()
  rig.update(1 / 60, player.state, Math.PI / 2, 0, level)
  expect(camera.position.x).toBeCloseTo(5)
})
test('rejects invalid data and releases listeners and scoped entities', async () => {
  const scope = createScope()
  const player = scope.own(await make())
  expect(() => player.configure({ gravity: Infinity })).toThrow()
  expect(() => player.advance(-1)).toThrow()
  expect(() => player.advance(1, { x: NaN })).toThrow()
  await expect(make({ ...wall, size: { x: 1, y: -1, z: 1 } })).rejects.toThrow()
  let ticks = 0
  const off = player.animate(() => ticks++)
  player.advance(1)
  off()
  player.advance(0.1)
  expect(ticks).toBe(30)
  scope.dispose()
  scope.dispose()
  expect(() => player.advance(0.1)).toThrow('disposed')
  expect(() => player.debug()).toThrow('disposed')
})
