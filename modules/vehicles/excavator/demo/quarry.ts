import * as T from 'three'
import { scenery, seeded, sky } from '../../../../apps/playground/art'

type Paint = ReturnType<typeof scenery>
const { PI, sin, cos } = Math
const night = '#172734',
  slate = '#374859',
  steel = '#718391',
  chalk = '#fff3d7'
const cyan = '#0094a9',
  blue = '#046383',
  mint = '#24c9c9',
  amber = '#ffb529',
  vermilion = '#ff551b'

// The earth, road paint, tread prints and static contact shadows share one atlas.
// Keep the centre flush with the simulation floor, including under the loose pile.
function ground(scene: T.Scene) {
  let map: T.CanvasTexture | null = null
  const size = 60
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 2048
    const c = canvas.getContext('2d')!
    const rng = seeded(93)
    c.scale(canvas.width / size, canvas.height / size)
    c.translate(size / 2, size / 2)
    c.fillStyle = '#d8ac7c'
    c.fillRect(-30, -30, 60, 60)
    function fade(x: number, z: number, w: number, h: number, color: string) {
      c.save()
      c.translate(x, z)
      c.scale(w, h)
      const g = c.createRadialGradient(0, 0, 0.22, 0, 0, 1)
      g.addColorStop(0, color)
      g.addColorStop(1, '#b36b3800')
      c.fillStyle = g
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    for (let i = 0; i < 145; i++)
      fade(
        rng() * 56 - 28,
        rng() * 56 - 28,
        2 + rng() * 5,
        1 + rng() * 3,
        rng() < 0.5 ? '#9a512526' : '#ffdd9e50',
      )
    function road(x: number, z: number, yaw: number) {
      c.save()
      c.translate(x, z)
      c.rotate(yaw)
      c.fillStyle = '#84513333'
      c.fillRect(-3, -22, 6, 44)
      for (const side of [-1, 1]) {
        c.fillStyle = '#fff2bcad'
        c.fillRect(2.9 * side, -20, 0.11, 40)
        for (let i = 0; i < 170; i++) {
          const t = i * 0.22 - 18
          c.fillStyle = '#59331822'
          c.fillRect(1.18 * side + 0.14 * sin(t), t, 0.49, 0.13)
        }
      }
      c.restore()
    }
    road(5.85, 16, 0)
    road(15, 0, 0)
    road(-7, 14, PI / 2)
    for (let i = 0; i < 31000; i++) {
      c.fillStyle = i % 2 ? '#85472730' : '#ffe4ad5c'
      c.fillRect(rng() * 56 - 28, rng() * 56 - 28, 0.026 + rng() ** 4 * 0.18, 0.022 + rng() ** 4 * 0.065)
    }
    for (const s of [-1, 1]) {
      // Tracked approach marks and the two turns leading to the work pad.
      c.fillStyle = '#86492344'
      c.fillRect(s * 1.18 - 0.36, -1.7, 0.72, 12)
      for (let i = -7; i < 52; i++) {
        c.fillStyle = '#7a432e57'
        c.fillRect(s * 1.18 - 0.39, i * 0.2, 0.78, 0.112)
      }
      c.beginPath()
      c.arc(-5, 10.3, 5 + s * 1.18, 0, PI / 2)
      c.lineWidth = 0.73
      c.strokeStyle = '#80432b55'
      c.stroke()
    }
    c.setLineDash([0.55, 0.36])
    c.strokeStyle = '#fff5dba5'
    c.lineWidth = 0.105
    c.beginPath()
    c.arc(0, 0, 3.27, 0, PI * 2)
    c.stroke()
    c.setLineDash([0.75, 0.42])
    for (const [x, w, d] of [
      [5.85, 2.17, 2.99],
      [-5.85, 2.1, 2.45],
    ]) {
      c.strokeRect(x - w, -d, 2 * w, 2 * d)
      fade(x, 0, 3.05, 3.72, '#41291ac9')
    }
    fade(5.85, 4.7, 2.84, 2.55, '#3f291bb0')
    fade(20, 8.53, 6.05, 6.05, '#532b169e')
    fade(20, -9.27, 3.84, 3.47, '#56301c95')
    for (const z of [-6, -2, 2, 6]) fade(20, z, 3.45, 2.21, '#56301c8a')
    fade(0, 0, 2.79, 3.56, '#4a2914aa')
    fade(0, -5.85, 3.36, 2.95, '#81462285')
    c.setLineDash([])
    for (const s of [-1, 1]) {
      c.fillStyle = '#fbe6b8'
      for (const x of [0, 5.85, -5.85]) {
        const w = x ? 2.1 : 2.82,
          z = x ? -2.95 : -8.1
        c.fillRect(x + s * w, z, 0.14, 0.85)
        c.fillRect(x + s * w, z, -s * 0.92, 0.14)
      }
    }
    map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
  }
  const floor = new T.Mesh(
    new T.PlaneGeometry(size, size),
    new T.MeshStandardMaterial({ map, color: map ? 'white' : '#d8ac7c' }),
  )
  floor.rotation.x = -PI / 2
  floor.receiveShadow = true
  scene.add(floor)
}

