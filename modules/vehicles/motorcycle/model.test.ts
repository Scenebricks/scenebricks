import * as T from 'three'
import { it, expect } from 'vitest'
import { createModel, type MotorcyclePose } from './model'

it('keeps wheels on their simulated hubs and gloves and boots on their mount points across stunt poses', () => {
  const world = new T.Scene()
  const rig = createModel(world, { color: '#83f5dc' })
  const { root, mounts: m } = rig
  const position = (node: T.Object3D) => node.getWorldPosition(new T.Vector3())
  const pose: MotorcyclePose = {
    position: new T.Vector3(),
    rotation: new T.Quaternion(),
    steer: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    tuck: 0,
    slip: 0,
    frontSpin: 0,
    rearSpin: 0,
  }
  const expected = new T.Vector3()
  let maxError = 0
  for (let i = 0; i < 360; i++) {
    pose.speed = i % 22
    pose.position.set(i * 0.38, 0, -i * 0.65)
    pose.pitch = Math.cos(i * 0.067)
    pose.roll = 0.67 * Math.sin(i * 0.22)
    pose.steer = 0.48 * Math.cos(i * 0.073)
    pose.rotation.setFromEuler(new T.Euler(pose.pitch, i * 0.15, pose.roll, 'YXZ'))
    pose.frontSpin = -0.37 * i
    pose.rearSpin = -0.49 * i
    pose.tuck = (1 + Math.sin(i * 0.05)) / 2
    pose.slip = 0.88 * Math.cos(i * 0.14)
    rig.update(pose)
    root.updateMatrixWorld(true)
    root.traverse((node) => {
      if (!node.matrixWorld.elements.every(Number.isFinite)) throw Error('Invalid pose: ' + node.name)
    })
    for (const [name, z] of [
      ['frontWheel', -0.77],
      ['rearWheel', 0.77],
    ] as const) {
      expected.set(0, 0.35, z).applyQuaternion(pose.rotation).add(pose.position)
      maxError = Math.max(maxError, position(m[name]).distanceTo(expected))
    }
    for (const side of ['left', 'right']) {
      maxError = Math.max(
        maxError,
        position(m[side + 'Grip']).distanceTo(position(m[side + 'Hand'])),
        position(m[side + 'Peg']).distanceTo(position(m[side + 'Foot'])),
      )
    }
  }
  expect(maxError).toBeLessThan(1e-11)
  expect(m.frontWheel.rotation.x).toBe(pose.frontSpin)
  expect(m.rearWheel.rotation.x).toBe(pose.rearSpin)
  rig.dispose()
})

it('releases only its own materials and geometry once, even with a host attachment', () => {
  const scene = new T.Scene(),
    rig = createModel(scene)
  let geometries = 0,
    released = 0,
    foreignDisposed = false,
    materials = 0
  rig.root.traverse((n) => {
    if (n instanceof T.Mesh) {
      if (!geometries) n.material.addEventListener('dispose', () => materials++)
      geometries++
      n.geometry.addEventListener('dispose', () => released++)
    }
  })
  const prop = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial())
  prop.geometry.addEventListener('dispose', () => (foreignDisposed = true))
  rig.mounts.seat.add(prop)
  rig.dispose()
  rig.dispose()
  expect(scene.children).toHaveLength(0)
  expect(geometries).toBeGreaterThan(8)
  expect(released).toBe(geometries)
  expect(materials).toBe(1)
  expect(foreignDisposed).toBe(false)
  prop.geometry.dispose()
  prop.material.dispose()
})
