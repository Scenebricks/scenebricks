import * as T from 'three'
import { scenery, seeded } from '../../../../apps/playground/art'
import { floorAt } from './fjord'

type Point = [number, number, number]
type Triangle = { a: Point; b: Point; c: Point; tint: string }
const tau = 2 * Math.PI
const chalk = '#fff8df',
  orange = '#fa5015',
  gold = '#ffb128',
  navy = '#173348',
  teal = '#01878a'
const { cos, sin, fround } = Math

/** Nested contours create the visible facets and a matching height query.
 * Quantize the inputs once so they agree with the GPU's Float32 positions. */
function site(middle: Point, contours: Point[][], palette: string[]) {
  const faces: Triangle[] = []
  const rings = contours.map((row) => row.map(([x, y, z]): Point => [fround(x), fround(y), fround(z)]))
  for (let j = 0; j < rings.length; j++) {
    const row = rings[j],
      prev = rings[j - 1]
    for (let k = 0; k < row.length; k++) {
      const next = (k + 1) % row.length
      const tint = palette[j]
      if (!prev) faces.push({ a: middle, b: row[k], c: row[next], tint })
      else
        faces.push(
          { a: prev[k], b: row[k], c: prev[next], tint },
          { a: row[k], b: row[next], c: prev[next], tint },
        )
    }
  }
  const outer = rings.at(-1)!
  const xRange = outer.map((p) => p[0]),
    zRange = outer.map((p) => p[2])
  const left = Math.min(...xRange),
    right = Math.max(...xRange)
  const front = Math.min(...zRange),
    back = Math.max(...zRange)
  function height(x: number, z: number) {
    if (x < left || x > right || z < front || z > back) return 0
    for (const { a, b, c } of faces) {
      const dx = x - a[0],
        dz = z - a[2]
      const bx = b[0] - a[0],
        bz = b[2] - a[2],
        cx = c[0] - a[0],
        cz = c[2] - a[2]
      const det = bx * cz - bz * cx
      if (Math.abs(det) < 1e-10) continue
      const u = (dx * cz - dz * cx) / det,
        v = (bx * dz - bz * dx) / det
      if (u >= -1e-8 && v >= -1e-8 && u + v <= 1 + 1e-8)
        return a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v
    }
    return 0
  }
  return { faces, height }
}

function promontory() {
  const cap = [
    [-4.5, 8],
    [4.5, 8],
    [6, 9.3],
    [8.8, 10.2],
    [9.2, 13.8],
    [13, 16],
    [12, 21],
    [17, 25],
    [16, 31],
    [11, 34],
    [2, 37],
    [-4, 35],
    [-10, 36],
    [-15.8, 29],
    [-16.8, 21],
    [-13, 17.7],
    [-11.8, 12],
    [-7.6, 11.3],
    [-6.2, 8.4],
  ]
  const rings = [
    [1, 303],
    [1.025, 302.7],
    [1.06, 301.5],
    [1.42, 208],
    [1.64, 201],
    [1.85, 93],
    [2.23, 0],
  ]
  // Keep the front of the launch ledge vertical down to the water.
  return site(
    [0, 303, 20],
    rings.map(([r, y]) => cap.map(([x, z]): Point => [r * x, y, Math.max(8, 20 + (z - 20) * r)])),
    ['#89b34f', '#80a33d', '#65594a', '#7c8090', '#528450', '#626b7d', '#42546a'],
  )
}

function skerry() {
  const rand = seeded(43)
  const edge = Array.from({ length: 48 }, (_, i) => {
    const a = (tau * i) / 48
    const r = 45 + 2.4 * cos(4 * a) + 2 * sin(7 * a) + rand() * 1.9
    return { x: r * cos(a), z: r * sin(a) }
  })
  const rings = [
    [0.89, 2],
    [0.96, 2],
    [1, 1.6],
    [1.064, 0.77],
    [1.13, 0],
  ]
  return site(
    [32, 2, -932],
    rings.map(([scale, y]) => edge.map(({ x, z }): Point => [32 + x * scale, y, -932 + z * scale])),
    ['#92b94b', '#81ac3a', '#60843f', '#b19673', '#ffde9d'],
  )
}
const cliff = promontory(),
  island = skerry()

/** The two playable surfaces augment the inlet. Poles, vegetation, paint
 * and other small details are visual only. */
export function siteHeight(x: number, z: number) {
  return Math.max(floorAt(x, z), cliff.height(x, z), island.height(x, z))
}

