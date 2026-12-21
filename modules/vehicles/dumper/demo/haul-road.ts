import * as T from 'three'
import { scenery, seeded, sky } from '../../../../apps/playground/art'

const { PI, cos, sin } = Math
const navy = '#162e43',
  blue = '#247288',
  steel = '#556978',
  cream = '#fff7e2',
  orange = '#f85d1e',
  gold = '#ffb326'
const pads = {
  south: { x: 5.85, z: 22.5, id: '01', name: 'SOUTH' },
  north: { x: 5.85, z: -24.5, id: '02', name: 'NORTH' },
  east: { x: 22, z: 22.5, id: '03', name: 'EAST' },
}
type Zone = keyof typeof pads
type Paint = ReturnType<typeof scenery>

// Paint paths and stop lines in world metres. Positive canvas Y follows +Z.
function haulSurface(scene: T.Scene) {
  const width = 88,
    depth = 112
  let map: T.CanvasTexture | null = null
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = 2048
    canvas.height = 2560
    const c = canvas.getContext('2d')!
    const random = seeded(1534)
    c.scale(canvas.width / width, canvas.height / depth)
    c.translate(width / 2 - 7, depth / 2 - 7)
    c.fillStyle = '#dfa874'
    c.fillRect(-37, -49, width, depth)
    for (let i = 0; i < 480; i++) {
      const x = random() * 80 - 33,
        z = random() * 100 - 43,
        r = 2 + random() * 6
      const g = c.createRadialGradient(x, z, 0.24 * r, x, z, r)
      g.addColorStop(0, random() > 0.48 ? '#fdcc866b' : '#9d492528')
      g.addColorStop(1, '#a0582b00')
      c.fillStyle = g
      c.fillRect(x - r, z - r, 2 * r, 2 * r)
    }

    function line(path: Path2D, w: number, color: string, dash: number[] = []) {
      c.lineWidth = w
      c.setLineDash(dash)
      c.strokeStyle = color
      c.stroke(path)
    }
    function route(east: boolean, offset = 0) {
      const p = new Path2D()
      if (east) {
        p.moveTo(5.85 + offset, -1)
        p.bezierCurveTo(
          5.85 + offset,
          5,
          10 + offset * 0.77,
          9 - offset * 0.64,
          14 + offset * 0.77,
          13 - offset * 0.64,
        )
        p.bezierCurveTo(17 + offset * 0.77, 16.52 - offset * 0.64, 22 + offset, 20.84, 22 + offset, 24)
        p.lineTo(22 + offset, 42)
      } else {
        p.moveTo(5.85 + offset, -38)
        p.lineTo(5.85 + offset, 42)
      }
      return p
    }
    const loop = new Path2D()
    loop.roundRect(-16, -26, 46, 66, 9)
    line(loop, 6, '#86523549')
    line(loop, 0.13, '#ffe28c9c', [2, 2])
    for (const [w, color] of [
      [11, '#8a512619'],
      [9, '#ffcfa093'],
      [8, '#cd955e'],
    ] as const)
      for (const east of [false, true]) line(route(east), w, color)
    for (const east of [false, true]) {
      for (const s of [-1, 1]) {
        const path = route(east, s * 1.34)
        line(path, 0.85, '#542f2230')
        line(path, 0.74, '#542f2233', [0.138, 0.205])
        line(route(east, s * 1.78), 0.091, '#ffe0a970')
      }
    }
    for (const s of [-1, 1]) {
      // Traces of the excavator tracks from the western service road.
      const approach = new Path2D()
      approach.moveTo(-17, 9 + s * 1.12)
      approach.bezierCurveTo(-7, 9 + s * 1.12, s * 1.12, 9 + s * 1.12, s * 1.12, 2)
      approach.lineTo(s * 1.12, -1.82)
      line(approach, 0.715, '#693c2733')
      line(approach, 0.783, '#693c274b', [0.146, 0.168])
    }
    const edges = new Path2D()
    edges.moveTo(1.85, -36)
    edges.lineTo(1.85, -8)
    edges.moveTo(1.85, 2.3)
    edges.lineTo(1.85, 39)
    edges.moveTo(9.85, -36)
    edges.lineTo(9.85, -1)
    edges.bezierCurveTo(9.85, 3, 14, 7, 17.05, 10.46)
    edges.bezierCurveTo(22, 15, 26, 18, 26, 24)
    edges.lineTo(26, 39)
    edges.moveTo(9.85, 39)
    edges.lineTo(9.85, 14.84)
    edges.bezierCurveTo(15.1, 20.6, 18, 22.97, 18, 24)
    edges.lineTo(18, 39)
    line(edges, 0.19, '#fff0bb', [1.58, 0.93])
    line(edges, 0.051, '#fff0bbb8')
    for (let i = 0; i < 55000; i++) {
      c.fillStyle = i % 3 ? '#6f391d29' : '#ffe3a45a'
      c.fillRect(
        random() * 64 - 25,
        random() * 84 - 35,
        0.06 + random() ** 4 * 0.21,
        0.04 + random() ** 5 * 0.081,
      )
    }
    function chevrons(x: number, z: number, turn: number) {
      c.save()
      c.translate(x, z)
      c.rotate(turn)
      const p = new Path2D()
      for (const d of [-0.43, 0.43]) {
        p.moveTo(-0.87, d - 0.29)
        p.lineTo(0, d + 0.23)
        p.lineTo(0.87, d - 0.29)
      }
      line(p, 0.251, '#fff3d3cf')
      c.restore()
    }
    chevrons(5.85, -11, PI)
    chevrons(5.85, 10, 0)
    chevrons(14, 13, -PI / 4)
    for (const { x, z, id } of Object.values(pads)) {
      c.save()
      c.translate(x, z)
      c.fillStyle = '#8657418f'
      c.fillRect(-3.5, -3, 7, 6)
      c.strokeStyle = '#ffe182'
      c.lineWidth = 0.149
      c.strokeRect(-3.5, -3, 7, 6)
      for (const s of [-1, 1]) {
        for (let j = 0; j < 10; j++) {
          c.save()
          c.translate(s * 3.077, j * 0.552 - 2.476)
          c.rotate(s * 0.53)
          c.fillStyle = '#ffd361'
          c.fillRect(-0.223, -0.126, 0.446, 0.252)
          c.restore()
        }
      }
      c.fillStyle = cream
      c.fillRect(-4, 3.354, 8, 0.292)
      c.fillStyle = '#3e3543'
      c.fillRect(-4, 3.665, 8, 0.113)
      if (z > 0) c.rotate(PI)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = '900 2.56px Arial'
      c.fillStyle = '#fff5d89f'
      c.fillText(id, 0, 0.08)
      c.fillStyle = '#fff6e1'
      c.font = '900 1.026px Arial'
      c.fillText('STOP', 0, z > 0 ? -4.43 : 4.43)
      c.restore()
    }
    map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
  }
  const earth = new T.Mesh(
    new T.PlaneGeometry(width, depth),
    new T.MeshStandardMaterial({ map, color: map ? 'white' : '#dfa874' }),
  )
  earth.rotation.x = -PI / 2
  earth.position.set(7, 0, 7)
  earth.receiveShadow = true
  scene.add(earth)
}

