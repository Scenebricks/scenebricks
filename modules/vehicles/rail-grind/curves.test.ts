import { beforeAll, it, expect, onTestFinished } from 'vitest'
import { Vector3 } from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { prepareRails, sampleRail, type Rail } from './index'
import { createSkatePack } from './pack'

beforeAll(async () => {
  await RAPIER.init()
})
const v = (x: number, z: number, y = 0.57) => new Vector3(x, y, z)
const lane = (x: number, id: string): Rail => ({
  id,
  start: v(x, 11),
  via: [v(x, 7), v(x + 1, 2), v(x + 4, -3), v(x + 5, -8)],
  end: v(x + 5, -13),
})
function course(rails = [lane(0, 'port'), lane(1.8, 'starboard')]) {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  world.createCollider(RAPIER.ColliderDesc.cuboid(100, 1, 100).setTranslation(0, -1, 0))
  world.step()
  const pack = createSkatePack(world, rails, { grind: { difficulty: 'Easy', trick: '50-50' } })
  onTestFinished(() => {
    pack.dispose()
    world.free()
  })
  pack.reset({ x: 0, y: 0, z: 17.5 })
  return pack
}
it('samples an open quarter circle by distance and rejects invalid knots', () => {
  const points = Array.from({ length: 10 }, (_, i) =>
    v(5 * Math.cos((i * Math.PI) / 18), 5 * Math.sin((i * Math.PI) / 18)),
  )
  const [track] = prepareRails([
    { id: 'arc', start: points[0], via: points.slice(1, -1), end: points[9] },
  ])
  expect(track.length).toBeCloseTo((5 * Math.PI) / 2, 2)
  const mid = sampleRail(track, track.length / 2)
  expect(mid.axis.dot(mid.side)).toBeCloseTo(0)
  expect(mid.position.x).toBeCloseTo(Math.sqrt(12.5), 2)
  expect(mid.axis.z).toBeCloseTo(Math.SQRT1_2, 2)
  expect(() => prepareRails([{ id: 'bad', start: v(0, 0), via: [v(0, 0)], end: v(0, 3) }])).toThrow()
  expect(() => prepareRails([{ id: 'bad', start: v(0, 0), via: [v(1, 1, 4)], end: v(0, 3) }])).toThrow()
})
it.each([30, 60, 120, 240])('crosses both curves on a flip, jumps back and exits at %i Hz', (hz) => {
  const pack = course()
  const { board, state } = pack
  const step = 1 / hz
  for (let i = 0; i < hz * 2.4; i++)
    pack.advance(step, { push: i < hz ? 1 : 0, ollie: i >= hz && i < 1.5 * hz })
  expect(state).toMatchObject({
    phase: 'grind',
    railId: 'port',
    rightRailId: 'starboard',
    leftRailId: null,
  })
  const prior = state.comboDistance
  pack.advance(0, { transfer: 1, spin: 180, flip: 'Heelflip' })
  for (let i = 0; i < hz * 0.2; i++) pack.advance(step)
  expect(state.targetRailId).toBe('starboard')
  expect(board.state.position.y).toBeGreaterThan(0.76)
  expect(board.state.position.x).toBeGreaterThan(0.45)
  expect(board.state.position.x).toBeLessThan(1.4)
  for (let i = 0; i < hz * 0.7; i++) pack.advance(step)
  expect(state).toMatchObject({ railId: 'starboard', transfers: 1, combo: 2, leftRailId: 'port' })
  expect(board.state.spin.landed).toBe(180)
  expect(board.state.air.landed).toBe('Heelflip')
  expect(state.comboDistance).toBeGreaterThan(prior)
  pack.advance(0, { ollie: true, steer: -1, spin: -360, flip: 'Kickflip' })
  for (let i = 0; i < hz * 0.8; i++) pack.advance(step)
  expect(state).toMatchObject({ railId: 'port', transfers: 2, combo: 3 })
  expect(board.state.air.landed).toBe('Kickflip')
  expect(board.state.spin.landed).toBe(-360)
  pack.advance(step, { exitRail: true })
  for (let i = 0; i < hz; i++) pack.advance(step)
  expect(board.state.grounded).toBe(true)
  expect(state.exit).toBe('pop')
  pack.reset()
  expect(state).toMatchObject({ transfers: 0, leftRailId: null, rightRailId: null, combo: 0 })
})
it('keeps one id, smooth heading and continuous distance in reverse through an S', () => {
  const pack = course()
  const { board, state } = pack
  pack.reset({ x: 5, y: 1.1, z: -13, heading: Math.PI })
  board.state.velocity.z = 6
  let previous = 0,
    maxTurn = 0,
    frames = 0
  const heading = board.state.velocity.clone().normalize()
  for (let i = 0; i < 700; i++) {
    pack.advance(1 / 120)
    if (state.phase === 'grind') {
      expect(state.railId).toBe('port')
      expect(state.combo).toBe(1)
      expect(state.distance).toBeGreaterThanOrEqual(previous)
      if (frames) maxTurn = Math.max(maxTurn, heading.angleTo(board.state.velocity))
      heading.copy(board.state.velocity)
      previous = state.distance
      frames++
    }
  }
  expect(previous).toBeGreaterThan(21)
  expect(maxTurn).toBeLessThan(0.025)
  expect(state.exit).toBe('end')
})
it('disallows an unreachable transfer, lets a centered hop regrind and honors disabled assist', () => {
  const pack = course()
  const { state, board } = pack
  pack.grind.configure({ transferReach: 0 })
  for (let i = 0; i < 280; i++)
    pack.advance(1 / 120, { push: i < 120 ? 1 : 0, ollie: i >= 120 && i < 176 })
  expect(state.rightRailId).toBeNull()
  pack.advance(1 / 120, { transfer: 1 })
  expect(state.phase).toBe('grind')
  expect(() => pack.advance(1 / 120, { transfer: 3 as 1 })).toThrow()
  pack.grind.configure({ transferReach: 2.6 })
  pack.advance(1 / 120, { ollie: true })
  for (let i = 0; i < 89; i++) pack.advance(1 / 120)
  expect(state).toMatchObject({ phase: 'grind', railId: 'port', combo: 2, transfers: 0 })
  pack.grind.configure({ autoCatch: false })
  pack.advance(1 / 120, { transfer: 1 })
  for (let i = 0; i < 140; i++) pack.advance(1 / 120)
  expect(board.state.grounded).toBe(true)
  expect(state.transfers).toBe(0)
})
