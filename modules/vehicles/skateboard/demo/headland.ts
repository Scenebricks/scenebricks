import * as T from 'three'
import { scenery, seeded } from '../../../../apps/playground/art'
import { coast } from './coast'
import { court } from './surface'

/** Wind-shaped crowns use one shared mesh, with the sunny tips painted into its vertices. */
function grove(scene: T.Scene) {
  const { add, rock, bake } = scenery(scene)
  const random = seeded(514)
  const leaves = new T.IcosahedronGeometry(1, 1)
  const positions = leaves.getAttribute('position')
  const colors = new T.BufferAttribute(new Float32Array(positions.count * 3), 3)
  const base = new T.Color('#346371'),
    tips = new T.Color('#fffd97')
  for (let i = 0; i < positions.count; i++) {
    const light = 0.45 + positions.getY(i) * 0.51 - positions.getX(i) * 0.14
    const tint = base.clone().lerp(tips, T.MathUtils.smoothstep(light, 0.05, 1))
    colors.setXYZ(i, tint.r, tint.g, tint.b)
  }
  leaves.setAttribute('color', colors)
  const clusters = new T.InstancedMesh(leaves, new T.MeshLambertMaterial({ vertexColors: true }), 360)
  const transform = new T.Object3D()
  let n = 0
  function crown(x: number, y: number, z: number, w: number, h: number, color: string) {
    transform.position.set(x, y, z)
    transform.scale.set(w, h, w * 0.87)
    transform.rotation.set(0, random() - 0.5, random() * 0.33 - 0.21)
    transform.updateMatrix()
    clusters.setColorAt(n, new T.Color(color))
    clusters.setMatrixAt(n++, transform.matrix)
  }
  function branch(x: number, y: number, z: number, dx: number, dy: number, width: number) {
    add(
      new T.CylinderGeometry(0.48, 1, 1, 7),
      '#764739',
      x + dx / 2,
      y + dy / 2,
      z,
      width,
      Math.hypot(dx, dy),
      width,
      0,
      0,
      -Math.atan2(dx, dy),
    )
  }
  function pine(x: number, z: number, h: number) {
    branch(x, -0.14, z, -0.7, h * 0.57, 0.38)
    for (let k = 0; k < 3; k++) {
      const dx = k === 0 ? -1.63 : k === 1 ? 1.08 : -0.5
      const height = h * (0.46 + k * 0.135)
      branch(x - 0.55, h * 0.39, z, dx, height - h * 0.39, 0.21)
      const tone = ['#299777', '#66b565', '#9bc649'][k]
      const r = h * (k === 2 ? 0.24 : 0.2)
      for (let j = 0; j < 6; j++) {
        const a = j * 2.4
        crown(
          x - 0.59 + dx + Math.sin(a) * r * 0.68,
          height + j * r * 0.12,
          z + Math.cos(a) * r * 0.7,
          r * (0.86 + random() * 0.46),
          r * (0.53 + random() * 0.26),
          tone,
        )
      }
    }
  }
  for (const [x, z, h] of [
    [-20, -17, 8],
    [-19.7, -10, 5],
    [-20, 5, 9],
    [-20, 19, 6],
    [-12, 26, 9],
    [4, 26, 6],
    [20, 22, 10],
    [20, 4, 6],
    [20, -16, 8],
    [13, -26, 9],
    [9, -26, 6],
  ])
    pine(x, z, h)
  for (let i = 0; i < 128; i++) {
    const side = i % 2 ? -1 : 1
    const x = i < 70 ? side * (19.86 + random() * 1.3) : random() * 36 - 18
    const z = i < 70 ? random() * 48 - 24 : side * (25.86 + random())
    crown(x, 0.45, z, 0.8 + random(), 0.6 + random() * 0.71, i % 4 ? '#88c457' : '#ffae46')
    if (i % 3 === 1) rock('#68686d', x, 0.19, z, 0.9, 1.2, 1.4, random())
  }
  clusters.count = n
  clusters.castShadow = clusters.receiveShadow = true
  scene.add(clusters)
  bake()
}

export function headland(scene: T.Scene, capture: boolean) {
  scene.fog = new T.FogExp2('#badeee', 0.0084)
  scene.add(new T.HemisphereLight('#fff5e3', '#afbfe8', 1.72))
  const sun = new T.DirectionalLight('#ffe6b9', 2.31)
  sun.position.set(-20, 28, -16)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(capture ? 2048 : 1024)
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 2, far: 95 })
  sun.shadow.bias = -0.00035
  sun.shadow.normalBias = 0.02
  sun.shadow.radius = 1.55
  const fill = new T.DirectionalLight('#d3edff', 0.76)
  fill.position.set(18, 5, 16)
  scene.add(sun, fill)
  const { box, rock, bake } = scenery(scene)
  const random = seeded(39)
  court(scene)
  grove(scene)
  box('#9aba51', 0, -0.7, 0, 44, 1.28, 56)
  for (const side of [-1, 1]) {
    for (let j = -6; j <= 6; j++) {
      rock('#72675f', 21 * side, -3.4, j * 4, 2 + random(), 3.2, 4, random())
      rock('#837564', j * 3, -3.4, 27 * side, 4, 3.2, 2 + random(), random())
    }
  }
  bake()
  return coast(scene, capture)
}
