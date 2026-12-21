import * as T from 'three'
import { soilGrid, type Soil } from '../soil'

const { width, depth, columns, rows } = soilGrid
const dx = width / columns,
  dz = depth / rows
const palette = (colors: string[]) => colors.map((hex) => new T.Color(hex))
const loam = palette(['#844729', '#884b2e', '#774327', '#975734', '#86502e', '#855030'])
const cut = palette(['#653622', '#5a311d', '#60351e', '#714128', '#683823', '#563120'])
const gravel = palette(['#60321d', '#a36339', '#cb8847', '#694331', '#965931', '#8e7361', '#5a4840'])

/** Jitter belongs to the grid, so untouched patches stay still during a scoop. */
function noise(seed: number) {
  const n = Math.sin(seed * 453.37 + 3.14) * 15731.41
  return n - Math.floor(n)
}

export function createSoilArt(scene: T.Scene, soil: Soil) {
  // A skirt at grade closes the mound. Vertices inside it follow the simulation.
  const stride = columns + 2
  const points = Array.from({ length: stride * (rows + 2) }, (_, n) => {
    const i = (n % stride) - 1,
      j = Math.floor(n / stride) - 1
    const x = (i + 0.5 + (noise(3 * n) - 0.5) * 0.43) * dx - width / 2
    const z = (j + 0.5 + (noise(3 * n + 1) - 0.5) * 0.43) * dz - depth / 2
    return {
      i,
      j,
      p: new T.Vector3(
        T.MathUtils.clamp(x, -width / 2, width / 2) +
          (i < 0 || i >= columns ? (noise(n + 721) - 0.5) * 0.17 : 0),
        0,
        T.MathUtils.clamp(z, -depth / 2, depth / 2) +
          (j < 0 || j >= rows ? (noise(n + 853) - 0.5) * 0.17 : 0),
      ),
      roughness: (noise(3 * n + 2) - 0.5) * 0.085,
      original: soil.column(i, j, true),
      dug: false,
    }
  })

  // Four facets per patch, each with room for one six-face embedded stone.
  const capacity = (columns + 1) * (rows + 1) * 4 * 7 * 3
  const buffer = () =>
    new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage)
  const position = buffer(),
    color = buffer()
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', color)
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })
  const mound = new T.Mesh(geometry, material)
  mound.name = 'Scoopable soil'
  mound.position.copy(soil.center)
  mound.receiveShadow = mound.castShadow = true
  scene.add(mound)

  let next = 0,
    revision = -1
  function face(a: T.Vector3, b: T.Vector3, c: T.Vector3, tint: T.Color) {
    position.setXYZ(next, a.x, a.y, a.z)
    position.setXYZ(next + 1, b.x, b.y, b.z)
    position.setXYZ(next + 2, c.x, c.y, c.z)
    for (let i = 0; i < 3; i++) color.setXYZ(next++, tint.r, tint.g, tint.b)
  }

  const middle = new T.Vector3(),
    center = new T.Vector3(),
    normal = new T.Vector3()
  const u = new T.Vector3(),
    v = new T.Vector3(),
    tint = new T.Color()
  const [a, b, c, d, r, s] = Array.from({ length: 6 }, () => new T.Vector3())
  function facet(left: (typeof points)[number], right: (typeof points)[number], seed: number) {
    const p = left.p,
      q = right.p
    if (!p.y && !q.y && !middle.y) return
    const shades = left.dug || right.dug ? cut : loam
    const shade = shades[Math.floor(noise(seed) * shades.length)]
    const occlusion = T.MathUtils.clamp(0.74 + 0.52 * middle.y, 0.74, 1)
    face(p, q, middle, tint.copy(shade).multiplyScalar(occlusion))
    // Scatter loose fragments just past the toe of the pile.
    if (!p.y && !q.y) {
      center
        .copy(p)
        .lerp(q, noise(seed + 2000))
        .lerp(middle, -noise(seed + 6000) * 0.92)
      center.y = 0
      normal.set(0, 1, 0)
    } else {
      if (noise(seed + 1000) > 0.36) return
      center
        .copy(p)
        .add(q)
        .add(middle)
        .multiplyScalar(1 / 3)
      normal.crossVectors(u.subVectors(q, p), v.subVectors(middle, p)).normalize()
    }
    // Seat a low ridge in each fragment's local tangent plane.
    u.subVectors(q, p)
      .normalize()
      .applyAxisAngle(normal, noise(seed + 5000) * 3)
    v.crossVectors(normal, u)
    const size = 0.019 + 0.075 * noise(seed + 2000) ** 2
    center.addScaledVector(normal, -size * 0.18)
    u.multiplyScalar(size)
    v.multiplyScalar(size * 0.69)
    a.copy(center).sub(u).sub(v)
    b.copy(center).add(u).addScaledVector(v, -0.65)
    c.copy(center).addScaledVector(u, 0.6).add(v)
    d.copy(center).sub(u).addScaledVector(v, 0.5)
    r.copy(center)
      .addScaledVector(u, -0.55)
      .addScaledVector(normal, size * 0.98)
    s.copy(center)
      .addScaledVector(u, 0.54)
      .addScaledVector(normal, size * 0.72)
    const stone = gravel[Math.floor(noise(seed + 3000) * gravel.length)]
    face(a, b, s, stone)
    face(a, s, r, stone)
    face(b, c, s, stone)
    face(c, d, r, stone)
    face(c, r, s, stone)
    face(d, a, r, stone)
  }

  function update() {
    if (revision === soil.revision) return
    revision = soil.revision
    next = 0
    for (const point of points) {
      const height = soil.column(point.i, point.j)
      point.p.y = height ? height + point.roughness : 0
      point.dug = height < point.original
    }
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        const n = i + j * stride
        const nw = points[n],
          sw = points[n + stride],
          se = points[n + stride + 1],
          ne = points[n + 1]
        middle.copy(nw.p).add(sw.p).add(se.p).add(ne.p).multiplyScalar(0.25)
        if (!middle.y) continue
        const filled = Number(!!nw.p.y) + Number(!!sw.p.y) + Number(!!se.p.y) + Number(!!ne.p.y)
        middle.y = filled < 2 ? 0 : Math.max(0, middle.y + (noise(n + 4000) - 0.5) * 0.13)
        facet(nw, sw, n * 4)
        facet(sw, se, n * 4 + 1)
        facet(se, ne, n * 4 + 2)
        facet(ne, nw, n * 4 + 3)
      }
    }
    mound.visible = next > 0
    geometry.setDrawRange(0, next)
    position.needsUpdate = color.needsUpdate = true
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
  }
  update()
  return { update }
}
