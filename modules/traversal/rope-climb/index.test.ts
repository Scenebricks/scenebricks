import { beforeAll, it, expect, onTestFinished } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { createRopeClimb, harnessHeight, type RopeSettings } from './index'

beforeAll(async () => {
  await RAPIER.init()
})
const lines = [-4.65, 0, 4.65].map((x, i) => ({ id: 'line-' + i, x, y: 8.65, length: 9 }))
const spawn = { id: 'line-0', radius: 7.4 }
const dt = 1 / 120
function setup(options: Partial<RopeSettings> = {}) {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  onTestFinished(() => world.free())
  world.createCollider(RAPIER.ColliderDesc.cuboid(3.25, 0.25, 2).setTranslation(10.25, 1.17, 0))
  world.step()
  const rig = createRopeClimb(world, lines, spawn, options)
  onTestFinished(rig.dispose)
  return { world, rig }
}
it.each([30, 60, 120, 240])('climbs without swinging and conserves the grip distance at %i Hz', (hz) => {
  const { rig } = setup()
  for (let i = 0; i < hz; i++) rig.advance(1 / hz, { climb: 1 })
  expect(rig.state.position.y).toBeCloseTo(3.65)
  expect(rig.state.position.x).toBeCloseTo(-4.65)
  rig.configure({ climbSpeed: 1.5 })
  for (let i = 0; i < hz; i++) rig.advance(1 / hz, { climb: -1, swing: 1 })
  const {
    lines: [line],
    position: p,
  } = rig.state
  expect(Math.hypot(p.x - line.x, p.y - line.y)).toBeCloseTo(6.5)
  expect(line.angle).toBeGreaterThan(0.2)
  expect(rig.state.velocity.x).toBeGreaterThan(0)
})
it('carries the swing through two transfers and lands on a Rapier deck', () => {
  const { rig } = setup()
  const { state } = rig
  const grabs = new Set<string>()
  for (let tick = 0; tick < 600; tick++) {
    const prev = state.velocity.x
    rig.advance(dt, {
      climb: tick < 78 ? 1 : tick >= 328 && tick < 387 ? -1 : 0,
      swing: tick >= 88 && tick < 174 ? 1 : 0,
      jump: [174, 258, 432].includes(tick),
    })
    if (state.rope) grabs.add(state.rope)
    if (tick === 174) {
      expect(state.mode).toBe('air')
      expect(state.velocity.x).toBeGreaterThan(prev)
    }
  }
  expect([...grabs]).toEqual(lines.map((l) => l.id))
  expect(state).toMatchObject({ mode: 'deck', rope: null, transfers: 2 })
  expect(state.position.y).toBeCloseTo(1.42 + harnessHeight)
  expect(state.position.x).toBeGreaterThan(7)
  rig.reset()
  expect(state).toMatchObject({ mode: 'rope', rope: 'line-0', transfers: 0, climbed: 0, time: 0 })
  expect(state.lines.every((l) => l.angle === 0 && l.omega === 0)).toBe(true)
})
it('preserves a tap through substeps and requires a new press for manual catches', () => {
  const { rig } = setup({ autoGrab: false })
  rig.advance(0, { jump: true })
  for (let i = 0; i < 97; i++) rig.advance(dt, { jump: true })
  expect(rig.state.mode).toBe('air')
  rig.advance(dt)
  expect(rig.advance(dt, { jump: true })).toMatchObject({ rope: 'line-1', transfers: 1 })
  for (let i = 0; i < 50; i++) rig.advance(dt, { jump: true })
  expect(rig.state.mode).toBe('rope')
})
it('coasts under gravity, loses energy with damping and releases without an impulse', () => {
  const { rig } = setup({ damping: 0.8 })
  for (let i = 0; i < 70; i++) rig.advance(dt, { swing: 1 })
  const line = rig.state.lines[0]
  const energy = () =>
    14 * line.radius * (1 - Math.cos(line.angle)) + 0.5 * (line.omega * line.radius) ** 2
  const before = energy()
  for (let i = 0; i < 300; i++) rig.advance(dt)
  expect(energy()).toBeLessThan(before * 0.4)
  const v = rig.state.velocity.x
  expect(rig.advance(dt, { drop: true }).velocity.x).toBeCloseTo(v)
  for (let i = 0; i < 85; i++) rig.advance(dt)
  expect(rig.state.mode).toBe('air')
})
it('enforces both stops and rejects invalid input without freeing the host world', () => {
  const { rig, world } = setup()
  for (let i = 0; i < 5; i++) rig.advance(0.25, { climb: -1 })
  expect(rig.state.lines[0].radius).toBe(9)
  for (let i = 0; i < 16; i++) rig.advance(0.25, { climb: 1 })
  expect(rig.state.lines[0].radius).toBe(1.05)
  expect(() => createRopeClimb(world, [lines[0], lines[0]], spawn)).toThrow()
  expect(() => rig.reset({ ...spawn, radius: 0 })).toThrow()
  expect(() => rig.advance(-dt)).toThrow()
  expect(() => rig.advance(dt, { climb: NaN })).toThrow()
  expect(() => rig.configure({ reach: 3 })).toThrow()
  rig.dispose()
  expect(() => rig.advance(dt)).toThrow(/disposed/)
  expect(world.colliders.len()).toBe(1)
})
