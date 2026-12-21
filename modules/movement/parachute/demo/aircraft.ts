import * as T from 'three'

type XYZ = [number, number, number]
const ivory = '#fff7e0',
  orange = '#f84512',
  gold = '#ffb629',
  navy = '#142c46',
  steel = '#607889',
  alloy = '#b5cbcf',
  shadow = '#0e1e31',
  glass = '#1e5367',
  teal = '#1dc5bc'
const { PI, sin, cos } = Math
const axis = -2

// Bake the panel contours, paint and hardware into one static mesh. The two
// propellers have their own local mesh so the aircraft only needs three draws.
function panels() {
  const xyz: number[] = [],
    rgb: number[] = [],
    tint = new T.Color()
  function triangle(c: string, a: XYZ, b: XYZ, d: XYZ) {
    xyz.push(...a, ...b, ...d)
    tint.set(c)
    for (let n = 0; n < 3; n++) rgb.push(tint.r, tint.g, tint.b)
  }
  function quad(c: string, a: XYZ, b: XYZ, d: XYZ, e: XYZ) {
    triangle(c, a, b, d)
    triangle(c, a, d, e)
  }
  function cap(c: string, r: XYZ[]) {
    for (let i = 2; i < r.length; i++) triangle(c, r[0], r[i - 1], r[i])
  }
  function link(color: string | ((i: number) => string), a: XYZ[], b: XYZ[]) {
    a.forEach((p, i) => {
      const j = (i + 1) % a.length
      const c = typeof color === 'string' ? color : color(i)
      if (c) quad(c, p, a[j], b[j], b[i])
    })
  }
  function solid(c: string, a: XYZ[], b: XYZ[]) {
    cap(c, a)
    link(c, a, b)
    cap(c, b)
  }
  function box(c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    const row = (v: number): XYZ[] => [
      [x - w / 2, v, z - d / 2],
      [x + w / 2, v, z - d / 2],
      [x + w / 2, v, z + d / 2],
      [x - w / 2, v, z + d / 2],
    ]
    solid(c, row(y - h / 2), row(y + h / 2))
  }
  function rod(c: string, a: XYZ, b: XYZ, r: number, s = r, count = 8) {
    const v = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
    const u = new T.Vector3(v.y, -v.x, 0)
    if (u.lengthSq() < 0.01) u.set(0, v.z, -v.y)
    u.normalize()
    const w = new T.Vector3().crossVectors(v, u)
    function rim(p: XYZ, radius: number) {
      return Array.from({ length: count }, (_, i): XYZ => {
        const k = (2 * PI * i) / count
        return new T.Vector3(...p)
          .addScaledVector(u, radius * cos(k))
          .addScaledVector(w, radius * sin(k))
          .toArray()
      })
    }
    solid(c, rim(a, r), rim(b, s))
  }
  function mesh() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    geometry.computeVertexNormals()
    return new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.7 }),
    )
  }
  return { quad, cap, link, solid, box, rod, mesh }
}
type Skin = ReturnType<typeof panels>

