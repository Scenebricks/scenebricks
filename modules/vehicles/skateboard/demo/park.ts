import RAPIER from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { scenery, seeded, sky } from '../../../../apps/playground/art'
import { headland } from './headland'

type Knot = [distance: number, height: number]

function city(scene: T.Scene, capture: boolean) {
  const { box, rock, bake } = scenery(scene)
  const random = seeded(31)
  sky(scene, '#2285d8', '#d5edff', new T.Vector3(-40, 29, -54))
  scene.fog = new T.FogExp2('#aed7ef', 0.0175)
  scene.add(new T.HemisphereLight('#f6fbff', '#b7daff', 1.74))
  const sunlight = new T.DirectionalLight('#ffe8bf', 2.52)
  sunlight.position.set(25, 33, -21)
  sunlight.castShadow = true
  sunlight.shadow.mapSize.setScalar(capture ? 2048 : 1024)
  Object.assign(sunlight.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 2, far: 85 })
  sunlight.shadow.bias = -0.00036
  sunlight.shadow.normalBias = 0.027
  scene.add(sunlight)
  const fill = new T.DirectionalLight('#ffecd0', 1.14)
  fill.position.set(-21, 6, -19)
  scene.add(fill)

  // Low-rise skyline, long clouds and rows of plane trees.
  for (let i = 0; i < 48; i++) {
    const angle = i * 0.131
    const x = Math.cos(angle),
      z = Math.sin(angle)
    const height = 7 + random() * 18
    const horizon = 55 + random() * 31
    const color = i % 2 ? '#587899' : '#9fabb3'
    box(color, x * horizon, height / 2 - 1, z * horizon, 7, height, 7)
    box('#7195ac', x * horizon, height - 0.79, z * horizon, 5, 0.5, 5)
    for (let row = 1; row < height / 1.75; row++)
      box('#436a91', x * horizon, row * 1.61, z * horizon, 7.04, 0.43, 7.04)
    rock(
      '#fffff1',
      x * 90,
      15 + random() * 17,
      z * 90,
      7 + random() * 10,
      0.53 + random(),
      4,
      angle * 0.2,
    )
  }
  box('#699453', 0, -0.33, 0, 180, 0.6, 180)
  bake(false)
  for (let i = 0; i < 78; i++) {
    const a = i * 0.081
    const x = Math.cos(a) * (24 + random() * 13),
      z = Math.sin(a) * (32 + random() * 12)
    const h = 4 + random() * 7
    box('#75453b', x, h * 0.32, z, 0.36, h * 0.64, 0.36)
    rock(i % 4 ? '#256960' : '#a4b532', x, h * 0.59, z, h * 0.268, h * 0.277, h * 0.253, a)
    rock(
      i % 4 ? '#65994b' : '#eead2c',
      x - 0.68,
      h * 0.757,
      z - 0.43,
      h * 0.211,
      h * 0.252,
      h * 0.204,
      a,
    )
    rock('#447e3a', x + 1, 0.37, z, 0.87 + random(), 0.86, 1.19, a)
  }
  bake()
  return random
}

