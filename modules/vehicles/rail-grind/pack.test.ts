import RAPIER from '@dimforge/rapier3d-compat'
import { Scene, Skeleton, Vector3 } from 'three'
import { beforeAll, expect, it, onTestFinished, vi } from 'vitest'
import { createSkatePack } from './pack'

beforeAll(async () => {
  await RAPIER.init()
})

const dt = 1 / 120
const start = { x: 0, y: 0, z: 17.5 }
const bar = { id: 'flat', start: new Vector3(0, 0.57, 11), end: new Vector3(0, 0.57, 1) }

function park() {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  const floor = world.createCollider(RAPIER.ColliderDesc.cuboid(40, 1, 40).setTranslation(0, -1, 0))
  world.step()
  onTestFinished(() => world.free())
  return { world, floor }
}

it('drives the board, rider and rail through one pack update', () => {
  const { world } = park()
  const pack = createSkatePack(world, [bar], { grind: { trick: '50-50', difficulty: 'Easy' } })
  onTestFinished(pack.dispose)
  pack.reset(start)
  expect(pack.root).toBe(pack.rider.root)
  expect(pack.state).toBe(pack.grind.state)
  for (let i = 0; i < 280; i++) pack.advance(dt, { push: i < 120 ? 1 : 0, ollie: i >= 120 && i < 176 })
  expect(pack.state).toMatchObject({
    phase: 'grind',
    railId: 'flat',
    trick: '50-50',
    difficulty: 'Easy',
  })
  expect(pack.root.position).toEqual(pack.board.state.position)
  pack.advance(dt, { ollie: true })
  expect(pack.advance(dt)).toMatchObject({ phase: 'ride', exit: 'pop' })
  pack.reset(start)
  expect(pack.state).toMatchObject({ phase: 'ride', railId: null, distance: 0, exit: null })
})

it.each([30, 60, 120, 240])('flips into a slide, switches with a tap and flips out at %i Hz', (hz) => {
  const { world } = park()
  const pack = createSkatePack(world, [bar], { grind: { autoCatch: false, difficulty: 'Easy' } })
  onTestFinished(pack.dispose)
  pack.reset(start)
  const { air, motion } = pack.board.state
  const step = 1 / hz
  for (let i = 0; i < 2.4 * hz; i++) {
    pack.advance(step, {
      push: i < hz ? 1 : 0,
      ollie: i >= hz && i < hz * 1.5,
      flip: i === hz ? 'Kickflip' : undefined,
      grind: i === hz * 1.6,
      grindX: -1,
    })
    if (i === hz * 1.8) expect(motion.aerial).toBe('Kickflip')
  }
  expect(pack.state).toMatchObject({ phase: 'grind', trick: 'Noseslide', noseSide: 'Left', combo: 1 })
  expect(air).toMatchObject({ landed: 'Kickflip', count: 1 })
  pack.advance(step, { flip: 'Heelflip', grind: true, grindX: 1, grindZ: -1 })
  pack.advance(step, { ollie: true })
  for (let i = 0; i < hz * 0.2; i++) pack.advance(step)
  expect(motion.aerial).toBe('Heelflip')
  expect(motion.aerialProgress).toBeGreaterThan(0.3)
  for (let i = 0; i < hz * 0.4; i++) pack.advance(step)
  expect(pack.state).toMatchObject({ phase: 'grind', trick: 'Boardslide', combo: 2 })
  expect(air).toMatchObject({ landed: 'Heelflip', count: 2 })
  pack.advance(step, { exitRail: true, flip: 'Shove-it' })
  for (let i = 0; i < hz * 0.2; i++) pack.advance(step)
  expect(motion.aerial).toBe('Shove-it')
  for (let i = 0; i < hz * 0.6; i++) pack.advance(step)
  expect(air).toMatchObject({ active: null, landed: 'Shove-it', count: 3 })
  expect(motion.deckReversed).toBe(true)
  const nose = new Vector3(0, 0, -1).applyQuaternion(pack.root.getObjectByName('Board')!.quaternion)
  expect(nose.z).toBeCloseTo(1)
  expect(pack.state).toMatchObject({ phase: 'ride', railId: null, exit: 'pop' })
  expect(pack.board.state.grounded).toBe(true)
  expect(Math.abs(pack.board.state.position.x)).toBeGreaterThan(0.5)
  pack.reset(start)
  expect(motion.deckReversed).toBe(false)
})

