import { it, expect } from 'vitest'
import { createNetClimb } from './index'
const grid = { columns: 18, rows: 22, spacing: 0.32 }
const start = { column: 8, row: 6 }
const dt = 1 / 120
it.each([30, 60, 120, 240])('climbs diagonally and down the same route at %i Hz', (hz) => {
  const rig = createNetClimb(grid, start)
  for (let i = 0; i < 2 * hz; i++) {
    const { contacts } = rig.advance(1 / hz, { x: 1, up: 1 })
    const planted = Object.values(contacts).filter((c) => c.planted)
    expect(planted.length).toBeGreaterThanOrEqual(2)
    for (const { x, y, z } of planted) {
      expect(x / 0.32).toBeCloseTo(Math.round(x / 0.32))
      expect(y / 0.32).toBeCloseTo(Math.round(y / 0.32))
      expect(z).toBeCloseTo(0)
    }
  }
  rig.advance(0.25)
  expect(rig.state).toMatchObject({ row: 10, column: 12, steps: 4 })
  for (let i = 0; i < 2 * hz; i++) rig.advance(1 / hz, { x: -1, up: -1 })
  rig.advance(0.25)
  expect(rig.state).toMatchObject({ ...start, steps: 8 })
})
it('alternates diagonal contacts and moves a free glove above the mesh', () => {
  const rig = createNetClimb(grid, start)
  rig.advance(0.09, { x: 1 })
  const { leftHand, rightHand, leftFoot, rightFoot } = rig.state.contacts
  expect(rightHand.z).toBeGreaterThan(0.13)
  expect(leftFoot.z).toBeGreaterThan(0.13)
  expect(leftHand.planted && rightFoot.planted).toBe(true)
  rig.advance(0.2)
  expect(rightHand.planted && leftFoot.planted).toBe(true)
  expect(leftHand.z).toBeGreaterThan(0.13)
  rig.advance(0.2)
  expect(rig.state).toMatchObject({ column: 9, row: 6, mode: 'hold' })
})
it('buffers a two-knot hop during the previous move and accepts one per press', () => {
  const rig = createNetClimb(grid, start)
  rig.advance(dt, { up: 1 })
  rig.advance(0, { hop: true, x: -1 })
  for (let i = 0; i < 170; i++) rig.advance(dt, { hop: true })
  expect(rig.state).toMatchObject({ column: 6, row: 7, steps: 2 })
})
it('launches from planted boots and catches with both hands before the feet', () => {
  const rig = createNetClimb(grid, start)
  for (let i = 0; i < 64; i++) {
    const { contacts } = rig.advance(dt, { hop: i === 0 })
    for (const tip of Object.values(contacts)) if (tip.planted) expect(tip.z).toBe(0)
    if (i === 3) expect(contacts.leftFoot.planted && !contacts.leftHand.planted).toBe(true)
    if (i === 57) expect(contacts.leftHand.planted && !contacts.leftFoot.planted).toBe(true)
  }
})
it('respects the edges and reverses a top-out for descent', () => {
  const rig = createNetClimb(grid, { row: 19, column: 1 })
  rig.advance(0.1, { x: -1 })
  expect(rig.state.mode).toBe('hold')
  for (let i = 0; i < 120; i++) rig.advance(dt, { up: 1 })
  expect(rig.state.mode).toBe('deck')
  expect(rig.state.contacts.leftFoot.y).toBeCloseTo(grid.rows * grid.spacing)
  expect(rig.state.position.z).toBeLessThan(0)
  rig.advance(dt, { up: -1 })
  for (let i = 0; i < 100; i++) rig.advance(dt)
  expect(rig.state).toMatchObject({ mode: 'hold', column: 1, row: 19 })
  expect(Object.values(rig.state.contacts).every((tip) => tip.planted)).toBe(true)
})
it('updates timing, rejects invalid starts and input and resets in mid-hop', () => {
  const rig = createNetClimb(grid, start)
  rig.configure({ stepTime: 0.25 })
  rig.advance(0.25, { up: 1 })
  expect(rig.state.steps).toBe(1)
  rig.advance(dt, { hop: true })
  rig.reset()
  expect(rig.state).toMatchObject({ ...start, progress: 0, steps: 0, mode: 'hold' })
  expect(() => rig.reset({ column: 0, row: 4 })).toThrow()
  expect(() => rig.configure({ stepTime: -1 })).toThrow()
  expect(() => rig.advance(dt, { x: NaN })).toThrow()
  expect(() => createNetClimb({ ...grid, columns: 1 }, start)).toThrow()
  rig.dispose()
  expect(() => rig.advance(dt)).toThrow(/disposed/)
})
