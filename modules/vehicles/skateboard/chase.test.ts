import { expect, it } from 'vitest'
import { createSkateChase } from './chase'

it.each([30, 60, 144])('ignores a stall and brief reverse, then turns both ways at %i Hz', (hz) => {
  const chase = createSkateChase()
  const board = { heading: 0, velocity: { x: 0, z: -4 } }
  function roll(z: number, seconds: number) {
    board.velocity.z = z
    for (let i = 0; i < Math.round(hz * seconds); i++) chase.follow(1 / hz, board)
    return Math.cos(chase.heading)
  }
  expect(roll(-4, 0.2)).toBe(1)
  expect(roll(0.35, 1)).toBe(1)
  expect(roll(1.2, 0.055)).toBe(1)
  expect(roll(0, 0.2)).toBe(1)
  expect(roll(2, 0.8)).toBeCloseTo(-1)
  expect(roll(-0.35, 1)).toBeCloseTo(-1)
  expect(roll(-3, 0.8)).toBeCloseTo(1)
})

it('tracks fast carving through ±π and eases off the aerial camera cue after touchdown', () => {
  const chase = createSkateChase()
  const motion = { aerialProgress: 0.5 }
  const board = { heading: 3, velocity: { x: 0, z: 5 }, motion }
  for (let i = 0; i < 60; i++) {
    const angle = board.heading + i / 30
    board.velocity.x = Math.sin(angle) * 8
    board.velocity.z = -Math.cos(angle) * 8
    expect(Math.abs(chase.follow(1 / 60, board) - angle)).toBeLessThan(0.13)
  }
  expect(chase.aerial).toBeGreaterThan(0.9)
  motion.aerialProgress = 0
  chase.follow(1 / 60, board)
  expect(chase.aerial).toBeGreaterThan(0.7)
  expect(() => chase.follow(NaN, board)).toThrow()
  chase.reset()
  expect(chase.aerial).toBe(0)
  expect(chase.follow(0, board)).toBe(3)
})

it('preserves orbit during a drag and at rest, then recenters only yaw while moving', () => {
  const chase = createSkateChase()
  const board = { heading: 0, velocity: { x: 0, z: -4 } }
  const orbit = { yaw: 0.8, pitch: 0.42, looking: true }
  const frames = (n: number) => {
    for (let i = 0; i < n; i++) chase.follow(1 / 60, board, orbit)
    return orbit.yaw
  }
  expect(frames(90)).toBe(0.8)
  orbit.looking = false
  board.velocity.z = 0
  expect(frames(90)).toBe(0.8)
  board.velocity.z = -5
  expect(frames(40)).toBe(0.8)
  orbit.yaw = -1.2
  expect(frames(40)).toBe(-1.2)
  expect(frames(120)).toBeCloseTo(0)
  expect(orbit.pitch).toBe(0.42)
})
