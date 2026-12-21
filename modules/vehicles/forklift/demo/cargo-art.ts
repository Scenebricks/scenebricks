import * as T from 'three'
import { cargoSize, skids } from '../cargo'

type Point = [number, number, number]
const ink = '#152738',
  trim = '#435a6a',
  alloy = '#a2b4c1',
  bright = '#eaf5f7',
  amber = '#ffba35'
const stencil = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']

/** Bake the case, timber, metalwork and markings into one lit draw.
 * All dimensions are relative to the pallet's bottom centre. */
export function createCargoArt(scene: T.Scene, id: string, tint: string) {
  const root = new T.Group()
  root.name = 'Cargo ' + id
  const xyz: number[] = [],
    colors: number[] = []
  const color = new T.Color()
  function triangle(c: string, a: Point, b: Point, d: Point) {
    xyz.push(...a, ...b, ...d)
    color.set(c)
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b)
  }
  function quad(c: string, a: Point, b: Point, d: Point, e: Point) {
    triangle(c, a, b, d)
    triangle(c, a, d, e)
  }

  // Change the local front face for repeatable hardware on all four sides.
  let side = 0
  function point(x: number, y: number, z: number): Point {
    if (side === 1) return [z, y, -x]
    if (side === 2) return [-x, y, -z]
    if (side === 3) return [-z, y, x]
    return [x, y, z]
  }
  function box(c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    const x0 = x - w / 2,
      x1 = x + w / 2,
      y0 = y - h / 2,
      y1 = y + h / 2,
      z0 = z - d / 2,
      z1 = z + d / 2
    const a = point(x0, y0, z1),
      b = point(x1, y0, z1),
      u = point(x1, y1, z1),
      v = point(x0, y1, z1)
    const e = point(x0, y0, z0),
      f = point(x1, y0, z0),
      r = point(x1, y1, z0),
      s = point(x0, y1, z0)
    quad(c, a, b, u, v)
    quad(c, f, e, s, r)
    quad(c, e, a, v, s)
    quad(c, b, f, r, u)
    quad(c, v, u, r, s)
    quad(c, e, f, b, a)
  }
  function print(c: string, x: number, y: number, z: number, w: number, h: number) {
    const a = x - w / 2,
      b = x + w / 2,
      u = y - h / 2,
      v = y + h / 2
    quad(c, point(a, u, z), point(b, u, z), point(b, v, z), point(a, v, z))
  }

  const { width, depth, clearance, deck, height } = cargoSize
  const base = clearance + deck
  // Recesses under the deck remain empty, matching the Rapier fork pockets.
  for (const beam of skids) {
    box('#b67b4b', beam.x, clearance / 2, 0, beam.width - 0.002, clearance, depth - 0.008)
    box('#d69b5e', beam.x, 0.04, 0, beam.width, 0.041, depth - 0.006)
  }
  for (let k = 0; k < 7; k++) {
    box(
      ['#f4c379', '#ecb66e', '#e0a364'][k % 3],
      0,
      clearance + deck / 2,
      ((k - 3) * depth) / 7,
      width,
      deck,
      depth / 7 - 0.006,
    )
  }

  // A stepped lid and recessed ribs keep the case stackable.
  const inset = '#' + new T.Color(tint).multiplyScalar(0.66).getHexString()
  box(ink, 0, base + 0.021, 0, 1.37, 0.042, 1.088)
  box(tint, 0, 0.622, 0, 1.336, 0.642, 1.056)
  box(ink, 0, 0.947, 0, 1.353, 0.026, 1.066)
  box(tint, 0, 1.013, 0, 1.365, 0.109, 1.08)
  box(inset, 0, 1.07, 0, 1.278, 0.013, 1.004)
  for (let k = -2; k <= 2; k++) box(tint, 0, 1.083, k * 0.191, 1.24, 0.017, 0.164)
  for (const x of [-0.435, 0.435]) {
    box(ink, x, height - 0.019, 0, 0.074, 0.034, 1.088)
    box(trim, x, height - 0.003, 0, 0.043, 0.006, 1.085)
  }

  // Geometric identification plates stay legible with no font or texture download.
  function plate(z: number, scale: number) {
    const y = 0.649
    print(ink, 0, y, z, 0.469 * scale, 0.362 * scale)
    for (let k = 0; k < 2; k++) {
      const code = stencil[Number(id.padStart(2, '0')[k])] ?? ''
      const x = (k - 0.5) * 0.192 * scale
      const glyph = (key: string, dx: number, dy: number, w: number, h: number) => {
        if (code.includes(key))
          print(bright, x + dx * scale, y + dy * scale, z + 0.003, w * scale, h * scale)
      }
      glyph('a', 0, 0.109, 0.15, 0.04)
      glyph('b', 0.055, 0.055, 0.04, 0.095)
      glyph('c', 0.055, -0.055, 0.04, 0.095)
      glyph('d', 0, -0.109, 0.15, 0.04)
      glyph('e', -0.055, -0.055, 0.04, 0.095)
      glyph('f', -0.055, 0.055, 0.04, 0.095)
      glyph('g', 0, 0, 0.15, 0.04)
    }
  }
  for (side = 0; side < 4; side++) {
    const front = side % 2 === 0
    const w = front ? 0.668 : 0.528,
      d = front ? 0.528 : 0.668
    // Recessed panel and twin latches on each side.
    box(inset, 0, 0.62, d + 0.004, 2 * w - 0.16, 0.51, 0.008)
    box(tint, 0, 0.624, d + 0.008, 2 * w - 0.186, 0.484, 0.012)
    for (const sign of [-1, 1]) {
      const x = sign * (w - 0.026)
      box(trim, x, 0.668, d + 0.003, 0.091, 0.731, 0.038)
      box(alloy, x, 0.67, d + 0.022, 0.042, 0.722, 0.004)
      for (const y of [0.33, 1.015]) {
        box(trim, x, y, d + 0.011, 0.144, 0.116, 0.036)
        print(alloy, x, y, d + 0.031, 0.115, 0.08)
        print(ink, x, y, d + 0.032, 0.026, 0.026)
      }
      if (front) {
        const strap = 0.435 * sign
        box(ink, strap, 0.681, 0.544, 0.074, 0.817, 0.025)
        print(trim, strap, 0.681, 0.557, 0.043, 0.807)
        box(alloy, strap, 0.742, 0.555, 0.103, 0.105, 0.009)
        print(ink, strap, 0.742, 0.561, 0.071, 0.063)
        print(amber, strap, 0.742, 0.563, 0.05, 0.025)
      } else {
        box(ink, 0.341 * sign, 0.716, d + 0.02, 0.121, 0.21, 0.017)
        print(alloy, 0.341 * sign, 0.735, d + 0.031, 0.089, 0.14)
        print(trim, 0.341 * sign, 0.758, d + 0.032, 0.061, 0.045)
      }
    }
    plate(d + 0.018, front ? 1 : 0.84)
    if (!front) continue

    // Handling marks, barcode and embossed timber ends identify the insertion face.
    for (const beam of skids) {
      print('#dea36a', beam.x, 0.104, 0.579, beam.width - 0.019, 0.148)
      for (const sign of [-1, 1]) print(trim, beam.x + sign * 0.031, 0.14, 0.58, 0.013, 0.013)
    }
    for (const x of [0.28, 0.351]) {
      print(ink, x, 0.751, 0.546, 0.028, 0.103)
      triangle(
        ink,
        point(x - 0.034, 0.796, 0.546),
        point(x + 0.034, 0.796, 0.546),
        point(x, 0.853, 0.546),
      )
    }
    print(ink, 0.315, 0.681, 0.546, 0.142, 0.02)
    print(bright, -0.315, 0.76, 0.546, 0.114, 0.158)
    // A goblet denotes fragile contents.
    quad(
      ink,
      point(-0.334, 0.75, 0.548),
      point(-0.296, 0.75, 0.548),
      point(-0.276, 0.812, 0.548),
      point(-0.354, 0.812, 0.548),
    )
    print(ink, -0.315, 0.732, 0.548, 0.013, 0.05)
    print(ink, -0.315, 0.706, 0.548, 0.052, 0.012)
    print(bright, 0, 0.424, 0.546, 0.268, 0.062)
    for (let i = 0; i < 15; i++) print(ink, (i - 7) * 0.016, 0.424, 0.548, i % 3 ? 0.006 : 0.012, 0.043)
  }

  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.74 }))
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  scene.add(root)
  return root
}
