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
