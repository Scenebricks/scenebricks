import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// All character parts share a small ramp. Low direct light leaves cool sky fill visible.
export function makeInk() {
  const ramp = new T.DataTexture(new Uint8Array([4, 4, 6, 14, 60, 119, 202, 255]), 8, 1, T.RedFormat)
  ramp.magFilter = ramp.minFilter = T.NearestFilter
  ramp.needsUpdate = true
  const pigment = new T.MeshToonMaterial({ vertexColors: true, gradientMap: ramp })
  const border = new T.MeshBasicMaterial({ color: '#1b1528', side: T.BackSide })
  return {
    pigment,
    border,
    dispose() {
      ramp.dispose()
      pigment.dispose()
      border.dispose()
    },
  }
}
export type Ink = ReturnType<typeof makeInk>
type Point = [number, number, number]
export type Ring = [y: number, radius: number, depth?: number, offsetZ?: number]

/** A single vertex-coloured draw per articulated section, plus an optional ink silhouette. */
export class Part {
  private fills: T.BufferGeometry[] = []
  private strokes: T.BufferGeometry[] = []
  private ink: Ink
  constructor(ink: Ink) {
    this.ink = ink
  }
  add(
    g: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    roll = 0,
    yaw = 0,
    pitch = 0,
    outline = 0.004,
  ) {
    if (!g.index) throw new Error('Indexed geometry required')
    g.deleteAttribute('uv')
    g.rotateX(pitch).rotateZ(roll).rotateY(yaw).translate(x, y, z)
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal')
    const tint = new T.Color(color),
      c = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const shade = 0.9 + 0.1 * n.getY(i)
      c[3 * i] = tint.r * shade
      c[3 * i + 1] = tint.g * shade
      c[3 * i + 2] = tint.b * shade
    }
    if (outline > 0) {
      const rim = g.clone(),
        verts = rim.getAttribute('position')
      for (let i = 0; i < verts.count; i++)
        verts.setXYZ(
          i,
          p.getX(i) + outline * n.getX(i),
          p.getY(i) + outline * n.getY(i),
          p.getZ(i) + outline * n.getZ(i),
        )
      this.strokes.push(rim)
    }
    g.setAttribute('color', new T.BufferAttribute(c, 3))
    this.fills.push(g)
  }
  oval(
    color: string,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    roll = 0,
    yaw = 0,
    pitch = 0,
    sides = 12,
    stroke = 0,
  ) {
    this.add(
      new T.SphereGeometry(1, sides, Math.max(6, Math.round(sides * 0.62))).scale(rx, ry, rz),
      color,
      x,
      y,
      z,
      roll,
      yaw,
      pitch,
      stroke,
    )
  }
  box(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r: number,
    roll = 0,
    yaw = 0,
    pitch = 0,
    stroke = 0,
  ) {
    const raw = new RoundedBoxGeometry(w, h, d, 1, r)
    raw.setIndex(Array.from({ length: raw.attributes.position.count }, (_, i) => i))
    this.add(raw, color, x, y, z, roll, yaw, pitch, stroke)
  }
  // An elliptical loft for fabric, hems, ear tufts and soft rounded panels.
  loft(color: string, rings: Ring[], x = 0, y = 0, z = 0, roll = 0, yaw = 0, pitch = 0, stroke = 0.004) {
    const v: number[] = [],
      indices: number[] = []
    const sides = 16
    for (const [j, [h, rx, rz = rx, depth = 0]] of rings.entries()) {
      for (let i = 0; i < sides; i++) {
        const a = (2 * Math.PI * i) / sides
        v.push(rx * Math.cos(a), h, depth + rz * Math.sin(a))
        if (j) {
          const k = j * sides + i,
            next = j * sides + ((i + 1) % sides)
          indices.push(k - sides, k, next, next, next - sides, k - sides)
        }
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    this.add(g, color, x, y, z, roll, yaw, pitch, stroke)
  }
  line(color: string, r: number, ...points: Point[]) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    this.add(new T.TubeGeometry(curve, points.length * 3, r, 6, false), color, 0, 0, 0, 0, 0, 0, 0)
  }
  finish(parent: T.Object3D, name: string) {
    const group = new T.Group()
    group.name = name
    parent.add(group)
    const mesh = new T.Mesh(mergeGeometries(this.fills), this.ink.pigment)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    if (this.strokes.length) group.add(new T.Mesh(mergeGeometries(this.strokes), this.ink.border))
    for (const g of [...this.strokes, ...this.fills]) g.dispose()
    this.fills = []
    this.strokes = []
    return group
  }
}
