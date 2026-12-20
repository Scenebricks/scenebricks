import { it, expect, beforeAll, onTestFinished } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { createSkatePark } from './index'
import { parkReplay } from './demo/lines'

beforeAll(async () => {
  await RAPIER.init()
})
function setup() {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  const park = createSkatePark(world)
  const replay = parkReplay(park)
  onTestFinished(() => {
    park.dispose()
    world.free()
  })
  return { park, world, replay, board: park.pack.board.state }
}
it('plays both transfers, a flip and a spin before the final turn', () => {
  const { park, replay, board } = setup()
  replay.start()
  for (let i = 0; i < 370; i++) replay.advance(1 / 60)
  expect(park.state).toMatchObject({ phase: 'grind', railId: 'coral', transfers: 2, combo: 3 })
  expect(board.air.count).toBe(2)
  expect(board.spin.count).toBe(2)
})
it('lands on the descending handrail then rolls out below the stairs', () => {
  const { park, board } = setup()
  park.reset('Stairs')
  for (let i = 0; i < 305; i++)
    park.advance(1 / 120, { push: i < 120 ? 1 : 0, ollie: i >= 120 && i < 176 })
  expect(park.state.railId).toBe('steps')
  expect(board.velocity.y).toBeLessThan(-1)
  for (let i = 0; i < 185; i++) park.advance(1 / 120)
  expect(park.state.exit).toBe('end')
  expect(board.position.y).toBeCloseTo(0)
  expect(board.speed).toBeGreaterThan(8)
})
it('drops from the high deck and lands a spinning flip beyond the gap', () => {
  const { park, board } = setup()
  park.reset('Big air')
  let top = 0,
    air = 0
  for (let i = 0; i < 610; i++) {
    park.advance(1 / 120, {
      push: 1,
      spin: i === 300 ? 360 : undefined,
      flip: i === 300 ? 'Kickflip' : undefined,
    })
    if (!board.grounded) {
      air++
      top = Math.max(top, board.position.y)
    }
  }
  expect(top).toBeGreaterThan(6)
  expect(air).toBeGreaterThan(115)
  expect(board).toMatchObject({ grounded: true, spin: { landed: 360 }, air: { landed: 'Kickflip' } })
  expect(board.position.x).toBeGreaterThan(-3)
})
it('rolls down and back out of the concrete bowl without false lip hops', () => {
  const { park, board } = setup()
  park.reset('Bowl')
  let floor = 0
  for (let i = 0; i < 610; i++) {
    park.advance(1 / 120, { push: 1 })
    floor = Math.min(floor, board.position.y)
    expect(board.grounded).toBe(true)
  }
  expect(floor).toBeCloseTo(-3.1)
  expect(board.position.z).toBeLessThan(-35)
  expect(board.position.y).toBeCloseTo(0)
})
it.each([-1, 1])('launches off the bowl lip and lands a spinning flip heading %i', (direction) => {
  const { park, board } = setup()
  park.reset('Bowl')
  park.pack.reset({ x: 26, y: 0, z: -19 + direction * 22, heading: direction === 1 ? 0 : Math.PI })
  let top = 0
  for (let i = 0; i < 715; i++) {
    park.advance(1 / 120, {
      push: 1,
      flip: i === 445 ? 'Kickflip' : undefined,
      spin: i === 445 ? 180 : undefined,
    })
    top = Math.max(top, board.position.y)
  }
  expect(top).toBeGreaterThan(0.32)
  expect(board).toMatchObject({ grounded: true, spin: { landed: 180 }, air: { landed: 'Kickflip' } })
  expect((board.position.z + 19) * direction).toBeLessThan(-15)
})
it('hands over from the flat to the pipe and back without leaking supports', () => {
  const { world, park, board } = setup()
  park.pack.reset({ x: -14.5, y: 0, z: 12, heading: -Math.PI / 2 })
  for (let i = 0; i < 130; i++) park.advance(1 / 120, { push: 1 })
  expect(park.pipe.state.phase).toBe('ride')
  for (let i = 0; i < 125; i++) park.advance(1 / 120, { steer: 1 })
  expect(park.pipe.state.phase).toBe('exit')
  expect(board.position.x).toBeGreaterThan(-15)
  expect(board.grounded).toBe(true)
  park.reset('Halfpipe')
  for (let i = 0; i < 840; i++)
    park.advance(1 / 120, {
      push: 1,
      spin: i === 0 ? 360 : undefined,
      flip: i === 0 ? 'Heelflip' : undefined,
    })
  expect(park.pipe.state.landings).toBeGreaterThanOrEqual(2)
  expect(board.spin.count).toBe(1)
  expect(board.air.count).toBe(1)
  park.reset('Pier')
  expect(park.pipe.state).toMatchObject({ phase: 'exit', launches: 0, landings: 0, bestAir: 0 })
  expect(() => park.configure({ pump: 99 })).toThrow()
  park.dispose()
  expect(world.bodies.len()).toBe(0)
  expect(world.colliders.len()).toBe(0)
  expect(() => park.advance(1 / 60)).toThrow(/disposed/)
})
it('keeps street riders outside the sides of each vertical transition', () => {
  const { park, board } = setup()
  for (const z of [1, 3, 21, 23])
    for (const sign of [1, -1]) {
      park.pack.reset({ x: -26 + 13 * sign, y: 0, z, heading: (-sign * Math.PI) / 2 })
      for (let i = 0; i < 270; i++) {
        park.advance(1 / 120, { push: 1 })
        expect((board.position.x + 26) * sign).toBeGreaterThanOrEqual(11)
      }
    }
})