// Benches wrap the whole pit. Matching vertices across layers keep the
// horizontal cuts continuous around its rounded corners.
function ridges(scene: T.Scene, { add, rock }: Paint) {
  const rng = seeded(823)
  const layers = [
    [0, -0.25, 0],
    [0.048, 2.05, 0xd68c52],
    [0.062, 3, 0xbb6b40],
    [0.127, 3.13, 0xf7bf75],
    [0.155, 4.93, 0xcc7545],
    [0.17, 5.49, 0x9c5033],
    [0.193, 6.1, 0xd4874e],
    [0.25, 6.21, 0xffcd8e],
    [0.279, 7.56, 0xbb603e],
    [0.304, 8.76, 0xe08b51],
    [0.42, 9.02, 0xe8ac61],
  ]
  const vertex: number[] = [],
    color: number[] = []
  const n = 97
  const sections = Array.from({ length: n }, (_, i) => {
    const a = (2 * PI * i) / n,
      dx = cos(a),
      dz = sin(a)
    const r = 1 / Math.pow((dx / 35) ** 6 + (dz / 48) ** 6, 1 / 6)
    const profile = 1 + rng() * 0.064
    const h = 0.89 + 0.09 * cos(a * 7) + 0.095 * sin(a * 3) + rng() * 0.08
    return layers.map(([shift, y]) => {
      const s = r * (profile + shift)
      return [7 + dx * s, h * y, 7 + dz * s]
    })
  })
  const tint = new T.Color()
  for (let i = 0; i < n; i++) {
    const a = sections[i],
      b = sections[(i + 1) % n]
    const exposure = 0.84 + rng() * 0.263
    for (let j = 1; j < layers.length; j++) {
      tint.setHex(layers[j][2]).multiplyScalar(exposure)
      for (const point of [a[j - 1], b[j - 1], b[j], a[j - 1], b[j], a[j]]) {
        vertex.push(...point)
        color.push(tint.r, tint.g, tint.b)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertex, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geo.computeVertexNormals()
  scene.add(new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true })))
  for (let i = 0; i < 29; i++) {
    const a = (2 * PI * i) / 29,
      r = 84 + rng() * 26,
      x = 7 + r * cos(a),
      z = 7 + r * sin(a)
    const w = 9 + rng() * 17,
      h = 10 + rng() ** 1.5 * 29
    add(new T.CylinderGeometry(0.58, 1.13, 1, 7), '#9f5242', x, 0.29 * h, z, w, h * 0.72, w * 0.88, 0, a)
    add(new T.CylinderGeometry(0.49, 0.58, 1, 7), '#d88655', x, 0.7 * h, z, w, h * 0.1, w * 0.88, 0, a)
    add(
      new T.CylinderGeometry(0.428, 0.49, 1, 7),
      '#ae6244',
      x,
      0.875 * h,
      z,
      w,
      h * 0.25,
      w * 0.88,
      0,
      a,
    )
    if (i % 2)
      rock(
        '#fffcf2',
        132 * cos(a),
        22 + rng() * 14,
        132 * sin(a),
        15 + rng() * 9,
        1.83,
        13 + rng() * 8,
        a,
      )
  }
}