// Each exposed bench is a series of irregular concentric rings. Reusing the
// angular offsets all the way up keeps the faults aligned across rock strata.
function geology(scene: T.Scene, art: Paint) {
  const rng = seeded(96),
    { rock } = art
  const pos: number[] = [],
    colors: number[] = []
  const point = new T.Vector3()
  function mesa(x: number, z: number, size: number, h: number, cut: boolean) {
    const n = cut ? 74 : 11
    const cells = Array.from({ length: n }, (_, i) => ({
      a: (i + rng() * 0.32) * ((2 * PI) / n),
      w: 1 + rng() * (cut ? 0.052 : 0.28),
      y: cut ? 0.786 + 0.132 * sin(i * 0.507) + 0.137 * cos(i * 0.223) + rng() * 0.24 : 1 + rng() * 0.07,
      light: 0.82 + rng() * 0.28,
    }))
    const levels = cut
      ? [
          [0, -0.12],
          [0.06, 0.22],
          [0.14, 0.34],
          [0.17, 0.45],
          [0.26, 0.48],
          [0.29, 0.61],
          [0.34, 0.67],
          [0.38, 0.73],
          [0.46, 0.77],
          [0.5, 0.96],
          [0.56, 1],
        ]
      : [
          [1, -0.08],
          [0.95, 0.37],
          [0.64, 0.51],
          [0.62, 0.68],
          [0.55, 0.72],
          [0.53, 0.96],
          [0.48, 1],
          [0, 1.02],
        ]
    const palette = cut
      ? [
          '#c47b4d',
          '#d79054',
          '#a85c3a',
          '#f1ba79',
          '#cc7549',
          '#965238',
          '#d88452',
          '#f5c278',
          '#be734b',
          '#e7a663',
        ]
      : ['#9d4f39', '#c07746', '#aa543a', '#df8048', '#a54d33', '#d77948', '#f19e60']
    const rings = levels.map(([r, y]) =>
      cells.map(({ a, w, y: rise }) => {
        const radius = cut ? size * w + size * r + 2.35 * sin(a * 5) + 1.05 * cos(a * 8) : size * r * w
        return new T.Vector3(x + cos(a) * radius, h * y * rise, z + sin(a) * radius)
      }),
    )
    for (let j = 1; j < rings.length; j++) {
      const tint = new T.Color(palette[j - 1])
      for (const [i, cell] of cells.entries()) {
        const next = (i + 1) % n
        const a = rings[j - 1][i],
          b = rings[j][i],
          c = rings[j][next],
          d = rings[j - 1][next]
        for (const v of cut ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) {
          pos.push(v.x, v.y, v.z)
          point.set(tint.r, tint.g, tint.b).multiplyScalar(cell.light)
          colors.push(point.x, point.y, point.z)
        }
      }
    }
  }
  mesa(0, 0, 24, 6.3, true)
  for (let i = 0; i < 22; i++) {
    const a = (i * 2 * PI) / 22
    const r = 56 + rng() * 30
    mesa(r * cos(a), r * sin(a), 7 + rng() * 12, 8 + rng() ** 2 * 19, false)
    rock('#fffafa', 92 * cos(a), 13 + rng() * 16, 92 * sin(a), 9 + rng() * 7, 1.2 + rng(), 6 + rng() * 7)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  scene.add(new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true })))
}

