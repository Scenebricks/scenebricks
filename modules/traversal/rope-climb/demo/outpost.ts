import * as T from 'three'
import { scenery, seeded, sky } from '../../../../apps/playground/art'

export const iron = '#213f53',
  rim = '#476e80',
  sun = '#ff9625',
  paint = '#e2ede3',
  rubber = '#142a3c'

/** Shared alpine reservoir. All scenery is generated locally, then batched. */
export function outpost(scene: T.Scene, capture: boolean) {
  const landscape = scenery(scene),
    { box, rock, cone } = landscape
  const random = seeded(78)
  const light = new T.DirectionalLight('#ffe7c1', 2.37)
  light.position.set(8, 14, 7)
  light.target.position.set(0, 3, 0)
  light.castShadow = true
  light.shadow.mapSize.setScalar(capture ? 2048 : 1024)
  Object.assign(light.shadow.camera, { left: -14, right: 14, top: 11, bottom: -10, near: 0.2, far: 47 })
  light.shadow.camera.updateProjectionMatrix()
  light.shadow.normalBias = 0.012
  light.shadow.bias = -0.0002
  const edge = new T.DirectionalLight('#fff2c9', 2)
  edge.position.set(-7, 6, -9)
  scene.add(light, light.target, edge, new T.HemisphereLight('#e3f6ff', '#a9c0cf', 1.68))
  scene.fog = new T.Fog('#c4e1e5', 12, 74)
  sky(scene, '#4d9ceb', '#fff1c8', new T.Vector3(-8, 7, -19))
  const water = -3.5
  box('#008ca3', 0, water - 0.32, 0, 245, 0.64, 245)
  for (let i = 0; i < 430; i++) {
    const z = random() * 57 - 38,
      x = random() * 74 - 37
    const tint =
      Math.abs(x - z * 0.32) < 2.8 && random() < 0.6
        ? '#ffdc9e'
        : random() < 0.32
          ? '#58d9dc'
          : '#079db1'
    box(
      tint,
      x,
      water + 0.01 + random() * 0.014,
      z,
      0.13 + random() * 2.32,
      0.01,
      0.016 + random() * 0.111,
    )
  }
  // Layered cliffs, snow fields and floating alto-cumulus.
  for (let i = 0; i < 64; i++) {
    const a = i * 2.4,
      r = 31 + random() * 25
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r
    const h = 6 + random() * 20,
      w = 7 + random() * 9
    const twist = random(),
      shift = random() * 0.37 - 0.185
    cone(random() < 0.35 ? '#44577b' : '#4f7190', x, -3, z, w, 2 * h, twist, shift)
    if (h > 13)
      cone(
        '#ecfaff',
        x - Math.sin(shift) * h * 0.8,
        -3 + Math.cos(shift) * h * 0.8,
        z,
        w * 0.22,
        0.414 * h,
        twist,
        shift,
      )
    if (i % 2 === 0) {
      const y = 11 + random() * 16
      rock('#fffbec', x, y, z, 10, 1.1, 3.6)
      rock('#fffbec', x + 2, y + 0.7, z, 4, 1.5, 3.1)
    }
  }
  function fir(x: number, y: number, z: number, h: number) {
    box('#472f30', x, y + h * 0.26, z, 0.21, h * 0.57, 0.21)
    const tone = random() < 0.4 ? '#176460' : '#174552'
    cone(tone, x, y + h * 0.52, z, h * 0.233, h * 0.61)
    cone('#257466', x, y + h * 0.743, z, h * 0.158, h * 0.51)
  }
  for (let i = 0; i < 35; i++) {
    const a = i * 2.4,
      r = 18 + random() * 9
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r
    if (z < 0 && x > -10 && x < 9) continue
    const y = 2 + random() * 9
    rock('#445769', x, -4, z, 6.4, y, 6.2, random())
    rock('#50926b', x, -3.8, z, 6.3, y, 6.1)
    for (let k = 0; k < 6; k++)
      fir(x + random() * 4 - 2, y - 4.7, z + random() * 4 - 2, 1 + random() * 4.8)
  }
  // A shoreline beacon and boathouse for scale.
  for (const s of [-1, 1]) {
    const x = s * 8.8,
      z = -18
    rock('#384c62', x, water, z, 3.2, 2.8, 3)
    rock('#6f9f57', x, water + 0.12, z, 3.1, 2.9, 2.9)
    if (s < 0) {
      fir(x, -1.1, z, 4)
      fir(x - 1, -1, z, 5.5)
      continue
    }
    box('#e64129', x, 0.2, z, 2, 2.54, 1.8)
    box(paint, x, 1.43, z, 2.4, 0.29, 2.06)
    box(rubber, x, 1.67, z, 2.55, 0.21, 2.12)
    box('#ffecae', x, 0.55, z + 0.92, 1.53, 0.54, 0.08)
    box(paint, x - 0.6, 2.7, z, 0.115, 2, 0.115)
    box('#ff5336', x - 0.07, 3.4, z, 1.02, 0.48, 0.08)
  }
  landscape.bake(false)
  return landscape
}

type Build = ReturnType<typeof scenery>
export function rod(
  build: Build,
  color: string,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  z: number,
  w: number,
) {
  build.box(
    color,
    (ax + bx) / 2,
    (ay + by) / 2,
    z,
    Math.hypot(bx - ax, by - ay),
    w,
    w,
    0,
    0,
    Math.atan2(by - ay, bx - ax),
  )
}

export function landing(build: Build, x: number, y: number, z: number, width: number, depth: number) {
  const { box } = build
  box(iron, x, y - 0.27, z, width, 0.46, depth)
  const n = Math.ceil(width / 0.36)
  for (let i = 0; i < n; i++)
    box(
      i % 3 === 1 ? '#b4764a' : '#d29862',
      x - width / 2 + ((i + 0.5) * width) / n,
      y - 0.07,
      z,
      width / n - 0.014,
      0.14,
      depth,
    )
  for (const side of [-1, 1]) {
    box(sun, x + side * (width / 2 - 0.074), y + 0.014, z, 0.148, 0.035, depth)
    box(iron, x + side * width * 0.38, (y - 4) / 2, z, 0.39, y + 4, 0.42)
    box(rim, x + side * width * 0.38, y - 0.66, z, 0.65, 0.34, 0.67)
    box(iron, x + side * width * 0.44, y + 0.49, z - depth * 0.45, 0.095, 1.11, 0.095)
  }
  box(sun, x, y + 1, z - depth * 0.45, width, 0.092, 0.092)
  box(rim, x, y + 0.53, z - depth * 0.45, width, 0.071, 0.071)
  for (let i = 0; i < width - 0.3; i += 0.52)
    box(
      i % 1 < 0.5 ? paint : sun,
      x - width / 2 + 0.23 + i,
      y - 0.234,
      z + depth / 2 + 0.018,
      0.24,
      0.244,
      0.04,
      0,
      0,
      0.34,
    )
}