function processing({ add, box, rock }: Paint) {
  // Crusher, transfer belt and a set of storage silos beyond the south fence.
  const z = 50.1
  for (const x of [-14, -8.6, -3.2]) {
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) box(navy, x + s * 1.38, 2.13, z + k * 1.38, 0.27, 4.26, 0.27)
      box(steel, x, 2.17, z + s * 1.38, 0.192, 4.491, 0.191, 0, 0, s * 0.69)
    }
    add(new T.CylinderGeometry(2.36, 0.41, 2.7, 14), '#a2b2ac', x, 2.95, z, 1, 1, 1)
    for (const [y, h, r, c] of [
      [7.9, 7.2, 2.36, '#fff1d2'],
      [4.26, 0.28, 2.45, navy],
      [11.027, 0.87, 2.381, orange],
      [9.9, 0.27, 2.38, orange],
      [11.63, 0.32, 2.499, steel],
      [12.1, 0.64, 0.717, navy],
    ] as const)
      add(new T.CylinderGeometry(r, r, h, 14), c, x, y, z, 1, 1, 1)
    for (let j = 0; j < 18; j++) box(steel, x, 4.674 + j * 0.413, z - 2.426, 0.585, 0.07, 0.129)
    for (const s of [-1, 1]) box(steel, x + s * 0.308, 8.61, z - 2.52, 0.079, 7.986, 0.085)
  }
  box(orange, -8.61, 12.49, z, 11.87, 0.41, 0.437)
  box(blue, 4.88, 4.17, z, 7, 8.34, 5.68)
  box(cream, 4.88, 6.393, z, 7.22, 1.591, 5.75)
  box(navy, 4.88, 6.35, z - 2.9, 6.67, 1.043, 0.083)
  for (let i = 0; i < 8; i++) box(cream, 1.85 + i * 0.859, 6.35, z - 2.952, 0.081, 1.047, 0.09)
  box(steel, 4.88, 8.435, z, 7.412, 0.32, 6.01)
  box(navy, 4.88, 2.38, z - 2.88, 4.9, 4.724, 0.183)
  for (let i = 0; i < 10; i++) box(steel, 4.88, 0.27 + i * 0.447, z - 2.994, 4.72, 0.363, 0.094)
  box(orange, 5, 9.34, z, 4, 0.876, 3.7)
  box(navy, 5, 10.59, z, 2.68, 1.914, 2.66)

  const tilt = -Math.atan(0.41)
  box(navy, 16, 6.69, z, 23.77, 0.67, 1.94, 0, 0, tilt)
  for (const d of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = 9.3 + 4 * i,
        h = 6.56 - (x - 16) * 0.41
      box(blue, x, h / 2, z + d * 1.07, 0.33, h, 0.33)
      box(steel, x, 0.317, z + d * 1.07, 0.875, 0.634, 0.875)
    }
    for (const h of [6.14, 7.152, 7.957])
      box(
        h > 7.4 ? gold : orange,
        16,
        h,
        z + 1.104 * d,
        23.68,
        h > 7.4 ? 0.094 : 0.24,
        0.172,
        0,
        0,
        tilt,
      )
    for (let i = 0; i < 18; i++) {
      const x = 5.7 + i * 1.2,
        y = 6.62 - (x - 16) * 0.41
      box(orange, x, y + 0.452, z + d * 1.102, 0.109, 2, 0.096)
      box(
        orange,
        x + 0.6,
        y - 0.213,
        z + d * 1.112,
        0.161,
        i % 2 ? 1.38 : 1.972,
        0.127,
        0,
        0,
        i % 2 ? -1.12 : 0.654,
      )
    }
  }
  box(blue, 27.7, 1.46, z, 4.238, 2.922, 3.56)
  box(gold, 27.7, 3.146, z, 5.414, 0.45, 4.68)
  for (const x of [-16, 21, 33]) {
    for (let j = 0; j < 3; j++)
      rock(j === 1 ? '#ab6a45' : '#b5774d', x, j * 1.13, -38, 6 - j, 2.674, 4 - j * 0.74, 0.23 * j)
  }
  for (const x of [-4, 5]) {
    box('#aec1be', x, 2.23, -36, 8.67, 4.46, 5.932)
    box(blue, x, 4.432, -36, 8.93, 0.461, 6.15)
    box(navy, x, 1.857, -33.01, 5.364, 3.705, 0.09)
    for (const s of [-1, 1]) box(orange, x + s * 2.669, 1.867, -32.951, 0.218, 3.737, 0.131)
    for (let j = 0; j < 8; j++) box(steel, x, 0.275 + j * 0.441, -32.933, 4.93, 0.357, 0.111)
    for (const i of [-2, -1, 0, 1, 2]) box(navy, x + 0.912 * i, 2.707, -32.857, 0.817, 0.28, 0.052)
    for (const s of [-1, 1]) box(gold, x + s * 3.268, 1.773, -32.93, 0.23, 1.035, 0.147)
    box(orange, x, 4.19, -33.018, 8.662, 0.26, 0.083)
    box('#3d4951', x, 5.07, -36, 2.346, 0.771, 1.847)
  }
  for (const [x, z] of [
    [38, -10],
    [38, 9],
    [-24, 26],
    [-24, -19],
  ]) {
    for (let i = 0; i < 2; i++) {
      const y = 1.222 + i * 2.437
      box(i ? blue : '#c75a34', x, y, z, 2.437, 2.43, 9.114)
      for (let j = 0; j < 17; j++)
        box(
          i ? '#256479' : '#b64f2a',
          x - 1.222 * Math.sign(x),
          y,
          z - 4.122 + j * 0.514,
          0.12,
          2.263,
          0.233,
        )
    }
  }
}

