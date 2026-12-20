import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, expect, it, onTestFinished } from 'vitest'
import { createSkateboard, flipFor, type Aerial } from './index'

beforeAll(async () => {
  await RAPIER.init()
})

function setup() {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  world.createCollider(RAPIER.ColliderDesc.cuboid(30, 1, 30).setTranslation(0, -1, 0))
  world.step()
  const board = createSkateboard(world)
  onTestFinished(() => {
    board.dispose()
    world.free()
  })
  return board
}

it('keeps the ollie trajectory at different render rates and credits only a touchdown', () => {
  const board = setup()
  function ride(rate: number, flip?: Aerial) {
    board.reset()
    const samples = []
    for (let i = 0; i < rate * 2.5; i++) {
      const s = board.advance(1 / rate, {
        push: i < rate ? 1 : 0,
        ollie: i >= rate && i < rate * 1.5,
        flip: i === rate ? flip : undefined,
      })
      if (i === rate * 1.8 - 1 && flip) {
        expect(s.air).toMatchObject({ active: flip, count: 0, landed: null, queued: null })
        expect(s.motion.aerialProgress).toBeCloseTo(0.51, 2)
      }
      if ((i + 1) % (rate / 10) === 0) samples.push(s.position.toArray())
    }
    expect(board.state.air).toMatchObject({ active: null, count: flip ? 1 : 0, landed: flip ?? null })
    expect(board.state.motion.aerial).toBeUndefined()
    return samples
  }
  const reference = ride(120)
  for (const rate of [30, 60, 120, 240])
    for (const x of [-1, 0, 1]) expect(ride(rate, flipFor(x))).toEqual(reference)
})

it('buffers short taps, accepts a late flick, ignores repeats and clears on reset', () => {
  const { advance, state, reset } = setup()
  advance(1 / 240, { ollie: true })
  advance(0.1)
  expect(state.grounded).toBe(false)
  advance(0.04, { flip: 'Heelflip' })
  advance(0.05, { flip: 'Shove-it' })
  expect(state.motion.aerial).toBe('Heelflip')
  advance(0.2)
  advance(0.15)
  expect(state.air.landed).toBe('Heelflip')
  advance(0.04, { ollie: true })
  advance(0.25)
  advance(0.1, { flip: 'Kickflip' })
  expect(state.air).toEqual({ active: null, queued: null, landed: null, count: 1 })
  advance(0.25)
  advance(0.02, { ollie: true, flip: 'Shove-it' })
  advance(0.05)
  expect(state.motion.aerial).toBe('Shove-it')
  reset()
  expect(state.air).toEqual({ active: null, queued: null, landed: null, count: 0 })
  expect(state.motion.aerialProgress).toBeUndefined()
})

it('rejects unknown flips, leaving the last valid selection intact', () => {
  const { advance, state } = setup()
  expect([-0.4, -0.39, 0.4].map(flipFor)).toEqual(['Heelflip', 'Kickflip', 'Shove-it'])
  expect(() => flipFor(Infinity)).toThrow()
  advance(0, { flip: 'Kickflip' })
  expect(() => advance(0, { flip: 'Unknown' as Aerial })).toThrow(/aerial/)
  expect(state.air.queued).toBe('Kickflip')
})