// Fixed dump truck. Bed interior 3.10 × 4.70 m, floor at 1.14 m.
function dumper({ box, add }: Paint) {
  const cx = 5.85
  const tire = '#292831'
  function hub(c: string, x: number, y: number, z: number, r: number, w: number, n = 14) {
    add(new T.CylinderGeometry(1, 1, 1, n), c, cx + x, y, z, r, w, r, 0, 0, PI / 2)
  }
  box(night, cx, 0.67, 0, 1.93, 0.47, 4.84)
  box(slate, cx, 0.88, 0, 2.65, 0.19, 4.94)
  box(blue, cx, 1.045, 0, 3.4, 0.19, 5)
  box('#567481', cx, 1.117, 0, 3.1, 0.046, 4.7)
  for (let i = -2; i <= 2; i++) box('#79949b', cx, 1.142, i * 0.84, 3.08, 0.006, 0.023)
  for (const s of [-1, 1]) {
    const x = cx + s * 1.625
    box(cyan, x, 1.63, 0, 0.15, 0.98, 5)
    box(blue, x + s * 0.09, 1.155, 0, 0.045, 0.21, 4.99)
    box(mint, x + s * 0.009, 2.063, 0, 0.169, 0.114, 5.01)
    for (let i = -3; i <= 3; i++) {
      box(blue, x + s * 0.104, 1.62, i * 0.785, 0.1, 0.82, 0.095, 0.16)
      box(cyan, x + s * 0.11, 1.629, i * 0.785 + 0.042, 0.117, 0.84, 0.08, 0.16)
      box(i % 2 ? vermilion : chalk, x + s * 0.121, 1.164, i * 0.685, 0.029, 0.08, 0.43)
    }
    box(cyan, cx, 1.63, s * 2.425, 3.1, 0.98, 0.15)
    box(mint, cx, 2.06, s * 2.436, 3.108, 0.12, 0.16)
    box(blue, cx + s * 1.3, 1.55, -2.55, 0.125, 0.9, 0.125)
    box(night, cx + s * 1.27, 0.818, -2.53, 0.62, 0.22, 0.13)
    box('#d32b16', cx + s * 1.28, 0.82, -2.606, 0.38, 0.13, 0.042)
    box(chalk, cx + s * 0.999, 0.82, -2.606, 0.14, 0.13, 0.042)
    box(amber, cx + s * 0.62, 1.51, -2.51, 0.85, 0.15, 0.05, 0, 0, s * 0.57)
  }
  // Articulation joint, drive shaft and steps up to the cab.
  hub(steel, 0, 0.73, 2.86, 0.186, 1.52)
  box(night, cx, 0.805, 2.95, 0.96, 0.45, 0.95)
  box(slate, cx, 0.89, 4.95, 2.36, 0.63, 3.18)
  box(cyan, cx, 1.32, 4.99, 2.84, 0.36, 3.37)
  box(blue, cx, 1.21, 5.96, 2.91, 0.1, 1.4)
  box(cyan, cx, 1.65, 5.893, 2.28, 0.55, 1.35)
  box(night, cx, 1.51, 6.59, 1.75, 0.75, 0.11)
  for (let i = 0; i < 6; i++) box(slate, cx, 1.236 + i * 0.115, 6.656, 1.64, 0.042, 0.028)
  box(slate, cx, 0.79, 6.55, 2.86, 0.375, 0.27)
  box(amber, cx, 0.8, 6.71, 1.11, 0.154, 0.085)
  box(night, cx, 2.19, 4.404, 2.25, 1.475, 1.68)
  box('#225877', cx, 2.34, 4.4, 2.29, 1.092, 1.705)
  box('#4689a0', cx, 2.405, 5.311, 2.19, 0.981, 0.1, -0.15)
  box(cyan, cx, 1.605, 4.39, 2.36, 0.43, 1.931)
  box(blue, cx, 2.939, 4.38, 2.5, 0.127, 2.089)
  box('#c6f1ea', cx, 3.051, 4.36, 2.4, 0.13, 2)
  for (const s of [-1, 1]) {
    const x = cx + s * 1.14
    for (const z of [3.545, 4.45, 5.231]) {
      box(night, x, 2.328, z, 0.115, 1.144, 0.112, z > 5 ? -0.15 : 0)
    }
    box(slate, x, 2.48, 5.18, 0.56, 0.06, 0.071)
    box(night, x + s * 0.258, 2.42, 5.18, 0.149, 0.408, 0.198)
    box('#bad4d6', x + s * 0.258, 2.42, 5.07, 0.118, 0.31, 0.026)
    box(chalk, x, 1.415, 6.687, 0.476, 0.211, 0.07)
    box(amber, x, 1.255, 6.687, 0.476, 0.077, 0.07)
    box(night, x, 1.7, 3.935, 0.12, 0.068, 0.26)
    for (let i = 0; i < 3; i++) box(steel, x + s * 0.13, 0.47 + 0.26 * i, 3.84, 0.466, 0.078, 0.76)
    box(amber, x + s * 0.137, 1.717, 3.575, 0.047, 0.887, 0.047)
    box(amber, x + s * 0.137, 2.176, 3.751, 0.047, 0.047, 0.392)
    for (const z of [-1.19, 1.19, 5.29]) {
      const front = z > 4,
        r = front ? 0.748 : 0.561
      const off = s * (front ? 1.207 : 1.422)
      hub(tire, off, r, z, r - 0.022, 0.474, 20)
      for (let j = 0; j < 20; j++) {
        const a = (j * PI) / 10
        box(
          '#383740',
          cx + off,
          r + (r - 0.03) * cos(a),
          z + (r - 0.03) * sin(a),
          0.51,
          0.067,
          r * 0.179,
          a,
          s * 0.14,
        )
      }
      hub(night, off + s * 0.234, r, z, r * 0.774, 0.048)
      hub(steel, off + s * 0.265, r, z, r * 0.55, 0.058)
      hub(cyan, off + s * 0.298, r, z, r * 0.454, 0.04)
      hub(blue, off + s * 0.331, r, z, r * 0.248, 0.069, 8)
      for (let i = 0; i < 6; i++) {
        const a = (i * PI) / 3
        box(
          chalk,
          cx + off + s * 0.325,
          r + r * 0.348 * cos(a),
          z + r * 0.348 * sin(a),
          0.052,
          0.052,
          0.052,
          a,
        )
      }
    }
  }
  for (let i = 0; i < 4; i++) box(slate, cx + 0.684, 1.937, 5.61 + 0.218 * i, 0.493, 0.042, 0.072)
  box(night, cx, 2.757, 5.293, 0.066, 0.296, 0.07, -0.15)
  for (const s of [-1, 1]) {
    box('#90cee5', cx + 0.52 * s, 2.74, 5.286, 0.905, 0.087, 0.041, -0.15)
    box(night, cx + 0.339 * s, 2.053, 5.437, 0.067, 0.422, 0.044, -0.15, 0, s * 1.21)
    box(steel, cx + s * 1.302, 0.952, 3.494, 0.063, 1.04, 0.092)
    box(steel, cx + s * 1.302, 0.952, 4.18, 0.063, 1.04, 0.092)
  }
  box(night, cx + 0.86, 2.23, 3.3, 0.145, 1.88, 0.145)
  box(steel, cx + 0.86, 2.165, 3.3, 0.2, 1.33, 0.2)
  box(night, cx - 0.84, 3.154, 4.12, 0.294, 0.085, 0.264)
  box('#ff8911', cx - 0.84, 3.299, 4.12, 0.204, 0.216, 0.198)
}