function shoulder({ box, add, rock, cone }: Paint) {
  const rng = seeded(916)
  for (const side of [-1, 1]) {
    for (let j = -8; j <= 8; j++) {
      box('#cbb798', 7 + side * 29.52, 0.286, 7 + j * 4.601, 0.67, 0.572, 4.185)
      box('#ffecbd', 7 + side * 29.52, 0.714, 7 + j * 4.601, 0.4, 0.367, 4.02)
      for (const n of [-1, 1]) box(orange, 7 + side * 29.52, 0.713, 7 + j * 4.601 + n, 0.421, 0.38, 0.72)
    }
    for (let j = -5; j <= 5; j++) {
      const x = 7 + j * 5.25,
        z = 7 + side * 39.76
      box('#d6c5b3', x, 0.32, z, 4.682, 0.64, 0.689)
      box(cream, x, 0.724, z, 4.461, 0.288, 0.514)
      for (const i of [-1, 0, 1]) box(orange, x + 1.42 * i, 0.724, z, 0.611, 0.291, 0.529)
    }
    // Sparse vegetation and talus between the retaining fences and rock face.
    for (let j = 0; j < 54; j++) {
      const x = 7 + side * (31.51 + rng() * 3.46),
        z = 7 + rng() * 77 - 38.5
      const w = 0.54 + rng() * 1.32
      rock(j % 2 ? '#c47a50' : '#d28c54', x, 0.16, z, w, w * 0.72, w * 0.843, j)
      if (j % 5 === 0) {
        box('#7b4b32', x, 1.805, z, 0.525, 3.61, 0.429, 0, j, -0.18)
        for (let k = -1; k <= 1; k++)
          rock(
            ['#657f38', '#87a646', '#326450'][k + 1],
            x + 0.44 + k,
            3.58 + 0.57 * cos(k * 3),
            z + k,
            2.04,
            1.71,
            1.74,
            j,
          )
      } else if (j % 3) {
        for (const k of [-1, 1])
          cone(
            k > 0 ? '#798443' : '#9c9e4d',
            x - side * w,
            0.56,
            z + k * 0.396,
            0.474,
            1.241,
            j,
            0.47 * k,
          )
      }
    }
    for (const z of [-29, -12, 4, 22, 39]) {
      const x = 7 + side * 30.175
      box(steel, x, 4.27, z, 0.248, 8.54, 0.248)
      box(navy, x, 8.524, z, 0.323, 0.336, 2.612)
      for (const k of [-1, 0, 1])
        box(cream, x - 0.155 * side, 8.673, z + 0.811 * k, 0.349, 0.576, 0.631, 0, 0, -0.332 * side)
    }
  }
  function coneAt(x: number, z: number) {
    box(navy, x, 0.049, z, 0.554, 0.098, 0.554)
    for (const [y, r, s, h, c] of [
      [0.248, 0.147, 0.212, 0.31, orange],
      [0.48, 0.102, 0.147, 0.161, cream],
      [0.664, 0.044, 0.102, 0.22, orange],
    ] as const)
      add(new T.CylinderGeometry(r, s, h, 8), c, x, y, z, 1, 1, 1)
  }
  for (const { x, z } of Object.values(pads)) {
    for (const s of [-1, 1]) {
      // Leave extra room for the articulated rear wheels on the inside bend.
      coneAt(x + (x === pads.east.x && s < 0 ? 7.25 : 4.246) * s, z - 3.2)
      coneAt(x + 4.246 * s, z + 3.5)
      box(navy, x + 4.734 * s, 0.764, z + 3.5, 0.145, 1.528, 0.145)
      box(gold, x + 4.734 * s, 1.263, z + 3.5, 0.156, 0.37, 0.168)
      box(cream, x + 4.734 * s, 0.774, z + 3.5, 0.156, 0.37, 0.168)
    }
  }
  for (const [x, z] of [
    [1.34, 7],
    [1.34, 13],
    [1.34, -12],
    [10.3, -11],
    [14.411, 6.1],
    [20.64, 11.29],
    [25.731, 16],
  ])
    coneAt(x, z)
}

