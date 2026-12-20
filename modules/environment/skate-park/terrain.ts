import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { prepareRails, sampleRail, type Rail } from '../../vehicles/rail-grind'
import { pipeCenter } from './layout'

type P = [number, number, number]
const sand = '#edd4ad',
  stone = '#d6d9d7',
  slate = '#214359',
  teal = '#078984',
  white = '#fff4d5',
  orange = '#fa5b29',
  gold = '#ffb534'

/** Shared triangles for the visible concrete and static Rapier queries.
 * Paint, posts and the grinds themselves are separate from rideable faces. */
export function buildPark(world: RAPIER.World, rails: Rail[]) {
  const root = new T.Group()
  const terrain = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
  const steel = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
  const vertices: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  const tint = new T.Color()
  const meshes: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] = []
  function quad(color: string, a: P, b: P, c: P, d: P) {
    tint.set(color)
    const index = vertices.length / 3
    for (const point of [a, b, c, d]) {
      vertices.push(...point)
      colors.push(tint.r, tint.g, tint.b)
    }
    faces.push(index, index + 1, index + 2, index, index + 2, index + 3)
  }
  function bake(physics: boolean, shadows = true) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setIndex(faces)
    geometry.computeVertexNormals()
    const mesh = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: T.DoubleSide }),
    )
    mesh.castShadow = shadows
    mesh.receiveShadow = true
    root.add(mesh)
    meshes.push(mesh)
    if (physics)
      world.createCollider(
        RAPIER.ColliderDesc.trimesh(new Float32Array(vertices), new Uint32Array(faces)),
        terrain,
      )
    vertices.length = colors.length = faces.length = 0
  }
  function slab(color: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    const a = x - w / 2,
      b = x + w / 2,
      c = z - d / 2,
      e = z + d / 2,
      j = y + h / 2,
      k = y - h / 2
    quad(color, [a, j, c], [a, j, e], [b, j, e], [b, j, c])
    quad(color, [a, k, e], [a, k, c], [a, j, c], [a, j, e])
    quad(color, [b, k, c], [b, k, e], [b, j, e], [b, j, c])
    quad(color, [a, k, c], [b, k, c], [b, j, c], [a, j, c])
    quad(color, [b, k, e], [a, k, e], [a, j, e], [b, j, e])
  }
  function paved(x0: number, x1: number, z0: number, z1: number, y = 0) {
    for (let x = x0; x < x1; x += 4)
      for (let z = z0; z < z1; z += 4) {
        const a = Math.min(x1, x + 4),
          b = Math.min(z1, z + 4)
        const base = y ? ['#ced8d7', '#c4d0d3', '#c8d4d5'] : ['#edd4ad', '#ead2ae', '#ecd6b5']
        quad(base[Math.abs(Math.floor(x * 5 + z * 7)) % 3], [x, y, z], [x, y, b], [a, y, b], [a, y, z])
      }
  }
  // Longitudinal sections have real side walls, with no internal cap
  // between successive slopes. Positive lengths run along +Z or +X.
  type Knot = [number, number]
  function bank(
    x: number,
    z: number,
    w: number,
    knots: Knot[],
    across = false,
    base = 0,
    color = orange,
  ) {
    function p(side: number, u: number, h: number): P {
      return across ? [x + u, h, z - side] : [x + side, h, z + u]
    }
    const r = w / 2
    for (let i = 1; i < knots.length; i++) {
      const [a, y] = knots[i - 1],
        [b, h] = knots[i]
      const count = Math.ceil(Math.hypot(b - a, h - y) / 0.42)
      for (let j = 0; j < count; j++) {
        const t = j / count,
          u = (j + 1) / count
        const at = (side: number, f: number) => p(side, a + (b - a) * f, y + (h - y) * f)
        const wood = ['#eaab6c', '#f3b776', '#e7a363', '#f5b776', '#f5bc7e'][j % 5]
        for (const [l, m, paint] of [
          [-r, -r + 0.13, slate],
          [-r + 0.13, -r + 0.23, white],
          [-r + 0.23, r - 0.23, wood],
          [r - 0.23, r - 0.13, white],
          [r - 0.13, r, slate],
        ] as const)
          quad(paint, at(l, t), at(l, u), at(m, u), at(m, t))
      }
      for (const side of [-r, r]) {
        quad(color, p(side, a, base), p(side, b, base), p(side, b, h), p(side, a, y))
      }
    }
    for (const [u, y] of [knots[0], knots[knots.length - 1]]) {
      if (y > base) quad(slate, p(-r, u, base), p(-r, u, y), p(r, u, y), p(r, u, base))
    }
  }

  // A continuous, recessed concrete bowl. Straight channels either side
  // of the centre bar are open all the way between the two end aprons.
  paved(-44, 4, -44, 38)
  paved(38, 44, -44, 38)
  paved(4, 38, -44, -35)
  paved(4, 38, -3, 38)
  function bowl(x: number, z: number): P {
    const a = Math.abs(x - 21),
      b = Math.abs(z + 19)
    const q = Math.hypot(Math.max(0, a - 7), Math.max(0, b - 6))
    // A roll-through on the west, two circular launch faces flanking
    // the spine on the east. Blend the lanes outside the centre rail.
    const roll = -3.1 * (1 - T.MathUtils.smootherstep(q, 1, 9))
    const radius = (6.5 ** 2 + 3.1 ** 2) / (2 * 3.1)
    const d = T.MathUtils.clamp(q - 1.5, 0, 6.5)
    const arc = radius - Math.sqrt(radius ** 2 - d ** 2) - 3.1
    const y = T.MathUtils.lerp(roll, arc, T.MathUtils.smootherstep(x, 21, 24))
    const spine = Math.max(0, 1 - Math.abs(x - 26) / 2.5) * Math.max(0, 1 - Math.abs(z + 19) / 3.8)
    return [x, y + 1.18 * spine, z]
  }
  for (let x = 4; x < 38; x += 0.5)
    for (let z = -35; z < -3; z += 0.5) {
      const a = bowl(x, z),
        b = bowl(x, z + 0.5),
        c = bowl(x + 0.5, z + 0.5),
        d = bowl(x + 0.5, z)
      const y = (a[1] + b[1] + c[1] + d[1]) / 4
      const color =
        y > -0.001
          ? sand
          : y > -2.95
            ? '#aebfc5'
            : (Math.floor(x / 3) + Math.floor(z / 3)) % 2
              ? '#c9d5d7'
              : '#ccdadd'
      quad(color, a, b, c, d)
    }
  // Sky deck, two ways back up, stair flight and three handrails.
  slab(slate, -22, -0.01, -34.5, 37, 6.38, 19)
  paved(-40.5, -3.5, -44, -25, 3.2)
  for (let i = 0; i < 16; i++) {
    const h = 3.2 - i * 0.2,
      z = -25 + i * 0.65
    slab(i % 2 ? '#a4b8c2' : '#b6c7cb', -8, h / 2, z + 0.325, 5.5, h, 0.65)
  }
  bank(
    -14.2,
    -25,
    6,
    [
      [0, 3.2],
      [12, 0],
    ],
    false,
    0,
    teal,
  )
  bank(
    -3.5,
    -29.2,
    6,
    [
      [0, 3.2],
      [7.2, 0],
    ],
    true,
  )
  // 6.2 m roll-in and a rising kicker. The landing bank falls away
  // below it, leaving room for a separate ollie and late flip.
  bank(
    -42,
    -38,
    6,
    [
      [0, 9.4],
      [9, 9.4],
      [10, 9.1],
      [18.5, 3.85],
      [20, 3.31],
      [21, 3.2],
    ],
    true,
    3.2,
    teal,
  )
  bank(
    -17,
    -38,
    6,
    [
      [0, 3.2],
      [1, 3.34],
      [2.5, 3.86],
      [5, 5.5],
    ],
    true,
    3.2,
  )
  bank(
    -3.45,
    -38,
    6,
    [
      [0, 3.2],
      [11, 0],
    ],
    true,
    0,
    teal,
  )
  bank(
    29,
    6,
    6,
    [
      [0, 0],
      [4, 0.94],
      [15, 0.94],
      [19, 0],
    ],
    false,
    0,
    teal,
  )
  bank(21, 9, 5, [
    [0, 0],
    [3.5, 1.55],
    [5, 1.55],
    [9, 0],
  ])
  bank(
    -5.8,
    24,
    6,
    [
      [0, 0],
      [4.6, 1.95],
      [6, 1.95],
      [10.6, 0],
    ],
    false,
    0,
    teal,
  )
  // Rounded launch faces across the far end, leaving wide run-outs.
  for (const x of [-29, 6, 28]) {
    const arc: Knot[] = Array.from({ length: 10 }, (_, k) => [
      4.4 * Math.sin(k * 0.104),
      4.4 * (1 - Math.cos(k * 0.104)),
    ])
    arc.push([5.5, arc[9][1]])
    bank(x, 32, 13, arc, false, 0, x === 6 ? orange : teal)
  }
  for (const sign of [-1, 1]) {
    slab(teal, sign * 44, 0.34, -3, 0.35, 1, 82)
    slab(teal, 0, 0.34, sign > 0 ? 38 : -44, 88, 1, 0.35)
    // The street is closed behind the pipe, open at its two flat ends.
    const back = pipeCenter.z + sign * 13.3
    slab(slate, pipeCenter.x, 2.7, back, 22, 5.4, 2.4)
    for (const end of [-1, 1]) {
      // Close just the side of each transition. Keep the 14 m flat
      // mouth open for street entry. Extend a curb along the shallow toe.
      const x = pipeCenter.x + end * 11.085
      for (let i = 0; i < 10; i++) {
        const z = pipeCenter.z + sign * (7.25 + i * 0.5)
        const h = Math.max(0.72, 5 - Math.sqrt(25 - ((i + 1) * 0.5) ** 2))
        slab(slate, x, h / 2, z, 0.17, h, 0.5)
        slab(teal, x, h + 0.042, z, 0.17, 0.084, 0.5)
      }
    }
  }
  bake(true)
  // Follow four straight runs and four quarter circles with a continuous
  // enamel border. Sample height at each vertex including the corner arcs.
  function rim(i: number, r: number): P {
    const corner = Math.floor(i / 52) % 4
    const step = i % 52
    const a = (corner * Math.PI) / 2 + (Math.min(24, step) * Math.PI) / 48
    const t = Math.max(0, (step - 24) / 28)
    const cx = [7, -7, -7, 7],
      cz = [6, 6, -6, -6]
    const next = (corner + 1) % 4
    const p = bowl(
      21 + T.MathUtils.lerp(cx[corner], cx[next], t) + Math.cos(a) * r,
      -19 + T.MathUtils.lerp(cz[corner], cz[next], t) + Math.sin(a) * r,
    )
    p[1] += 0.019
    return p
  }
  for (const [a, b, shade] of [
    [6.2, 6.35, white],
    [6.35, 7.16, teal],
    [7.16, 7.38, white],
    [7.38, 8.36, orange],
    [8.36, 8.56, white],
    [8.56, 9.05, slate],
    [9.05, 9.24, white],
  ] as const) {
    const n = Math.ceil((b - a) / 0.17)
    for (let k = 0; k < n; k++)
      for (let i = 0; i < 208; i++) {
        const q = a + ((b - a) * k) / n,
          u = a + ((b - a) * (k + 1)) / n
        quad(shade, rim(i, q), rim(i + 1, q), rim(i + 1, u), rim(i, u))
      }
  }
  // Painted stair edges, curb lines, guide stripes, pools of colour.
  for (let i = 0; i < 16; i++)
    slab(i % 4 === 0 ? gold : white, -8, 3.204 - i * 0.2, -25 + (i + 1) * 0.65 - 0.045, 5.5, 0.005, 0.09)
  for (const side of [-1, 1]) {
    slab(gold, side * 43.6, 0.006, -3, 0.1, 0.008, 81)
    slab(white, side * 43.3, 0.006, -3, 0.13, 0.007, 81)
    slab(orange, -8 + side * 2.46, 3.208, -30, 0.14, 0.01, 10)
    slab(white, 7.7 + side * 0.84, 0.006, 25, 0.08, 0.01, 6)
    slab(teal, 21 + side * 1.12, -3.094, -19, 0.17, 0.01, 11.8)
  }
  for (const [x, y, z] of [
    [7.7, 0, 23.05],
    [-8, 3.2, -28.05],
    [29, 0.94, 21 - 1],
  ]) {
    slab(slate, x, y + 0.01, z, 2.35, 0.01, 0.22)
    slab(gold, x, y + 0.017, z, 2.2, 0.01, 0.14)
  }
  for (let i = 0; i < 11; i++) {
    slab(orange, -20.7 + i * 1.9, 3.212, -33, 0.84, 0.018, 0.22)
    slab(teal, 6 + i * 2.8, 0.01, -1.15, 1.68, 0.01, 0.16)
  }
  for (const [x, y, z] of [
    [-30, 3.2, -30],
    [22, 0, 27],
    [0, 0, -14],
    [21, -3.1, -19],
  ]) {
    for (let i = 0; i < 60; i++) {
      const point = (j: number, r: number): P => [
        x + r * Math.sin((j * Math.PI) / 30),
        y + 0.014,
        z + r * Math.cos((j * Math.PI) / 30),
      ]
      for (const [a, b, col] of [
        [2.15, 2.27, white],
        [2.28, 2.53, teal],
        [2.54, 2.76, orange],
      ] as const)
        quad(col, point(i, a), point(i, b), point(i + 1, b), point(i + 1, a))
    }
  }
  bake(false, false)
  const colorsRail = [
    white,
    '#a7def4',
    '#627e98',
    slate,
    slate,
    slate,
    slate,
    '#698aa5',
    '#c6eff5',
    white,
  ]
  for (const track of prepareRails(rails)) {
    const color = track.id === 'lagoon' || track.id === 'steps-east' ? teal : orange
    const n = track.spans.length
    const ring = (s: number) => {
      const { position: p, side, normal } = sampleRail(track, s)
      return Array.from({ length: 10 }, (_, i): P => {
        const a = ((i + 0.5) * Math.PI) / 5
        const q = p
          .clone()
          .addScaledVector(normal, 0.046 * (Math.cos(a) - 1))
          .addScaledVector(side, 0.046 * Math.sin(a))
        return [q.x, q.y, q.z]
      })
    }
    let first = ring(0)
    for (let i = 0; i < n; i++) {
      const s = track.spans[i],
        last = ring(s.offset + s.length)
      for (let j = 0; j < 10; j++)
        quad(colorsRail[j], first[j], last[j], last[(j + 1) % 10], first[(j + 1) % 10])
      first = last
    }
    const count = Math.ceil(track.length / 1.25)
    for (let i = 0; i < count; i++) {
      const p = sampleRail(track, (i * track.length) / count).position,
        q = sampleRail(track, ((i + 1) * track.length) / count).position
      const rot = new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        new T.Vector3().subVectors(q, p).normalize(),
      )
      world.createCollider(
        RAPIER.ColliderDesc.capsule(p.distanceTo(q) / 2, 0.043)
          .setRotation(rot)
          .setTranslation((p.x + q.x) / 2, (p.y + q.y) / 2 - 0.043, (p.z + q.z) / 2),
        steel,
      )
    }
    const posts = Math.ceil(track.length / 2.65)
    for (let i = 0; i <= posts; i++) {
      const { x, y, z } = sampleRail(track, 0.24 + (i * (track.length - 0.48)) / posts).position
      const base =
        track.id === 'pool'
          ? -3.1
          : track.id === 'bank'
            ? 0.94
            : track.id.startsWith('steps')
              ? Math.max(0, 3.2 - Math.max(0, Math.floor((z + 25) / 0.65)) * 0.2)
              : 0
      const h = y - base - 0.062,
        mid = base + h / 2
      slab(color, x, mid, z, 0.102, h, 0.11)
      slab(slate, x, base + 0.033, z, 0.52, 0.066, 0.19)
      slab(gold, x, base + 0.073, z, 0.27, 0.04, 0.15)
      slab(white, x, y - 0.166, z, 0.11, 0.042, 0.12)
      world.createCollider(RAPIER.ColliderDesc.cylinder(h / 2, 0.057).setTranslation(x, mid, z), steel)
    }
  }
  bake(false)
  world.step()
  return {
    root,
    dispose() {
      root.removeFromParent()
      for (const mesh of meshes) {
        mesh.material.dispose()
        mesh.geometry.dispose()
      }
      world.removeRigidBody(steel)
      world.removeRigidBody(terrain)
    },
  }
}