function bunker({ box }: Paint) {
  const x = -5.85
  box('#83878c', x, 0.045, 0, 3.52, 0.09, 4.02)
  for (const s of [-1, 1]) {
    box('#b6b4a8', x + s * 1.68, 0.445, 0, 0.16, 0.71, 4.02)
    box('#b6b4a8', x, 0.445, s * 1.93, 3.2, 0.71, 0.16)
    for (const i of [-1, 0, 1]) {
      box('#d3cdbc', x + s * 1.79, 0.4, i * 1.83, 0.18, 0.8, 0.288)
      box('#878589', x + s * 1.886, 0.412, i * 1.83, 0.018, 0.16, 0.09)
      box('#77797b', x + i * 1.52, 0.36, s * 2.015, 0.027, 0.68, 0.018)
    }
    for (const d of [-1, 1]) {
      box(night, x + s * 1.094, 0.61, d * 2.031, 0.91, 0.22, 0.056)
      for (let j = -1; j <= 1; j++)
        box(amber, x + s * 1.094 + j * 0.274, 0.61, d * 2.065, 0.165, 0.223, 0.027, 0, 0, s * 0.46)
    }
  }
}

// Work continues at the aggregate screening line beyond the truck lane.
function conveyor({ box, rock }: Paint) {
  const x = 20,
    angle = -Math.atan(0.32)
  for (const z of [-6, -2, 2, 6]) {
    const h = 3.43 + z * 0.32
    for (const s of [-1, 1]) {
      box(amber, x + s * 1.075, h / 2, z, 0.254, h, 0.223)
      box(slate, x + s * 1.075, 0.25, z, 0.64, 0.5, 0.666)
      box('#883b23', x, 0.5 * h, z, 0.165, Math.hypot(2, h), 0.165, 0, 0, s * Math.atan(2 / h))
    }
    box(steel, x, h, z, 2.54, 0.174, 0.263)
  }
  box(night, x, 3.66, 0, 1.76, 0.38, 16.8, angle)
  for (const d of [-1, 1]) {
    for (const y of [3.39, 4.08, 4.51])
      box(y > 4.2 ? amber : vermilion, x + d * 0.996, y, 0, 0.143, y > 4.2 ? 0.084 : 0.18, 16.8, angle)
    for (let i = -8; i <= 8; i++) {
      box(slate, x + d * 0.985, 3.9 + i * 0.32, i, 0.08, 1.24, 0.071)
      if (i < 8)
        box(amber, x + d * 0.99, 3.926 + i * 0.32, i + 0.5, 0.096, 1.124, 0.079, i % 2 ? 0.76 : -1.27)
    }
  }

  box(blue, x, 1.19, -9.27, 3.07, 2.3, 2.718)
  box(cyan, x, 2.59, -9.27, 3.895, 0.58, 3.3)
  box(night, x, 2.87, -9.27, 3.555, 0.13, 3)
  for (let i = 0; i < 7; i++) box(slate, x - 1.545, 0.73 + i * 0.18, -9.27, 0.092, 0.066, 2.23)

  box(slate, x, 5.91, 7.995, 2.204, 1.326, 1.068, -0.34)
  for (let j = 0; j < 3; j++) {
    const r = 4.91 - j * 0.76
    rock(['#8e5940', '#a37050', '#b98258'][j], x, 0.1 + j * 0.85, 8.57, r, 2.4, r, j)
  }
}

