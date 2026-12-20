import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { beforeAll, expect, it, onTestFinished } from 'vitest'
import { createSkatePack } from './pack'
import type { GrindInput, GrindSettings } from './index'

beforeAll(async () => {
  await RAPIER.init()
})

const dt = 1 / 120
const rail = { id: 'bar', start: new Vector3(0, 0.57, 11), end: new Vector3(0, 0.57, -7) }

function setup(grind: Partial<GrindSettings> = {}, rails = [rail]) {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  world.createCollider(RAPIER.ColliderDesc.cuboid(50, 1, 50).setTranslation(0, -1, 0))
  world.step()
  const pack = createSkatePack(world, rails, { grind })
  onTestFinished(() => {
    pack.dispose()
    world.free()
  })
  const step = (ticks: number, input: GrindInput = {}) => {
    for (let i = 0; i < ticks; i++) pack.advance(dt, input)
  }
  // Get to the bar with ordinary inputs. At the default speeds the skater
  // travels 7.012 m between rest and crossing the crown on a full ollie.
  function line(angle = 45, miss = -0.35, z = 5) {
    const heading = (angle * Math.PI) / 180
    pack.reset({ x: miss - Math.sin(heading) * 7.012, y: 0, z: z + Math.cos(heading) * 7.012, heading })
    step(120, { push: 1 })
    step(56, { ollie: true })
  }
  return { pack, step, line, state: pack.state, board: pack.board.state }
}

it('guides a real ollie from both sides in both travel directions without snapping at contact', () => {
  const { line, step, state, board } = setup({ autoCatch: false })
  for (const angle of [-135, -45, 45, 135])
    for (const miss of [-0.35, 0.35]) {
      line(angle, miss)
      step(15)
      expect(state.targetRailId).toBeNull()
      step(1, { grind: true, grindX: 1, grindZ: -1 })
      expect(state).toMatchObject({
        phase: 'ride',
        targetRailId: 'bar',
        railId: null,
        trick: 'Boardslide',
      })
      let before = 0
      for (let i = 0; i < 85 && state.phase === 'ride'; i++) {
        before = board.position.x
        step(1)
        expect(Math.abs(board.position.x - before)).toBeLessThan(0.05)
      }
      expect(Math.abs(before)).toBeLessThan(0.01)
      expect(state).toMatchObject({ phase: 'grind', railId: 'bar', targetRailId: null, combo: 1 })
      expect(board.position.x).toBeCloseTo(0, 6)
      expect(Math.sign(board.velocity.z)).toBe(-Math.sign(Math.cos((angle * Math.PI) / 180)))
      expect(board.speed).toBeGreaterThan(3)
      expect(board.speed).toBeLessThan(4.1)
    }
})

it('keeps a simultaneous short ollie and grind, and only boosts an achievable approach', () => {
  const { pack, step, state, board } = setup({ autoCatch: false })
  for (const [start, expected] of [
    [-3, true],
    [-6, false],
  ] as const) {
    pack.reset({ x: start, y: 0, z: 9, heading: Math.PI / 4 })
    step(120, { push: 1 })
    step(5, { ollie: true })
    step(1, { ollie: true, grind: true, grindX: 1, grindZ: -1 })
    let peak = 0
    for (let i = 0; i < 70; i++) {
      step(1)
      peak = Math.max(peak, board.position.y)
    }
    expect(state.phase === 'grind').toBe(expected)
    if (expected) {
      expect(peak).toBeGreaterThan(0.57)
      expect(state.trick).toBe('Boardslide')
    } else expect(peak).toBeLessThan(0.45)
  }
})

it('reserves steep crossing approaches for deliberate Grind presses', () => {
  const { step, line, state } = setup()
  line(90, 0)
  step(95)
  expect(state).toMatchObject({ phase: 'ride', combo: 0, targetRailId: null })
  line(90, 1.6)
  step(5)
  step(1, { grind: true })
  step(85)
  expect(state).toMatchObject({ phase: 'grind', railId: 'bar', trick: '50-50' })
})

it('does not tug a missed, departing or disabled approach toward the bar', () => {
  const { pack, step, line, state } = setup()
  for (const [angle, miss, z] of [
    [45, -1.6, 5],
    [45, 0, 13],
    [15, 1.14, 5],
    [0, 0.96, 5],
  ]) {
    line(angle, miss, z)
    for (let i = 0; i < 85; i++) {
      step(1, { grind: true })
      expect(state.targetRailId).toBeNull()
    }
    expect(state.combo).toBe(0)
  }
  line()
  step(1)
  expect(state.targetRailId).toBe('bar')
  pack.grind.configure({ magnet: 0 })
  expect(state.targetRailId).toBeNull()
  line()
  step(95, { grind: true })
  expect(state.combo).toBe(0)
  pack.grind.configure({ magnet: 1, autoCatch: false })
  line()
  step(95)
  expect(state.combo).toBe(0)
  for (const magnet of [-0.01, 1.01, NaN]) expect(() => pack.grind.configure({ magnet })).toThrow()
})

it('chooses the better parallel approach and clears the target on reset and deliberate exit', () => {
  const near = { id: 'near', start: new Vector3(0.4, 0.57, 11), end: new Vector3(0.4, 0.57, -7) }
  const { step, line, pack, state } = setup({}, [rail, near])
  line(0, 0, 10.5)
  step(90)
  expect(state.railId).toBe('bar')
  line(0, 0.58)
  step(10)
  expect(state.targetRailId).toBe('near')
  pack.reset()
  expect(state.targetRailId).toBeNull()
  line(0, 0.58)
  step(90)
  expect(state.railId).toBe('near')
  step(1, { exitRail: true, steer: 1 })
  for (let i = 0; i < 80; i++) {
    step(1, { grind: true })
    expect(state.targetRailId).toBeNull()
  }
  expect(state).toMatchObject({ phase: 'ride', exit: 'pop', combo: 1 })
})

it('gives the same assisted landing at 30, 60 and 120 Hz', () => {
  const { pack, line, state, board } = setup()
  function trace(hz: number) {
    line(-40, 0.42)
    const values = []
    for (let i = 1; i <= hz; i++) {
      pack.advance(1 / hz)
      if (i % (hz / 30) === 0)
        values.push([...board.position.toArray(), board.heading, state.targetRailId, state.phase])
    }
    expect(state.phase).toBe('grind')
    return values
  }
  const expected = trace(120)
  expect(trace(30)).toEqual(expected)
  expect(trace(60)).toEqual(expected)
})
