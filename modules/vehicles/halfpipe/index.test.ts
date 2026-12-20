import { beforeAll, expect, it, onTestFinished } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { PerspectiveCamera } from 'three'
import { createSkateboard } from '../skateboard'
import { createHalfpipe, createProfile, type PipeSettings } from './index'
import { createPipeMesh } from './mesh'
import { followPipe } from './camera'

beforeAll(async () => {
  await RAPIER.init()
})
function setup(options: Partial<PipeSettings> = {}) {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  world.createCollider(RAPIER.ColliderDesc.cuboid(40, 1, 40).setTranslation(0, -1, 0))
  world.step()
  const board = createSkateboard(world)
  const pipe = createHalfpipe(board, {}, options)
  onTestFinished(() => {
    pipe.dispose()
    board.dispose()
    world.free()
  })
  return pipe
}

it('shares metre coordinates across the flat, quarter circles and vertical walls', () => {
  const profile = createProfile({ x: 2, y: -1, z: 4 })
  expect(profile.sample(-7)).toEqual({ pitch: -0, y: 0, z: -7 })
  for (const side of [-1, 1]) {
    const end = profile.sample(side * profile.edge)
    expect(end.z).toBeCloseTo(side * 12)
    expect(end.y).toBeCloseTo(5.55)
    expect(end.pitch).toBeCloseTo((side * Math.PI) / 2)
  }
  const mesh = createPipeMesh(profile)
  expect(mesh.position.toArray()).toEqual([2, -1, 4])
  mesh.geometry.computeBoundingBox()
  expect(mesh.geometry.boundingBox!.max.y).toBeGreaterThan(profile.lip)
  expect(mesh.geometry.boundingBox!.max.z).toBeCloseTo(14.5)
  mesh.geometry.dispose()
  mesh.material.dispose()
  expect(() => createProfile({ width: 0 })).toThrow()
  expect(() => createProfile({ radius: NaN })).toThrow()
})
it.each([8, 14.8])(
  'reverses by gravity and conserves energy over an unpowered run at %f m/s',
  (speed) => {
    const pipe = setup({ friction: 0, pump: 0 })
    const b = pipe.board.state
    pipe.reset(speed)
    let high = -Infinity,
      low = Infinity,
      maxError = 0
    for (let i = 0; i < 120 * 36; i++) {
      pipe.advance(1 / 120)
      high = Math.max(high, b.position.z)
      low = Math.min(low, b.position.z)
      maxError = Math.max(maxError, Math.abs(b.velocity.lengthSq() + 28 * b.position.y - speed * speed))
    }
    expect(high).toBeGreaterThan(9)
    expect(low).toBeLessThan(-9)
    expect(maxError).toBeLessThan(0.04)
    if (speed === 8) expect(pipe.state.launches).toBe(0)
    else expect(pipe.state.landings).toBeGreaterThan(6)
  },
)
it('pumps from rest, brakes and carries both flips and both spin stances through the catch', () => {
  const pipe = setup()
  const { state, board } = pipe
  pipe.reset(0)
  pipe.advance(0, { spin: 360, flip: 'Kickflip', ollie: true })
  let onWall = false
  let inAir = false
  let switchedWall = false
  for (let i = 0; i < 120 * 11; i++) {
    pipe.advance(1 / 120, { push: 1 })
    if (board.state.grounded && Math.abs(board.state.normal.z) > 0.999) onWall = true
    if (state.height > 1 && board.state.air.active === 'Kickflip' && board.state.spin.active === 360)
      inAir = true
    if (state.launches === 2 && state.phase === 'air' && state.wall === 1 && !switchedWall) {
      switchedWall = true
      pipe.advance(0, { spin: -180, flip: 'Heelflip' })
    }
    if (state.landings === 2) break
  }
  expect([onWall, inAir, switchedWall]).toEqual([true, true, true])
  expect(board.state.air).toMatchObject({ count: 2, landed: 'Heelflip' })
  expect(board.state.spin).toMatchObject({ count: 2, landed: -180, switched: true })
  expect(board.state.grounded).toBe(true)
  expect(state.bestAir).toBeGreaterThan(1.5)
  for (let i = 0; i < 120 * 9; i++) pipe.advance(1 / 120, { brake: 1 })
  expect(board.state.speed).toBeLessThan(0.1)
})
it('uses the same fixed clock at 30, 60, 120 and 240 Hz, preserving lateral speed in flight', () => {
  const pipe = setup()
  const frames = [30, 60, 120, 240].map((hz) => {
    pipe.reset()
    for (let i = 0; i < 9 * hz; i++) {
      const prior = pipe.state.phase
      const lateral = pipe.state.lateralSpeed
      pipe.advance(1 / hz, { push: 1, steer: i < hz * 1.5 ? 0.33 : 0 })
      if (prior === 'air' && pipe.state.phase === 'air') expect(pipe.state.lateralSpeed).toBe(lateral)
    }
    return { ...pipe.state, position: pipe.board.state.position.toArray() }
  })
  for (const frame of frames) expect(frame).toEqual(frames[0])
  expect(frames[0].landings).toBeGreaterThanOrEqual(2)
})
it('hands an open side back to the street with outward momentum and no second physics clock', () => {
  const pipe = setup()
  const board = pipe.board
  board.reset({ x: -10, y: 0, z: 0, heading: Math.PI / 2 })
  board.state.velocity.x = 4
  board.air.select('Kickflip')
  board.spin.select(-180)
  expect(pipe.enter()).toBe(true)
  expect(board.state.air.queued).toBe('Kickflip')
  expect(board.state.spin.queued).toBe(-180)
  expect(pipe.enter()).toBe(false)
  for (let i = 0; i < 120 * 5; i++) pipe.advance(1 / 120, { steer: 1 })
  expect(pipe.state.phase).toBe('exit')
  expect(board.state.position.x).toBeGreaterThanOrEqual(11)
  const x = board.state.position.x
  expect(board.advance(1 / 60).position.x).toBeGreaterThan(x)
  expect(pipe.enter()).toBe(false)
})
it('holds the lane at the wall edge until the player steers out on flat ground', () => {
  const pipe = setup({ friction: 0 })
  const { board, state } = pipe
  board.reset({ x: 10.8, y: 0, z: -6.99 })
  board.state.velocity.z = -15
  expect(pipe.enter()).toBe(true)
  for (let i = 0; i < 120; i++) pipe.advance(1 / 120, { steer: 1 })
  expect(state.phase).toBe('air')
  expect(board.state.position.x).toBe(11)
  for (let i = 0; i < 120 * 2; i++) pipe.advance(1 / 120)
  expect(state.phase).toBe('ride')
  expect(state.wall).toBe(0)
  pipe.advance(1 / 120, { steer: 1 })
  expect(state.phase).toBe('exit')
  expect(pipe.canEnter()).toBe(false)
})
it('resets in flight, respects boost limits, validates settings and leaves host resources intact', () => {
  const pipe = setup({ friction: 0 })
  const camera = new PerspectiveCamera()
  pipe.reset()
  pipe.advance(0, { flip: 'Kickflip', spin: 180 })
  for (let i = 0; i < 120 * 2 && pipe.state.phase !== 'air'; i++) pipe.advance(1 / 120)
  expect(pipe.state.phase).toBe('air')
  followPipe(camera, pipe)
  expect(camera.position.toArray().every(Number.isFinite)).toBe(true)
  pipe.reset()
  expect(pipe.board.state.spin.active).toBeNull()
  expect(pipe.board.state.air.count).toBe(0)
  pipe.configure({ pop: 2, speedLimit: 15 })
  for (let i = 0; i < 120 * 45; i++) pipe.advance(1 / 120, { push: 1, ollie: i % 2 === 0 })
  expect(pipe.state.bestAir).toBeCloseTo((Math.sqrt(15 ** 2 - 28 * 5.55) + 2) ** 2 / 28, 2)
  expect(() => pipe.configure({ pump: NaN })).toThrow()
  expect(() => pipe.advance(1 / 120, { steer: Infinity })).toThrow()
  expect(() => pipe.advance(-1)).toThrow()
  pipe.dispose()
  expect(() => pipe.advance(0)).toThrow(/disposed/)
  expect(() => pipe.board.reset()).not.toThrow()
})