// A repeating belt and free-fall trajectory, entirely decorative.
function aggregate(scene: T.Scene) {
  const stones = new T.InstancedMesh(
    new T.IcosahedronGeometry(1),
    new T.MeshStandardMaterial({ flatShading: true }),
    28,
  )
  scene.add(stones)
  const p = new T.Object3D()
  for (let i = 0; i < stones.count; i++) stones.setColorAt(i, new T.Color(i % 2 ? '#936142' : '#d59655'))
  stones.frustumCulled = false
  return (seconds: number) => {
    for (let i = 0; i < stones.count; i++) {
      const t = (seconds + (i * 9) / stones.count) % 9
      const fall = Math.max(0, t - 8)
      const z = t < 8 ? 2 * t - 8 : 8 + fall * 1.72
      p.position.set(20 + 0.375 * sin(i * 1.48), 3.96 + z * 0.32 - 4.905 * fall * fall, z)
      p.rotation.set(i + fall * 4, 0, i)
      p.scale.set(0.44, 0.314, 0.433)
      p.updateMatrix()
      stones.setMatrixAt(i, p.matrix)
    }
    stones.instanceMatrix.needsUpdate = true
  }
}

function buildings({ box, add }: Paint) {
  for (const [x, z, d] of [
    [-12, 13, -1],
    [6, -16, 1],
  ]) {
    for (const s of [-1, 1]) {
      box(slate, x + s * 3.56, 1.55, z, 0.19, 3.1, 3.16)
      box(blue, x + s * 3.627, 2.55, z, 0.11, 0.236, 3.18)
      const ac = z + d * 0.84
      box(steel, x + s * 3.829, 1.706, ac, 0.4, 0.898, 1.335)
      for (let j = 0; j < 6; j++) box(slate, x + s * 4.037, 1.405 + j * 0.12, ac, 0.033, 0.059, 1.18)
    }
    box('#e8e1ca', x, 1.594, z, 7, 2.69, 3)
    box(blue, x, 0.328, z, 7.22, 0.304, 3.166)
    box(blue, x, 2.956, z, 7.63, 0.258, 3.406)
    for (const j of [-2.42, -0.97, 2.42]) {
      box(steel, x + j, 1.9, z + d * 1.532, 1.346, 1.126, 0.071)
      box('#1e455e', x + j, 1.907, z + d * 1.589, 1.189, 0.994, 0.051)
      box('#508297', x + j, 2.094, z + d * 1.62, 1.189, 0.607, 0.038)
      box(chalk, x + j, 1.902, z + d * 1.66, 0.048, 1.121, 0.025)
    }
    box(cyan, x + 0.766, 1.401, z + d * 1.548, 1.239, 2.32, 0.106)
    box('#17405a', x + 0.766, 1.96, z + d * 1.611, 0.887, 0.776, 0.037)
    box(chalk, x + 1.229, 1.339, z + d * 1.649, 0.172, 0.068, 0.057)
    box(steel, x + 0.766, 0.146, z + d * 1.915, 1.544, 0.292, 0.751)
    box(slate, x - 2.643, 3.994, z, 0.043, 1.996, 0.041)
    box(vermilion, x - 2.643, 4.922, z, 0.132, 0.208, 0.115)
  }
  // Cylindrical cement silos in the far corner.
  for (const z of [-14, -17.4]) {
    const x = -15
    for (const i of [-1, 1])
      for (const j of [-1, 1]) box(slate, x + i * 0.776, 1.423, z + j * 0.776, 0.18, 2.846, 0.18)
    add(new T.CylinderGeometry(1.392, 0.282, 1.607, 12), '#a6aaa4', x, 1.782, z, 1, 1, 1)
    for (const [y, h, r, color] of [
      [5.2, 5.32, 1.4, '#e8e2c8'],
      [7, 0.796, 1.413, vermilion],
      [2.56, 0.22, 1.438, steel],
      [7.907, 0.121, 1.458, steel],
      [8, 0.3, 0.53, night],
    ] as const)
      add(new T.CylinderGeometry(r, r, h, 12), color, x, y, z, 1, 1, 1)
    for (let i = 0; i < 22; i++) box(steel, x + 1.5, 2.727 + i * 0.254, z, 0.089, 0.04, 0.52)
    for (const s of [-1, 1]) box(slate, x + 1.55, 5.508, z + s * 0.26, 0.075, 5.79, 0.07)
  }
}

