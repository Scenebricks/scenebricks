import * as T from 'three'
import { disposeScene } from '../../../../apps/playground/art'
import type { Motorcycle } from '../index'
/** A second host-created mesh driven by the same pose, with no import from model.ts. */
export function electric(scene: T.Scene, color: string) {
  const root = new T.Group(),
    fork = new T.Group()
  scene.add(root)
  root.add(fork)
  fork.position.set(0, 0.35, -0.77)
  const dark = new T.MeshStandardMaterial({ color: 0x102338 }),
    trim = new T.MeshStandardMaterial({ color }),
    cyan = new T.MeshBasicMaterial({ color: 0x60ffed })
  function part(
    parent: T.Group,
    geo: T.BufferGeometry,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    angle = 0,
  ) {
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.rotation.x = angle
    mesh.castShadow = true
    parent.add(mesh)
    return mesh
  }
  function tyre(parent: T.Group, y: number, z: number) {
    const wheel = new T.Group()
    parent.add(wheel)
    wheel.position.set(0, y, z)
    part(wheel, new T.CylinderGeometry(0.35, 0.35, 0.22, 24), dark, 0, 0, 0).rotation.z = Math.PI / 2
    for (const k of [-1, 1]) {
      part(wheel, new T.TorusGeometry(0.265, 0.023, 5, 24), cyan, 0.115 * k, 0, 0).rotation.y =
        Math.PI / 2
      part(wheel, new T.BoxGeometry(0.02, 0.44, 0.055), trim, 0.118 * k, 0, 0)
    }
    return wheel
  }
  const front = tyre(fork, 0, 0),
    rear = tyre(root, 0.35, 0.77)
  for (const k of [-1, 1]) {
    part(fork, new T.BoxGeometry(0.075, 0.62, 0.08), dark, k * 0.17, 0.27, 0.1, 0.38)
    part(root, new T.BoxGeometry(0.08, 0.11, 0.83), dark, k * 0.17, 0.44, 0.42, 0.25)
    part(root, new T.BoxGeometry(0.03, 0.07, 0.78), cyan, k * 0.235, 0.59, -0.06, 0.18)
  }
  part(root, new T.BoxGeometry(0.47, 0.38, 1.12), dark, 0, 0.61, -0.035, 0.18)
  part(root, new T.BoxGeometry(0.34, 0.16, 1.15), trim, 0, 0.8, 0.05, -0.13)
  part(root, new T.BoxGeometry(0.32, 0.21, 0.66), trim, 0, 0.94, -0.36, 0.4)
  part(root, new T.BoxGeometry(0.33, 0.057, 0.09), cyan, 0, 1.04, -0.64, 0.4)
  part(root, new T.IcosahedronGeometry(0.23, 1), dark, 0, 1.07, -0.03).scale.set(1, 0.8, 1.9)
  return {
    root,
    update(s: Motorcycle['state']) {
      root.position.copy(s.position)
      root.quaternion.copy(s.rotation)
      fork.rotation.y = s.steer
      front.rotation.x = s.frontSpin
      rear.rotation.x = s.rearSpin
    },
    dispose() {
      root.removeFromParent()
      disposeScene(root)
    },
  }
}