function fuselage({ link, cap, box, solid, rod }: Skin) {
  // Cross-sections along +Z carry the cockpit glazing, waterline stripes and
  // belly paint. The right side skips an entire panel to form the jump door.
  const sections = [
    [-10.7, 0.045, 0.7, 0.05],
    [-10.52, 0.47, 0.68, 0.39],
    [-10.1, 0.8, 0.7, 0.64],
    [-9.32, 0.92, 0.76, 0.76],
    [-9.24, 0.94, 0.76, 0.77],
    [-8.13, 1, 1, 0.99],
    [-8.04, 1, 1, 1],
    [-6.78, 1, 1, 1],
    [-6.7, 1, 1, 1],
    [-1.07, 1, 1, 1],
    [1.07, 1, 1, 1],
    [1.76, 1, 1, 1],
    [3.62, 0.76, 1.19, 0.77],
    [4.02, 0.69, 1.25, 0.704],
    [4.28, 0.65, 1.28, 0.67],
    [4.55, 0.6, 1.33, 0.62],
    [6.9, 0.21, 1.72, 0.25],
    [7.97, 0.088, 1.74, 0.11],
  ]
  const side = [
    [0, -1.78],
    [0.93, -1.72],
    [1.345, -1.51],
    [1.565, -1.26],
    [1.615, -1],
    [1.62, -0.82],
    [1.62, -0.65],
    [1.62, -0.38],
    [1.62, 1.24],
    [1.43, 1.5],
    [0.92, 1.69],
    [0, 1.75],
  ]
  const profile = side.concat(
    side
      .slice(1, -1)
      .reverse()
      .map(([x, y]) => [-x, y]),
  )
  const rings = sections.map(([z, rx, y, ry]) =>
    profile.map(([px, py]): XYZ => [axis + px * rx, y + py * ry * (z <= -9.24 && py > 0 ? 0.53 : 1), z]),
  )
  cap(navy, rings[0])
  cap(orange, rings.at(-1)!)
  for (let j = 1; j < rings.length; j++)
    link(
      (i) => {
        const k = Math.min(i, profile.length - 1 - i)
        if (j === 10 && i >= 4 && i <= 7) return ''
        if (j === 1) return navy
        if (j <= 3 || j === 13 || j === 15) return orange
        if (j === 14) return ivory
        if (k < 4) return navy
        if (k === 5) return gold
        if (k === 6) return orange
        if (j === 5 && k >= 7) return k === 9 ? '#356b86' : glass
        if (j === 7 && k === 7) return glass
        return ivory
      },
      rings[j - 1],
      rings[j],
    )
  rod(ivory, rings[4][11], rings[5][11], 0.058)
  for (const s of [-1, 1]) {
    const x = axis + s * 1.62
    // Bevelled skylight and cabin window surrounds with a two-tone reflection.
    function window(z: number, w: number, h: number) {
      const row = (inset: number, depth: number) => {
        const l = w / 2 - inset,
          t = h / 2 - inset,
          b = 0.142
        return [
          [-l + b, -t],
          [l - b, -t],
          [l, -t + b],
          [l, t - b],
          [l - b, t],
          [-l + b, t],
          [-l, t - b],
          [-l, -t + b],
        ].map(([dz, dy]): XYZ => [x + s * depth, 1.423 + dy, z + dz])
      }
      link(alloy, row(-0.06, 0), row(-0.025, 0.027))
      link(navy, row(-0.025, 0.027), row(0.06, 0.04))
      const face = row(0.06, 0.04)
      cap(glass, face)
      const xt = x + 0.042 * s
      const half = w / 2 - 0.06,
        base = 1.423 + h / 2 - 0.06
      cap('#498597', [
        [xt, base - 0.155, z - half],
        [xt, base, z - half + 0.142],
        [xt, base, z + half - 0.142],
        [xt, base - 0.152, z + half],
        [xt, base - 0.31, z + half],
      ])
    }
    for (const z of [-6.1, -4.98, -3.86, -2.74]) window(z, 0.84, 0.98)
    if (s < 0) window(-0.52, 1.31, 0.98)
    box(navy, x, 1.117, -7.38, 0.028, 0.045, 1.27)
    box(ivory, x, 0.86, -7.38, 0.028, 0.484, 1.27)
    for (const z of [-6.72, -4.42, -2.08]) box('#bac0be', x, 1.394, z, 0.012, 1.53, 0.016)
    box(navy, x, 0.81, -6.94, 0.06, 0.065, 0.28)
    // Main wheel with sprung strut and contrasting hub.
    const wheelX = axis + s * 2.28
    rod(steel, [axis + s * 0.88, -0.48, -2.27], [wheelX, -1.59, -2.27], 0.2, 0.108)
    rod(alloy, [axis + s * 0.91, -0.47, -3.33], [wheelX, -1.59, -2.27], 0.066)
    rod(shadow, [wheelX - 0.205, -1.59, -2.27], [wheelX + 0.205, -1.59, -2.27], 0.5, 0.5, 16)
    rod(steel, [wheelX - 0.214, -1.59, -2.27], [wheelX + 0.214, -1.59, -2.27], 0.299, 0.299, 16)
    rod(orange, [wheelX - 0.226, -1.59, -2.27], [wheelX + 0.226, -1.59, -2.27], 0.126)
  }
  rod(alloy, [axis, -0.1, -8.86], [axis, -1.73, -8.59], 0.102)
  rod(shadow, [axis - 0.175, -1.72, -8.59], [axis + 0.175, -1.72, -8.59], 0.37, 0.37, 14)
  rod(steel, [axis - 0.18, -1.72, -8.59], [axis + 0.18, -1.72, -8.59], 0.2)
  // Swept fin and signal stripes.
  const fin = (x: number): XYZ[] => [
    [x, 1.77, 3.65],
    [x, 2.49, 5.15],
    [x, 5.46, 6.67],
    [x, 5.46, 7.76],
    [x, 1.77, 7.48],
  ]
  solid(orange, fin(axis - 0.105), fin(axis + 0.105))
  for (const s of [-1, 1]) {
    const x = axis + s * 0.115
    cap(ivory, [
      [x, 3.05, 5.44],
      [x, 3.9, 5.88],
      [x, 4.55, 7.68],
      [x, 3.69, 7.61],
    ])
    const stripe = x + s * 0.012
    cap(navy, [
      [stripe, 3.29, 5.58],
      [stripe, 3.64, 5.77],
      [stripe, 4.29, 7.65],
      [stripe, 3.93, 7.62],
    ])
  }
  box(navy, axis, 5.47, 7.218, 0.24, 0.125, 1.11)
  box('#ffdf81', axis, 5.571, 7.46, 0.152, 0.1, 0.236)
}