function border({ box, add, rock, cone }: Paint) {
  function barrier(x: number, z: number, side: boolean) {
    const yaw = side ? PI / 2 : 0
    const face = side ? -Math.sign(x) : Math.sign(-z)
    box('#aaa99c', x, 0.16, z, 2.96, 0.32, 0.67, 0, yaw)
    box('#e1ddc5', x, 0.526, z, 2.836, 0.623, 0.303, 0, yaw)
    for (let i = -4; i <= 4; i++) {
      const dx = i * 0.29,
        dz = face * 0.168
      box(
        i % 2 ? chalk : vermilion,
        x + dx * cos(yaw) + dz * sin(yaw),
        0.588,
        z + dz * cos(yaw) - dx * sin(yaw),
        0.275,
        0.331,
        0.044,
        0,
        yaw,
        0.535,
      )
    }
  }
  for (let j = -2; j <= 2; j++) {
    barrier(-11.6, j * 3.353, true)
    barrier(11.04, j * 3.356, true)
  }
  for (let i = 0; i < 4; i++) {
    barrier(-8.74 + i * 3.223, -11.376, false)
    barrier(11.37 + i * 3.222, 12.17, false)
  }
  for (const side of [-1, 1]) {
    for (const [x, z] of [
      [-9.3, 10.38],
      [-3.5, 10.49],
      [2.448, 10.45],
      [8.718, 10.327],
      [10.55, 8.57],
      [10.55, -8.5],
      [8.955, -10.648],
      [3.525, -10.607],
    ]) {
      const u = x + side * 0.62
      box(night, u, 0.045, z, 0.456, 0.09, 0.456, 0, x)
      for (const [y, c, r1, r2, h] of [
        [0.21, vermilion, 0.117, 0.183, 0.256],
        [0.398, chalk, 0.084, 0.117, 0.12],
        [0.55, vermilion, 0.037, 0.084, 0.184],
      ] as const) {
        add(new T.CylinderGeometry(r1, r2, h, 7), c, u, y, z, 1, 1, 1)
      }
    }
  }
  const rng = seeded(21)
  for (let i = 0; i < 133; i++) {
    const a = rng() * 2 * PI,
      r = 17 + rng() * 6,
      x = cos(a) * r,
      z = sin(a) * r
    if (
      Math.abs(x - 16) < 6.4 ||
      x > 18 ||
      (x < -10 && z < -10) ||
      (z > 11 && x > -17 && x < 11) ||
      (z < -10 && x > 1 && x < 12)
    )
      continue
    const w = 0.43 + rng() * 1.34
    rock(['#ab6643', '#ce8b50', '#bb7847', '#dea167'][i % 4], x, 0.055, z, w, 0.72 * w, 0.747 * w, a)
    if (i % 4 === 0) {
      box('#6c4735', x, 1.15, z, 0.37, 2.398, 0.37, 0, a, 0.085)
      for (let j = -1; j <= 1; j++)
        rock(
          ['#668153', '#779740', '#3b6c52'][j + 1],
          x + j * 0.91,
          2.911 - 0.818 * Math.abs(j),
          z + cos(j * 2),
          1.45,
          1.183,
          1.168,
          a,
        )
    } else {
      for (let j = -1; j <= 1; j++)
        cone(
          j ? '#73804a' : '#989446',
          x + j * 0.237 + w,
          0.338,
          z,
          w * 0.19,
          0.871 + j * 0.17,
          a,
          -j * 0.62,
        )
    }
  }
}

