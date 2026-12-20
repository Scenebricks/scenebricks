import * as T from 'three'
import { Part, type Ink } from './pandaGeometry'
import { portraitMeshes } from './portraitMeshes'

// Compute normals *before* separating the paint bands. This keeps the muzzle
// smooth where the orange meets the cream, without adding a texture dependency.
function sculpt(p: Part) {
  let crown: T.BufferGeometry | undefined
  for (const shape of portraitMeshes) {
    for (const side of shape.pair ? [1, -1] : [1]) {
      const mesh = new T.BufferGeometry()
      const positions = new T.Float32BufferAttribute(shape.xyz, 3)
      mesh.setAttribute('position', positions)
      mesh.scale(side * 0.0001, 0.0001, 0.0001)
      const indices = Object.values(shape.faces).flat()
      if (side < 0) {
        for (let i = 0; i < indices.length; i += 3)
          [indices[i], indices[i + 1]] = [indices[i + 1], indices[i]]
      }
      mesh.setIndex(indices)
      mesh.computeVertexNormals()
      crown ??= mesh
      let start = 0
      for (const [color, faces] of Object.entries(shape.faces)) {
        const normal = mesh.getAttribute('normal')
        const local = new Map<number, number>(),
          v: number[] = [],
          n: number[] = [],
          triangles: number[] = []
        for (const i of indices.slice(start, start + faces.length)) {
          if (!local.has(i)) {
            local.set(i, local.size)
            v.push(positions.getX(i), positions.getY(i), positions.getZ(i))
            n.push(normal.getX(i), normal.getY(i), normal.getZ(i))
          }
          triangles.push(local.get(i)!)
        }
        start += faces.length
        const band = new T.BufferGeometry()
        band.setAttribute('position', new T.Float32BufferAttribute(v, 3))
        band.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
        band.setIndex(triangles)
        p.add(band, color, 0, 0, 0, 0, 0, 0, shape.rim > 3 ? shape.rim * 0.001 : 0)
      }
      if (mesh !== crown) mesh.dispose()
    }
  }
  return crown!
}

/** Project the markings onto the actual sculpt once, in head space. */
function markings(p: Part, crown: T.BufferGeometry) {
  const surface = new T.Mesh(crown, new T.MeshBasicMaterial())
  const probe = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, 1))
  function depth(x: number, y: number) {
    probe.ray.origin.set(x, y, -1)
    const hit = probe.intersectObject(surface, false)[0]
    if (!hit) throw Error('Face paint outside the sculpt')
    return hit.point.z
  }
  function paint(
    color: string,
    x: number,
    y: number,
    w: number,
    h: number,
    angle: number,
    lift: number,
    steps: number,
    curve = 0,
  ) {
    const v = [x, y, depth(x, y) - lift],
      indices: number[] = []
    const count = steps * 4 + 4
    for (let j = 1; j <= steps; j++) {
      for (let i = 0; i < count; i++) {
        const a = (2 * Math.PI * i) / count
        const u = ((w * j) / steps) * Math.cos(a),
          t = ((h * j) / steps) * Math.sin(a)
        const X = x + u * Math.cos(angle) - t * Math.sin(angle),
          Y = y + t * Math.cos(angle) + u * Math.sin(angle) + curve * (u / w) ** 2
        v.push(X, Y, depth(X, Y) - lift)
        const pos = 1 + (j - 1) * count,
          k = pos + i,
          next = pos + ((i + 1) % count)
        if (j === 1) indices.push(0, next, k)
        else indices.push(k - count, next, k, k - count, next - count, next)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    p.add(g, color, 0, 0, 0, 0, 0, 0, 0)
  }
  for (const s of [-1, 1]) {
    paint('#51211f', s * 0.117, -0.043, 0.074, 0.095, s * 0.49, 0.0037, 4)
    paint('#ff9a77', s * 0.17, -0.102, 0.033, 0.02, s * 0.38, 0.0046, 3)
    p.dye(() => 1.42)
    for (let j = -1; j <= 1; j++)
      paint('#fa775f', s * (0.169 + 0.011 * j), -0.104 + 0.003 * j, 0.003, 0.011, 0.78, 0.0058, 1)
    const x = s * 0.122
    p.oval(
      '#fffada',
      x,
      0.056,
      depth(x, 0.056) - 0.006,
      0.063,
      0.028,
      0.018,
      s * 0.34,
      -s * 0.35,
      0,
      16,
      0.002,
    )
    for (let i = 0; i < 3; i++) {
      p.oval(
        '#ffefc6',
        s * (0.207 + i * 0.028),
        0.16 - i * 0.014,
        -0.058,
        0.016,
        0.048,
        0.016,
        -s * (0.27 + i * 0.23),
        0,
        0,
        10,
      )
    }
    const curve: [number, number, number][] = []
    for (const [u, h] of [
      [0, -0.119],
      [0.032, -0.135],
      [0.059, -0.13],
      [0.075, -0.112],
    ])
      curve.push([s * u, h, depth(s * u, h) - 0.004])
    p.line('#491417', 0.0034, ...curve)
  }
  paint('#43141d', 0, -0.155, 0.046, 0.033, 0, 0.004, 3, 0.012)
  paint('#ff796a', 0, -0.166, 0.031, 0.016, 0.08, 0.007, 2, 0.004)
  p.dye(() => 1.52)
  p.oval('#2f1517', 0, -0.1, depth(0, -0.1) - 0.006, 0.037, 0.023, 0.019, 0, 0, 0, 18, 0.002)
  p.oval('#da9383', -0.003, -0.092, depth(0, -0.1) - 0.023, 0.014, 0.004, 0.003)
  surface.material.dispose()
  crown.dispose()
}

/** The eyes share one pivot for a brief squint when the wheels meet the ground. */
export function portrait(ink: Ink, head: T.Group) {
  const p = new Part(ink)
  markings(p, sculpt(p))
  const face = p.finish(head, 'Red panda', 0.52)
  for (const s of [-1, 1]) {
    const yaw = -s * 0.49
    p.oval('#241118', s * 0.108, 0, -0.252, 0.055, 0.068, 0.024, s * 0.04, yaw, 0, 18, 0.003)
    p.oval('#ff9a2a', s * 0.103, -0.008, -0.262, 0.046, 0.056, 0.021, 0, yaw, 0, 18)
    p.dye((_x, y) => 0.14 + 0.74 * T.MathUtils.smoothstep(-y, 0.012, 0.054))
    p.oval('#30121c', s * 0.101, 0.009, -0.275, 0.039, 0.048, 0.016, 0, yaw, 0, 18)
    p.oval('#ffffff', s * 0.094, 0.023, -0.289, 0.015, 0.018, 0.007, 0, 0, 0, 10)
    p.dye(() => 1.6)
    p.oval('#ffdca1', s * 0.077, -0.029, -0.288, 0.006, 0.006, 0.003, 0, 0, 0, 8)
    p.dye(() => 1.65)
  }
  const eyes = p.finish(head, 'Amber eyes', 0.08)
  eyes.position.y = -0.042
  return { eyes, face }
}