/** Both looks share the same dimensions, including the extruded Rapier bank profiles. */
export function park(
  scene: T.Scene,
  world: RAPIER.World | undefined,
  capture: boolean,
  styled = false,
  bankZ = -5.2,
) {
  const { box, add, bake } = scenery(scene)
  const ink = styled ? '#194355' : '#24435b',
    orange = styled ? '#f55a29' : '#fe5b14',
    white = styled ? '#ffefc6' : '#fff5da',
    aqua = styled ? '#008984' : '#108d99'
  const animate = styled ? headland(scene, capture) : undefined
  const obstacle = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    world?.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z))
  }
  obstacle(0, -0.5, 0, 36, 1, 48)
  if (!styled) {
    const random = city(scene, capture)
    box('#8c979e', 0, -0.105, 0, 36, 0.196, 48)
    for (let x = -16; x < 18; x += 4)
      for (let z = -22; z < 24; z += 4)
        box(random() > 0.4 ? '#bec2c1' : '#bcc1bf', x, -0.042, z, 3.978, 0.084, 3.978)
  }
  for (const side of [-1, 1]) {
    // Low barrier, continuous coping, side rails and floodlights.
    for (const [x, z, w, d] of [
      [0, 24 * side, 36, 0.35],
      [18 * side, 0, 0.35, 48],
    ]) {
      obstacle(x, 0.41, z, w, 0.82, d)
      box(styled ? aqua : ink, x, 0.41, z, w, 0.82, d)
      if (styled) box(white, x, 0.59, z, w + 0.015, 0.07, d + 0.015)
      box(styled ? '#d88c48' : orange, x, 0.82, z, w + 0.033, 0.086, d + 0.033)
      box(styled ? ink : '#4d6e7d', x, 1.38, z, w * 0.99, 0.056, d * 0.99)
    }
    for (let i = 0; i <= 15; i++) {
      box(ink, side * 18, 1.09, -24 + i * 3.2, 0.062, 0.62, 0.062)
      if (i < 12) box(ink, -18 + i * 3, 1.09, side * 24, 0.062, 0.62, 0.062)
    }
    if (!styled)
      for (const z of [-21, 1, 20]) {
        box(ink, side * 19, 4, z, 0.141, 8, 0.141)
        box(ink, side * 19, 8, z, 0.34, 0.72, 2.31, 0.12)
        box(white, side * 18.95, 8, z, 0.4, 0.54, 2.21, 0.12)
      }
    // Painted perimeter and a double row of markers leading to the kicker.
    box(white, side * 16.9, 0.002, 0, 0.086, 0.005, 46)
    box(white, 0, 0.002, side * 23, 33.8, 0.005, 0.086)
    if (!styled)
      for (let i = 0; i < 9; i++) box(orange, side * 1.69, 0.002, 4.9 - i * 1.14, 0.11, 0.007, 0.59)
    for (let i = 0; i < 3; i++)
      box(white, side * 0.247, 0.005, -2 - i * 0.68, 0.64, 0.012, 0.156, 0, -side * 0.61)
  }
  function bank(x: number, z: number, width: number, profile: Knot[], paint: string, direction = 1) {
    const outline = new T.Shape()
    outline.moveTo(0, -0.04)
    for (const [distance, height] of profile) outline.lineTo(distance, height)
    outline.lineTo(profile[profile.length - 1][0], -0.04)
    outline.closePath()
    const shape = new T.ExtrudeGeometry(outline, { depth: width, bevelEnabled: false })
    shape
      .translate(0, 0, -width / 2)
      .rotateY((direction * Math.PI) / 2)
      .translate(x, 0, z)
    const vertices = shape.getAttribute('position')
    world?.createCollider(
      RAPIER.ColliderDesc.trimesh(
        new Float32Array(vertices.array),
        Uint32Array.from({ length: vertices.count }, (_, i) => i),
      ),
    )
    add(shape, ink, 0, 0, 0, 1, 1, 1)
    for (let i = 1; i < profile.length; i++) {
      const [a, y0] = profile[i - 1],
        [b, y1] = profile[i]
      const midY = (y0 + y1) / 2,
        midZ = z - (direction * (a + b)) / 2
      const slope = direction * Math.atan2(y1 - y0, b - a)
      const length = Math.hypot(y1 - y0, b - a)
      box(styled ? '#b27650' : '#d8d4c6', x, midY + 0.004, midZ, width - 0.012, 0.017, length, slope)
      if (styled) {
        const count = Math.ceil(length / 0.38)
        const wood = ['#eda964', '#f6ba76', '#f0ad6c', '#ecac69', '#f6b874']
        for (let j = 0; j < count; j++) {
          const t = ((j + 0.5) / count - 0.5) * length
          box(
            wood[(i + j) % wood.length],
            x,
            midY + 0.013 - t * Math.sin(slope),
            midZ + t * Math.cos(slope),
            width - 0.31,
            0.011,
            length / count - 0.011,
            slope,
          )
        }
      }
      for (const side of [-1, 1]) {
        box(paint, x + side * (width / 2 - 0.103), midY + 0.012, midZ, 0.21, 0.019, length, slope)
        if (styled)
          box(white, x + side * (width / 2 - 0.228), midY + 0.02, midZ, 0.052, 0.01, length, slope)
        if (midY > 0.11)
          box(paint, x + (side * width) / 2, midY - 0.105, midZ, 0.018, 0.079, length, slope)
      }
    }
    const [end, top] = profile.at(-1)!
    if (top > 0) box(paint, x, top + 0.009, z - direction * end, width + 0.061, 0.043, 0.087)
  }
  bank(
    0,
    bankZ,
    3.95,
    [
      [0, 0],
      [3.4, 1.37],
    ],
    orange,
  )
  bank(
    -7.6,
    -1,
    5.1,
    [
      [0, 0],
      [3, 1.12],
      [6.4, 1.12],
      [9.4, 0],
    ],
    aqua,
  )
  bank(
    7.2,
    2,
    4.3,
    [
      [0, 0],
      [2.1, 0.92],
      [5.8, 0.92],
      [8, 0],
    ],
    orange,
  )
  bank(
    7,
    -11.5,
    5.5,
    [
      [0, 0],
      [3.4, 1.63],
    ],
    orange,
  )
  bank(
    -7.6,
    2.4,
    5,
    [
      [0, 0],
      [3.1, 1.28],
    ],
    orange,
    -1,
  )
  const curve: Knot[] = Array.from({ length: 10 }, (_, i) => [
    3.7 * Math.sin(i * 0.114),
    4.5 * (1 - Math.cos(i * 0.114)),
  ])
  curve.push([5.2, curve.at(-1)![1]])
  for (const s of [-1, 1]) {
    bank(0, -s * 17.8, 11.3, curve, aqua, s)
    bank(-12, -s * 17.8, 7, curve, orange, s)
    bank(12, -s * 17.8, 7, curve, orange, s)
  }
  // Grinding is out of scope. Solid blocks between runs are safe to jump.
  for (const s of [-1, 1]) {
    const x = 4.36 * s,
      z = 6.2 * s
    obstacle(x, 0.18, z, 0.86, 0.36, 4.6)
    box(ink, x, 0.18, z, 0.86, 0.36, 4.6)
    box(orange, x, 0.343, z, 0.91, 0.053, 4.62)
    box(white, x, 0.371, z, 0.67, 0.01, 4.55)
  }
  bake()
  world?.step()
  return animate
}
