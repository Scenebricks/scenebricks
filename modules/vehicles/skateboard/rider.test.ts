import { beforeAll, expect, it } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { Box3, Mesh, MeshToonMaterial, Scene, Vector3 } from 'three'
import { createRider } from './rider'
import { createSkateboard } from './index'

beforeAll(async () => {
  await RAPIER.init()
})

it('uses the same push and ollie targets on either visual profile and supports swapping midair', () => {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  world.createCollider(RAPIER.ColliderDesc.cuboid(100, 1, 100).setTranslation(0, -1, 0))
  world.step()
  const board = createSkateboard(world)
  const original = createRider()
  let panda = createRider('stylized')
  const point = new Vector3(),
    other = new Vector3()
  const phases = new Set<string>()
  let samples = 0
  try {
    for (let tick = 0; tick < 270; tick++) {
      const state = board.advance(1 / 120, { push: tick < 58 ? 1 : 0, ollie: tick >= 65 && tick < 128 })
      if (tick === 152) {
        expect(state.grounded).toBe(false)
        panda.dispose()
        panda = createRider('stylized')
      }
      original.pose(state)
      panda.pose(state)
      phases.add(state.motion.phase)
      if (state.motion.planted) {
        const sole = new Box3().setFromObject(panda.root.getObjectByName('Rear foot')!, true)
        expect(sole.min.y).toBeCloseTo(0, 3)
        samples++
      }
      for (const target of [
        'Hips',
        'Board',
        'Rear foot',
        'Front foot',
        'Rear hand',
        'Front hand',
        'Front knee',
        'Rear knee',
      ]) {
        original.root.getObjectByName(target)!.getWorldPosition(point)
        panda.root.getObjectByName(target)!.getWorldPosition(other)
        expect(point.distanceTo(other)).toBeLessThan(1e-7)
      }
    }
    expect(samples).toBeGreaterThan(8)
    for (const phase of ['push', 'load', 'pop', 'float', 'descend', 'land'])
      expect(phases.has(phase)).toBe(true)
  } finally {
    original.dispose()
    panda.dispose()
    board.dispose()
    world.free()
  }
})

it('batches the avatar and releases all geometry, materials and the toon ramp exactly once', () => {
  const scene = new Scene()
  const rider = createRider('stylized')
  scene.add(rider.root)
  const materials = new Set()
  let draws = 0,
    triangles = 0,
    geometryDisposals = 0,
    materialDisposals = 0,
    rampDisposals = 0
  rider.root.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return
    draws++
    triangles += mesh.geometry.index!.count / 3
    mesh.geometry.addEventListener('dispose', () => geometryDisposals++)
    if (materials.has(mesh.material)) return
    materials.add(mesh.material)
    mesh.material.addEventListener('dispose', () => materialDisposals++)
    if (mesh.material instanceof MeshToonMaterial)
      mesh.material.gradientMap!.addEventListener('dispose', () => rampDisposals++)
  })
  expect(draws).toBeLessThanOrEqual(40)
  expect(triangles).toBeLessThan(45_000)
  rider.dispose()
  rider.dispose()
  expect(scene.children).toHaveLength(0)
  expect(geometryDisposals).toBe(draws)
  expect(materialDisposals).toBe(2)
  expect(rampDisposals).toBe(1)
})