function marker(scene: T.Scene) {
  const pointer = new T.Group()
  scene.add(pointer)
  const bezel = new T.Mesh(
    new T.CylinderGeometry(0.431, 0.012, 0.635, 6),
    new T.MeshBasicMaterial({ color: '#133c46' }),
  )
  const core = new T.Mesh(
    new T.CylinderGeometry(0.501, 0.077, 0.458, 6),
    new T.MeshBasicMaterial({ color: '#39ffcf' }),
  )
  const halo = new T.Mesh(
    new T.CylinderGeometry(0.423, 0.423, 0.072, 6),
    new T.MeshBasicMaterial({ color: '#9efff1' }),
  )
  bezel.position.y = -0.021
  halo.position.y = 0.333
  pointer.add(bezel, core, halo)
  const corners = new T.Group()
  const bars = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial({ color: '#4dffd8' }), 8)
  const bar = new T.Object3D()
  let n = 0
  corners.add(bars)
  scene.add(corners)
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      for (const k of [0, 1]) {
        bar.position.set(i * (1.64 - k * 0.31), 0.042, j * (2.43 - (1 - k) * 0.31))
        bar.scale.set(k ? 0.699 : 0.079, 0.083, k ? 0.079 : 0.699)
        bar.updateMatrix()
        bars.setMatrixAt(n++, bar.matrix)
      }
    }
  return (seconds: number, goal: 'truck' | 'bin' | null) => {
    pointer.visible = corners.visible = !!goal
    const truck = goal === 'truck'
    const x = truck ? 5.85 : -5.85,
      y = truck ? 2.12 : 0.8
    corners.position.set(x, y, 0)
    corners.scale.set(truck ? 1 : 1.024, 1, truck ? 1 : 0.794)
    pointer.position.set(x, y + 0.938 + 0.121 * sin(seconds * 4.8), 0)
    pointer.rotation.y = 0.7 * seconds
  }
}

export function createQuarry(scene: T.Scene) {
  scene.background = new T.Color('#add9f4')
  scene.fog = new T.FogExp2('#f7eff0', 0.0146)
  const sun = new T.DirectionalLight('#ffedcc', 2.585)
  sun.position.set(-22, 27, 14)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.022
  sun.shadow.bias = -0.00023
  sun.shadow.radius = 1.83
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 18, bottom: -18, near: 1, far: 82 })
  sun.shadow.camera.updateProjectionMatrix()
  const fill = new T.DirectionalLight('#c8edff', 0.734)
  fill.position.set(7, 12, -9)
  scene.add(sun, fill, new T.HemisphereLight('#d9efff', '#e6ad79', 1.727))
  sky(scene, '#027adc', '#9addff', sun.position)
  ground(scene)
  const art = scenery(scene)
  geology(scene, art)
  art.bake(false)
  dumper(art)
  bunker(art)
  art.bake()
  border(art)
  conveyor(art)
  buildings(art)
  art.bake()
  const belt = aggregate(scene)
  const target = marker(scene)
  function update(seconds: number, goal: 'truck' | 'bin' | null) {
    belt(seconds)
    target(seconds, goal)
  }
  update(0, null)
  return { update }
}