function boards(scene: T.Scene, { box }: Paint) {
  for (const { x, z, name, id } of Object.values(pads)) {
    const cx = x + (name === 'SOUTH' ? -7.026 : 7.026),
      cz = z + 3.5
    for (const sign of [-1, 1]) {
      box(steel, cx + 0.998 * sign, 1.476, cz, 0.169, 2.952, 0.148)
      box(navy, cx + 0.998 * sign, 0.242, cz, 0.39, 0.484, 0.39)
    }
    box(navy, cx, 2.541, cz, 3.532, 1.784, 0.235)
    if (typeof document === 'undefined') continue
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 256
    const c = canvas.getContext('2d')!
    c.fillStyle = navy
    c.fillRect(0, 0, 512, 256)
    c.fillStyle = gold
    c.fillRect(0, 0, 169, 256)
    c.fillStyle = navy
    c.textAlign = 'center'
    c.font = '900 121px Arial'
    c.fillText(id, 85, 171)
    c.font = '900 78px Arial'
    c.fillStyle = cream
    c.fillText(name, 339, 114)
    c.fillStyle = '#76ffdf'
    c.fillRect(204, 143, 274, 7)
    c.font = 'bold 46px Arial'
    c.fillText('DROP ZONE', 340, 211)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    const geometry = new T.PlaneGeometry(3.433, 1.714)
    const paint = new T.MeshBasicMaterial({ map })
    for (const side of [-1, 1]) {
      const sign = new T.Mesh(geometry, paint)
      sign.position.set(cx, 2.541, cz + 0.123 * side)
      sign.rotation.y = side > 0 ? 0 : PI
      scene.add(sign)
    }
  }
}