function paint(scene: T.Scene, faces: Triangle[], model = false) {
  const positions: number[] = [],
    colors: number[] = []
  const rng = seeded(101),
    color = new T.Color()
  for (const { a, b, c, tint } of faces) {
    const variation = model
      ? a[1] === b[1] && a[1] === c[1]
        ? 0.92 + rng() * 0.09
        : 0.63 + rng() * 0.47
      : 1
    const rgb = color.set(tint).multiplyScalar(variation)
    positions.push(...a, ...b, ...c)
    for (let i = 0; i < 3; i++) colors.push(rgb.r, rgb.g, rgb.b)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      polygonOffset: !model,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  )
  scene.add(mesh)
  return mesh
}

function bullseye(scene: T.Scene, target: T.Vector3, radius: number) {
  const segments = 96
  const faces: Triangle[] = []
  const point = (r: number, i: number): Point => [
    target.x + radius * r * cos((tau * i) / segments),
    target.y + 0.016,
    target.z + radius * r * sin((tau * i) / segments),
  ]
  function band(inner: number, outer: number, tint: string, j = 0, end = segments) {
    for (let i = j; i < end; i++) {
      const a = point(inner, i),
        b = point(outer, i),
        c = point(outer, i + 1),
        d = point(inner, i + 1)
      faces.push({ a, b, c, tint })
      if (inner) faces.push({ a, b: c, c: d, tint })
    }
  }
  band(0, 0.155, gold)
  band(0.155, 0.205, navy)
  band(0.205, 0.41, chalk)
  band(0.41, 0.65, '#f43b22')
  band(0.65, 0.82, chalk)
  band(0.82, 0.965, teal)
  band(0.965, 1, navy)
  for (let i = 0; i < segments; i += 6) band(1.04, i % 24 === 0 ? 1.18 : 1.09, chalk, i - 1, i + 1)
  return paint(scene, faces)
}

function startDeck(scene: T.Scene) {
  const faces: Triangle[] = []
  function plank(tint: string, x: number, z: number, w: number, d: number, rise = 0, skew = 0) {
    const y = 303.005 + rise
    const a: Point = [x, y, z],
      b: Point = [x + w, y, z + skew],
      c: Point = [x + w, y, z + d + skew],
      e: Point = [x, y, z + d]
    faces.push({ a, b, c, tint }, { a, b: c, c: e, tint })
  }
  const timber = ['#e9a862', '#efb271', '#f4bd7e', '#df9c57', '#f1b675']
  plank('#623a29', -1.78, 8, 3.56, 9)
  for (let i = 0; i < 30; i++) plank(timber[i % 5], -1.74, 8 + i * 0.3, 3.48, 0.288, 0.003)
  for (const side of [-1, 1]) {
    plank(navy, side * 1.61 - 0.135, 8, 0.27, 9, 0.009)
    plank(chalk, side * 1.52 - 0.02, 8, 0.04, 9, 0.013)
    for (let j = 0; j < 9; j++) plank(gold, side * 1.66 - 0.045, 8.14 + j, 0.09, 0.42, 0.016)
    for (const z of [9.3, 9.94, 10.58, 14.68, 15.32]) {
      const x = side < 0 ? -0.77 : 0
      const offset = side < 0 ? 0.34 : 0
      plank(navy, x, z + offset, 0.77, 0.3, 0.007, side * 0.34)
      plank(chalk, x, z + offset, 0.77, 0.23, 0.012, side * 0.34)
    }
  }
  plank(navy, -1.78, 8, 3.56, 0.72, 0.019)
  for (let i = 0; i < 12; i++)
    plank(i % 2 ? chalk : orange, -1.78 + (i * 3.56) / 12, 8, 3.56 / 12, 0.29, 0.024)
  plank(orange, -1.78, 8.44, 3.56, 0.2, 0.024)
  paint(scene, faces)
}

