import * as T from 'three'
import type { PipeProfile } from './profile'

type Point = [number, number, number]
const cream = '#fff5d7',
  ink = '#15394c',
  orange = '#ff6338',
  teal = '#098887'

/** One indexed, vertex-painted concrete shell and coping. The same
 * arc-length samples drive both wheel support and the visible surface. */
export function createPipeMesh(p: PipeProfile) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const tint = new T.Color()
  const halfWidth = p.width / 2
  const depth = p.half + p.radius
  function vertex(pos: Point) {
    positions.push(...pos)
    colors.push(tint.r, tint.g, tint.b)
    return positions.length / 3 - 1
  }
  function quad(color: string, a: Point, b: Point, c: Point, d: Point) {
    tint.set(color)
    const i = vertex(a)
    vertex(b)
    vertex(c)
    vertex(d)
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  function box(color: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    const a: Point = [x - w / 2, y - h / 2, z - d / 2],
      b: Point = [x + w / 2, y - h / 2, z - d / 2]
    const c: Point = [x + w / 2, y - h / 2, z + d / 2],
      e: Point = [x - w / 2, y - h / 2, z + d / 2]
    const A: Point = [a[0], y + h / 2, a[2]],
      B: Point = [b[0], y + h / 2, b[2]]
    const C: Point = [c[0], y + h / 2, c[2]],
      E: Point = [e[0], y + h / 2, e[2]]
    quad(color, A, E, C, B)
    quad(color, a, b, c, e)
    quad(color, a, A, B, b)
    quad(color, b, B, C, c)
    quad(color, c, C, E, e)
    quad(color, e, E, A, a)
  }
  function surface(x: number, s: number, offset = 0.004): Point {
    const { y, z, pitch } = p.sample(s)
    return [x, y + Math.cos(pitch) * offset, z - Math.sin(pitch) * offset]
  }
  // Curved strips share normals along the arc. Decorative lanes and the
  // expansion joints follow the surface instead of cutting across corners.
  function strip(lo: number, hi: number, a: number, b: number, color: string, offset = 0.004) {
    tint.set(color)
    const count = Math.max(1, Math.ceil((b - a) / 0.17))
    for (let i = 0; i <= count; i++) {
      const s = a + ((b - a) * i) / count
      const left = vertex(surface(lo, s, offset))
      vertex(surface(hi, s, offset))
      if (i) indices.push(left - 2, left, left + 1, left - 2, left + 1, left - 1)
    }
  }
  const pieces = Math.ceil(p.width / 3)
  for (let i = 0; i < pieces; i++) {
    const a = -halfWidth + (i * p.width) / pieces
    const b = a + p.width / pieces
    strip(a, b, -p.edge, p.edge, i % 2 ? '#d1d2cc' : '#d8d7cf')
    if (i) strip(a - 0.012, a + 0.012, -p.edge, p.edge, '#a7aaa7', 0.009)
  }
  for (const side of [-1, 1]) {
    const near = (s: number) => side * s
    function band(s: number, t: number, color: string, offset = 0.013) {
      strip(-halfWidth, halfWidth, Math.min(near(s), near(t)), Math.max(near(s), near(t)), color, offset)
    }
    // Staggered painted tile band and a steel tube along each lip.
    band(p.edge - 1.12, p.edge, ink)
    band(p.edge - 1.08, p.edge - 0.92, orange, 0.018)
    band(p.edge - 0.89, p.edge - 0.81, cream, 0.018)
    band(p.edge - 0.8, p.edge - 0.19, teal, 0.018)
    const tiles = Math.ceil(p.width / 0.31)
    for (let i = 0; i < tiles; i++) {
      const a = -halfWidth + (p.width * i) / tiles
      const s = near(p.edge - (i % 2 ? 0.49 : 0.8))
      strip(
        a,
        a + p.width / tiles,
        Math.min(s, s + side * 0.3),
        Math.max(s, s + side * 0.3),
        cream,
        0.023,
      )
    }
    for (const s of [p.half, p.half + p.arc / 3, p.half + (2 * p.arc) / 3])
      band(s - 0.012, s + 0.012, '#a3a6a5')
    for (let i = 0; i < 12; i++) {
      function rim(k: number): Point {
        const angle = (k * Math.PI) / 6
        return [-halfWidth, p.lip + 0.053 * Math.sin(angle), side * (depth + 0.055 * Math.cos(angle))]
      }
      const a = rim(i),
        b = rim(i + 1)
      quad(i < 5 ? '#a2bcc4' : '#496173', a, b, [halfWidth, b[1], b[2]], [halfWidth, a[1], a[2]])
    }
    // Rear deck and guards. Leave both flat ends open into the park.
    box(ink, 0, p.lip / 2, side * (depth + p.deck / 2), p.width, p.lip, p.deck)
    box('#bec4be', 0, p.lip - 0.029, side * (depth + p.deck / 2), p.width + 0.02, 0.06, p.deck)
    box(orange, 0, p.lip - 0.21, side * (depth + p.deck / 2 - 0.01), p.width + 0.05, 0.14, p.deck - 0.02)
    const rail = side * (depth + p.deck - 0.08)
    const spans = Math.ceil(p.width / 1.8)
    for (let i = 0; i <= spans; i++)
      box(ink, -halfWidth + 0.05 + (i * (p.width - 0.1)) / spans, p.lip + 0.46, rail, 0.063, 0.92, 0.063)
    for (const h of [0.46, 0.93]) box(h < 0.5 ? ink : orange, 0, p.lip + h, rail, p.width, 0.066, 0.066)
    for (let k = 0; k < 60; k++) {
      const a = p.half + ((p.edge - p.half) * k) / 60,
        b = p.half + ((p.edge - p.half) * (k + 1)) / 60
      for (const x of [-halfWidth, halfWidth]) {
        const left = surface(x, side * a),
          right = surface(x, side * b)
        quad(ink, left, right, [x, -0.02, right[2]], [x, -0.02, left[2]])
      }
    }
    // Flow stripes, short tick marks and an inlaid diamond on each bank.
    const x = side * (halfWidth - 0.42)
    strip(x - 0.18, x + 0.18, -p.edge, p.edge, teal, 0.027)
    strip(x - 0.04, x + 0.04, -p.edge, p.edge, cream, 0.029)
    for (let i = 1; i < p.edge - 1.3; i++) {
      const w = i % 5 ? 0.107 : 0.24
      for (const dir of [-1, 1]) {
        const m = dir * (halfWidth - 0.71)
        strip(m - w, m + w, near(i) - 0.032, near(i) + 0.032, ink, 0.016)
      }
    }
    for (let i = 0; i < 3; i++) {
      const s = near(p.half + 0.2 * i * p.radius)
      for (const direction of [-1, 1]) {
        const x = direction * 0.66
        const color = i === 2 ? orange : cream
        quad(
          color,
          surface(0, s, 0.025),
          surface(x, s - side * 0.32, 0.025),
          surface(x, s - side * 0.15, 0.025),
          surface(0, s + side * 0.17, 0.025),
        )
      }
    }
  }
  // Painted sun at the midpoint of the run.
  const radius = Math.min(1.9, p.width * 0.29, p.half * 0.47)
  for (let i = 0; i < 64; i++) {
    function at(k: number, r: number): Point {
      const angle = (k * Math.PI) / 32
      return [r * radius * Math.cos(angle), 0.016, r * radius * Math.sin(angle)]
    }
    quad(ink, at(i, 1), at(i + 1, 1), at(i + 1, 0.94), at(i, 0.94))
    quad(cream, at(i, 0.94), at(i + 1, 0.94), at(i + 1, 0.87), at(i, 0.87))
    quad(i < 32 ? teal : orange, at(i, 0.87), at(i + 1, 0.87), at(i + 1, 0), at(i, 0))
  }
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * radius * 0.18
    box(cream, 0, 0.021, z, 2 * Math.sqrt((radius * 0.86) ** 2 - z ** 2), 0.004, 0.077)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.86 }),
  )
  mesh.material.shadowSide = T.BackSide
  mesh.name = 'Halfpipe'
  mesh.position.set(p.x, p.y, p.z)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