function target(scene: T.Scene) {
  const group = new T.Group()
  scene.add(group)
  const paint = new T.MeshBasicMaterial({ color: '#27ffcc' })
  const bars = new T.InstancedMesh(new T.BoxGeometry(), paint, 7)
  const g = new T.Object3D()
  let next = 0
  function bar(x: number, y: number, z: number, w: number, h: number, d: number) {
    g.position.set(x, y, z)
    g.scale.set(w, h, d)
    g.updateMatrix()
    bars.setMatrixAt(next++, g.matrix)
  }
  for (const s of [-1, 1]) {
    bar(3.5 * s, 0.027, 0, 0.211, 0.048, 6)
    bar(0, 0.027, s * 3, 7, 0.048, 0.211)
    bar(4.734 * s, 1.617, 3.5, 0.283, 0.22, 0.278)
  }
  bar(0, 0.035, 3.5, 8, 0.06, 0.286)
  // The markers flank the ideal axle line to leave the bed and falling load visible.
  const signals = new T.Group()
  const pointer = new T.Mesh(new T.CylinderGeometry(0.521, 0.038, 0.74, 6), paint)
  const trim = new T.Mesh(
    new T.CylinderGeometry(0.509, 0.489, 0.108, 6),
    new T.MeshBasicMaterial({ color: cream }),
  )
  trim.position.y = 0.499
  pointer.add(trim)
  pointer.position.x = 4.734
  const opposite = pointer.clone()
  opposite.position.x = -4.734
  signals.position.z = 3.5
  signals.add(pointer, opposite)
  group.add(bars, signals)
  return (seconds: number, zone: Zone | null) => {
    group.visible = !!zone
    if (!zone) return
    group.position.set(pads[zone].x, 0, pads[zone].z)
    signals.position.y = 2.41 + 0.137 * sin(4.521 * seconds)
    pointer.rotation.y = opposite.rotation.y = seconds * 0.734
  }
}

export function createHaulRoad(scene: T.Scene) {
  scene.background = new T.Color('#add9f4')
  scene.fog = new T.FogExp2('#f7e6d8', 0.0097)
  const sun = new T.DirectionalLight('#ffedca', 2.532)
  sun.position.set(-42, 69, -36)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.033
  sun.shadow.bias = -0.00017
  sun.shadow.radius = 1.7
  sun.target.position.set(9, 0, 3)
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 39, bottom: -39, near: 1, far: 178 })
  sun.shadow.camera.updateProjectionMatrix()
  const fill = new T.DirectionalLight('#d2eeff', 0.78)
  fill.position.set(8, 10, 9)
  scene.add(sun, sun.target, fill, new T.HemisphereLight('#ddecff', '#eeb486', 1.78))
  sky(scene, '#006fe5', '#a6dcff', sun.position)
  haulSurface(scene)
  const art = scenery(scene)
  ridges(scene, art)
  art.bake(false)
  processing(art)
  shoulder(art)
  boards(scene, art)
  art.bake()
  const update = target(scene)
  update(0, null)
  return { update }
}