function details(scene: T.Scene) {
  const { box, rock, cone, bake } = scenery(scene)
  const random = seeded(105)
  const shade: Triangle[] = []
  function patch(x: number, y: number, z: number, s: number, tint: string) {
    const at = (i: number): Point => [
      x + s * cos((tau * i) / 9),
      y + 0.007,
      z + s * 0.69 * sin((tau * i) / 9),
    ]
    for (let i = 0; i < 9; i++) shade.push({ a: [x, y + 0.007, z], b: at(i), c: at(i + 1), tint })
  }
  function tree(x: number, y: number, z: number, h: number) {
    if (y === 303 || y === 2) patch(x + h * 0.085, y, z + h * 0.07, h * 0.3, '#548139')
    box('#4a3124', x, y + 0.21 * h, z, h * 0.069, 0.43 * h, h * 0.069)
    for (const [i, color] of ['#115046', '#17735b', '#358745'].entries()) {
      cone(color, x, y + h * (0.34 + i * 0.187), z, h * (0.23 - i * 0.041), h * 0.54, random())
    }
  }
  function block(x: number, y: number, z: number, s: number) {
    if (y === 303 || y === 2) patch(x + s * 0.1, y, z + s * 0.18, s * 1.34, '#658935')
    rock(random() > 0.45 ? '#827c72' : '#736963', x, y, z, s * 1.32, s * 0.85, s * 0.8, random() * tau)
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 22; i++) {
      const z = 10.2 + random() * 18
      const x = sign * (4.25 + random() * Math.min(6, (z - 9) * 0.5))
      if (cliff.height(x, z) < 303) continue
      if (i % 3 === 0) tree(x, 303, z, 2.6 + random() * 5)
      else block(x, 303, z, 0.23 + random() * 0.65)
    }
    const x = sign * 2.32
    box(navy, x, 303.075, 8.62, 0.48, 0.15, 0.48)
    box('#65747d', x, 304.5, 8.62, 0.065, 3, 0.065)
    box(orange, x, 306, 8.62, 0.098, 0.12, 0.098)
    for (let i = 0; i < 5; i++)
      box(i % 2 ? chalk : orange, x, 303.3 + i * 0.18, 8.62, 0.097, 0.18, 0.097)
  }
  for (let i = 0; i < 67; i++) {
    const angle = (tau * i) / 67,
      r = 37 + random() * 12
    const x = 32 + cos(angle) * r,
      z = -932 + sin(angle) * r
    const y = island.height(x, z)
    if (y < 0.2) continue
    if (y > 1.8 && i % 3 === 0 && sin(angle) < 0.53) tree(x, y, z, 2 + random() * 3.5)
    else block(x, y, z, 0.4 + random() * 1.25)
  }
  // Tufts and small alpine flowers around the launch strip, clear of the takeoff line.
  for (let i = 0; i < 210; i++) {
    const x = (i % 2 ? 1 : -1) * (2.15 + random() * 6)
    const z = 8.7 + random() * 17
    if (cliff.height(x, z) !== 303) continue
    for (let j = 0; j < 5; j++) {
      const angle = (tau * j) / 5
      const scale = 0.038 + random() * 0.11
      const a: Point = [x - 0.025, 303, z],
        b: Point = [x + 0.058, 303, z + 0.036]
      const c: Point = [x + cos(angle) * scale, 303 + scale, z + sin(angle) * scale]
      shade.push({ a, b, c, tint: j % 2 ? '#c0d956' : '#678c3e' })
      if (!j && i % 5 === 0) rock(i % 3 ? chalk : gold, ...c, 0.056, 0.037, 0.056)
    }
  }
  paint(scene, shade)
  for (let i = 0; i < 5; i++) {
    box(i % 2 ? chalk : orange, 56, 2.8 + i * 1.6, -940, 0.27, 1.6, 0.27)
  }
  box(navy, 56, 2.24, -940, 1.26, 0.48, 1.26)
  bake(false)
}

/** Five fabric bands on a single flexible sleeve. The mouth rotates freely
 * at the pole and the gust travels towards the narrower end. */
function wind(scene: T.Scene) {
  const socks = [
    [56, 10, -940, 1.4],
    [-2.32, 305.76, 8.62, 0.42],
    [2.32, 305.76, 8.62, 0.42],
  ].map(([x, y, z, size]) => {
    const g = new T.CylinderGeometry(0.122, 0.432, 3.25, 12, 5, true)
      .rotateZ(-Math.PI / 2)
      .translate(1.625, 0, 0)
      .toNonIndexed()
    const pos = g.getAttribute('position')
    const rest = pos.clone()
    const colors: number[] = []
    for (let i = 0; i < pos.count; i++) {
      const stripe = Math.floor(i / (12 * 6))
      const tint = new T.Color(stripe % 2 ? chalk : orange)
      tint.multiplyScalar(0.84 + 0.16 * g.getAttribute('normal').getY(i))
      colors.push(tint.r, tint.g, tint.b)
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const sock = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true }))
    sock.position.set(x, y, z)
    sock.scale.setScalar(size)
    scene.add(sock)
    return (time: number) => {
      sock.rotation.y = 0.56 + 0.14 * sin(1.75 * time + z)
      for (let i = 0; i < pos.count; i++) {
        const d = rest.getX(i)
        const wave = 6 * time - 1.84 * d + z + x * 0.27
        pos.setY(i, rest.getY(i) - d * (0.145 + 0.05 * cos(wave)))
        pos.setZ(i, rest.getZ(i) + d * 0.064 * sin(wave))
      }
      pos.needsUpdate = true
    }
  })
  return (time: number) => {
    for (const flutter of socks) flutter(time)
  }
}

export function createSites(scene: T.Scene, target: T.Vector3, radius: number) {
  paint(scene, cliff.faces, true)
  paint(scene, island.faces, true)
  startDeck(scene)
  details(scene)
  const flutter = wind(scene)
  const mark = bullseye(scene, target, radius)
  return {
    update(time: number, showTarget: boolean) {
      mark.visible = showTarget
      flutter(time)
    },
  }
}