it.each([-360, -180, 180, 360] as const)(
  'combines a %i° spin with either flip on entry, regrind and exit',
  (degrees) => {
    const { world } = park()
    const pack = createSkatePack(world, [bar], { grind: { difficulty: 'Easy', trick: '50-50' } })
    onTestFinished(pack.dispose)
    const { spin, air } = pack.board.state
    const half = Math.abs(degrees) === 180
    for (const flip of ['Kickflip', 'Heelflip'] as const) {
      pack.reset(start)
      for (let tick = 0; tick < 280; tick++) {
        pack.advance(dt, {
          push: tick < 120 ? 1 : 0,
          ollie: tick >= 120 && tick < 176,
          spin: tick === 130 ? degrees : undefined,
          flip: tick === 160 ? flip : undefined,
        })
        if (tick === 207) {
          expect(spin.active).toBe(degrees)
          expect(air.active).toBe(flip)
          expect(spin.yaw * degrees).toBeGreaterThan(0)
          expect(pack.board.state.heading).toBeCloseTo(0)
        }
      }
      expect(pack.state).toMatchObject({ phase: 'grind', combo: 1 })
      expect(air).toMatchObject({ landed: flip, count: 1 })
      expect(spin).toMatchObject({ landed: degrees, count: 1, switched: half })
      const nose = new Vector3(0, 0, -1).applyQuaternion(pack.root.quaternion)
      expect(nose.z).toBeCloseTo(half ? 1 : -1)
      // Queue both between ticks. Regrind the same rail, then pop off.
      pack.advance(0, { spin: degrees, flip, ollie: true })
      for (let i = 0; i < 75; i++) pack.advance(dt)
      expect(pack.state).toMatchObject({ phase: 'grind', combo: 2 })
      expect(air).toMatchObject({ landed: flip, count: 2 })
      expect(spin).toMatchObject({ landed: degrees, count: 2, switched: false })
      pack.advance(dt, { exitRail: true, spin: degrees, flip })
      for (let i = 0; i < 100; i++) pack.advance(dt)
      expect(pack.state).toMatchObject({ phase: 'ride', exit: 'pop' })
      expect(pack.board.state.grounded).toBe(true)
      expect(air).toMatchObject({ landed: flip, count: 3 })
      expect(spin).toMatchObject({ landed: degrees, count: 3, switched: half })
      expect(spin.yaw).toBeCloseTo((3 * degrees * Math.PI) / 180)
    }
    pack.reset(start)
    expect(spin).toMatchObject({ count: 0, switched: false, yaw: 0, active: null, queued: null })
  },
)

it('can skate away after recovery and release an active fall without freeing host resources', () => {
  const { world, floor } = park()
  const scene = new Scene()
  const pack = createSkatePack(world, [bar], { fall: { recovery: 0.6 } })
  onTestFinished(pack.dispose)
  scene.add(pack.root)
  function collide() {
    pack.reset(start)
    for (let i = 0; i < 300 && pack.state.phase === 'ride'; i++) pack.advance(dt, { push: 1 })
    expect(pack.state).toMatchObject({ phase: 'bail', exit: 'impact' })
    expect(pack.fall.state.bodyCount).toBeGreaterThan(1)
    expect(world.impulseJoints.len()).toBeGreaterThan(0)
  }
  collide()
  for (let i = 0; i < 480 && pack.state.phase === 'bail'; i++) pack.advance(dt)
  expect(pack.state.phase).toBe('ride')
  const recovered = pack.board.state.position.clone()
  for (let i = 0; i < 60; i++) pack.advance(dt, { push: 1 })
  expect(pack.board.state.position.distanceTo(recovered)).toBeGreaterThan(0.2)
  collide()
  pack.dispose()
  pack.dispose()
  expect(pack.root.parent).toBeNull()
  expect(() => pack.advance(dt)).toThrow(/disposed/)
  expect(() => pack.board.advance(dt)).toThrow(/disposed/)
  expect(() => pack.rider.pose(pack.board.state)).toThrow(/disposed/)
  expect(() => pack.fall.reset()).toThrow(/disposed/)
  world.step()
  expect(floor.isValid()).toBe(true)
  expect(world.colliders.len()).toBe(1)
  expect(world.bodies.len()).toBe(0)
  expect(world.impulseJoints.len()).toBe(0)
})

it('releases the skinned rider if a later controller rejects its settings', () => {
  const { world, floor } = park()
  const release = vi.spyOn(Skeleton.prototype, 'dispose')
  onTestFinished(() => release.mockRestore())
  expect(() => createSkatePack(world, [bar], { grind: { drag: -1 } })).toThrow(/drag/)
  expect(release).toHaveBeenCalledTimes(1)
  expect(floor.isValid()).toBe(true)
})