function jumpDoor({ box, rod, quad, cap }: Skin) {
  // Darker cabin with a bench, straps and reinforcing ribs visible through
  // the open hatch. Leave the sill and door center genuinely unobstructed.
  box('#2a3d51', -1.91, -0.072, 0, 3.12, 0.14, 4.3)
  box(shadow, -3.445, 1.1, 0, 0.055, 2.34, 4.32)
  box(shadow, -1.91, 2.284, 0, 3, 0.075, 4.31)
  box(navy, -2.91, 0.37, 0, 0.75, 0.74, 3.41)
  box('#45586a', -2.89, 0.745, 0, 0.84, 0.13, 3.32)
  for (const s of [-1, 1]) {
    box(navy, -1.91, 1.075, s * 2.055, 3.08, 2.31, 0.12)
    box('#30495b', -2, 1.1, s * 1.482, 2.82, 2.21, 0.039)
    box(alloy, -0.807, 1.095, s * 1.44, 0.09, 2.16, 0.071)
    box(navy, -0.461, 1.12, s * 1.46, 0.2, 2.24, 0.844)
    box(steel, -0.358, 1.12, s * 1.578, 0.054, 2.19, 0.49)
    for (const y of [0.18, 0.288, 0.396]) box(shadow, -0.327, y, s * 1.571, 0.017, 0.048, 0.32)
    box(navy, -0.323, 1.655, s * 1.59, 0.021, 0.443, 0.285)
    for (let i = 0; i < 3; i++) {
      const y = 1.813 - 0.142 * i
      quad(
        i === 2 ? gold : ivory,
        [-0.308, y, s * 1.49],
        [-0.308, y - 0.093, s * 1.49],
        [-0.308, y - 0.174, s * 1.69],
        [-0.308, y - 0.081, s * 1.69],
      )
    }
    box(shadow, -0.346, 1.108, s * 1.16, 0.132, 2.24, 0.22)
    box(orange, -0.298, 1.108, s * 1.17, 0.113, 2.24, 0.133)
    box(alloy, -0.274, 1.108, s * 1.29, 0.04, 2.24, 0.113)
    for (let i = 0; i < 9; i++) {
      const y = 0.117 + i * 0.245
      rod(steel, [-0.255, y, s * 1.29], [-0.241, y, s * 1.29], 0.022)
    }
    // Grab bars, high-visibility sleeves and attachment plates.
    const z = s * 0.987
    for (const y of [0.57, 1.81]) {
      box(alloy, -0.229, y, s * 1.17, 0.071, 0.155, 0.212)
      rod(shadow, [-0.227, y, s * 1.17], [-0.104, y, z], 0.052)
    }
    rod(gold, [-0.104, 0.57, z], [-0.104, 1.81, z], 0.047)
    for (const y of [0.674, 1.516]) rod(navy, [-0.104, y, z], [-0.104, y + 0.2, z], 0.05)
    box(steel, -1.67, 0.018, s * 0.84, 1.99, 0.04, 0.105)
    for (const x of [-2.5, -2.18, -1.86, -1.54, -1.22, -0.9])
      box(shadow, x, 0.04, s * 0.84, 0.147, 0.008, 0.041)
    rod(steel, [-0.839, -0.448, s * 0.884], [0.322, -0.109, s * 0.884], 0.059)
  }
  for (const z of [-1, 0, 1]) {
    box(steel, -3.344, 1.72, z, 0.08, 0.942, 0.06)
    box('#3f5260', -3.23, 1.129, z, 0.19, 0.74, 0.814)
    for (const side of [-1, 1]) {
      const p = z + side * 0.203
      box('#da562d', -3.11, 1.19, p, 0.08, 0.754, 0.096)
      box(alloy, -3.056, 1.133, p, 0.049, 0.113, 0.116)
    }
  }
  box(shadow, -0.336, 2.321, 0, 0.161, 0.172, 2.73)
  box(orange, -0.251, 2.315, 0, 0.05, 0.13, 2.47)
  box(navy, -0.23, 2.29, 0, 0.087, 0.161, 0.78)
  for (const z of [-0.238, 0, 0.238]) box('#4dffd2', -0.182, 2.296, z, 0.019, 0.087, 0.162)

  // Non-slip drop step, visibility stripe, safety chevrons.
  box(navy, -0.01, -0.079, 0, 0.953, 0.156, 2.308)
  box(steel, 0.011, -0.025, 0, 0.822, 0.05, 2.196)
  for (let i = 0; i < 9; i++) box('#344858', -0.336 + i * 0.087, 0.002, 0, 0.032, 0.003, 2.099)
  for (const s of [-1, 1]) {
    box(gold, 0.021, 0.003, s * 1.07, 0.781, 0.008, 0.054)
    for (const x of [-0.051, 0.185]) {
      const arrow = (u: number, d: number): XYZ => [x + u, 0.008, s * (0.715 + d)]
      cap(ivory, [
        arrow(-0.016, 0),
        arrow(-0.14, 0.155),
        arrow(-0.04, 0.155),
        arrow(0.084, 0),
        arrow(-0.04, -0.155),
        arrow(-0.14, -0.155),
      ])
    }
  }
  for (let i = 0; i < 11; i++) {
    const z = -1.12 + i * 0.204
    quad(
      gold,
      [0.47, -0.131, z],
      [0.47, -0.019, z + 0.064],
      [0.47, -0.019, z + 0.172],
      [0.47, -0.131, z + 0.108],
    )
  }
}
function wings({ cap, link, box, rod }: Skin) {
  for (const s of [-1, 1]) {
    // A tapered airfoil with a raised tip and independent trailing flap.
    function wing(y: number, z: number, span: number, chord: number, thickness: number) {
      const rib = (f: number) => {
        const x = axis + span * f * s
        const rise = y + f * f * 0.033 * span
        const length = chord * (1 - 0.34 * f * f)
        return [
          [-0.5, 0],
          [-0.465, 0.327],
          [-0.28, 0.491],
          [0.032, 0.44],
          [0.292, 0.227],
          [0.5, -0.06],
          [0.5, -0.21],
          [0.292, -0.294],
          [-0.16, -0.49],
          [-0.467, -0.322],
        ].map(([d, h]): XYZ => [
          x,
          rise + thickness * h * (1 - 0.45 * f),
          z + d * length + f * f * chord * 0.122,
        ])
      }
      const sections = [0, 0.185, 0.4, 0.62, 0.81, 0.859, 0.9, 0.99, 1].map(rib)
      for (let i = 1; i < sections.length; i++) {
        link(
          (k) =>
            i === 8
              ? navy
              : i === 7 || i === 5
                ? orange
                : k === 9 || k === 5
                  ? navy
                  : k === 4
                    ? alloy
                    : ivory,
          sections[i - 1],
          sections[i],
        )
      }
      cap(navy, sections.at(-1)!)
    }
    wing(2.594, -4, 12, 3.9, 0.546)
    wing(1.949, 6.738, 4.11, 2.06, 0.249)
    box(s > 0 ? teal : '#ff3538', axis + 12 * s, 3, -4.55, 0.099, 0.105, 0.365)
    const x = axis + 4.491 * s
    rod(navy, [x, 2.121, -2.977], [x, 2.121, -3.493], 0.344, 0.57, 14)
    rod(ivory, [x, 2.121, -3.493], [x, 2.121, -5.406], 0.57, 0.65, 14)
    rod(orange, [x, 2.121, -5.406], [x, 2.121, -6.483], 0.65, 0.618, 14)
    rod(navy, [x, 2.121, -6.483], [x, 2.121, -6.667], 0.618, 0.517, 14)
    rod(shadow, [x, 2.121, -6.667], [x, 2.121, -6.814], 0.517, 0.29, 14)
    rod(steel, [x, 1.657, -4.656], [x, 1.484, -3.725], 0.13, 0.13, 10)
    rod(shadow, [x, 1.497, -3.755], [x, 1.48, -3.704], 0.087)
    rod(alloy, [axis + 1.27 * s, -0.362, -3.97], [axis + 5.66 * s, 2.475, -4.327], 0.108, 0.141)
  }
}
function propeller() {
  const part = panels()
  for (let i = 0; i < 3; i++) {
    const t = (i * 2 * PI) / 3
    function strip(r: number, s: number, w: number) {
      return [
        [s - w, -0.03],
        [s + w, -0.03],
        [s + w, 0.03],
        [s - w, 0.03],
      ].map(([x, z]): XYZ => [r * cos(t) - x * sin(t), r * sin(t) + x * cos(t), z])
    }
    const blade = [
      strip(0.165, 0, 0.059),
      strip(0.81, 0.041, 0.143),
      strip(1.51, 0.078, 0.104),
      strip(1.711, 0.15, 0.077),
      strip(1.779, 0.166, 0.043),
    ]
    for (let j = 1; j < blade.length; j++) part.link(j === 3 ? gold : navy, blade[j - 1], blade[j])
    part.cap(navy, blade.at(-1)!)
  }
  part.rod(steel, [0, 0, 0.135], [0, 0, -0.138], 0.272, 0.24, 12)
  part.rod(orange, [0, 0, -0.138], [0, 0, -0.431], 0.24, 0.049, 12)
  return part.mesh()
}

/** -Z forward, +Y up. The origin is the jumper's foot position on the step. */
export function createAircraft(scene: T.Scene) {
  const root = new T.Group()
  const skin = panels()
  fuselage(skin)
  wings(skin)
  jumpDoor(skin)
  const frame = skin.mesh()
  const left = propeller(),
    right = propeller()
  left.position.set(axis - 4.491, 2.121, -6.875)
  right.position.set(axis + 4.491, 2.121, -6.875)
  root.add(frame, left, right)
  scene.add(root)
  return {
    root,
    update(elapsed: number) {
      left.rotation.z = elapsed * 19
      right.rotation.z = elapsed * 19 + 0.573
    },
  }
}
