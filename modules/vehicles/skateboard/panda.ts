import * as T from 'three'
import { Part, makeInk, type Ink } from './pandaGeometry'
import { portrait } from './pandaFace'
import type { createSkateboard } from './index'

const caramel = '#ff8f30',
  fur = '#fa6629',
  brick = '#8d281c',
  espresso = '#5c2422'
const milk = '#fff0bf',
  ivory = '#fff9df',
  black = '#1a1323',
  dark = '#182540',
  blue = '#32426a'
const sea = '#00c4b7',
  teal = '#08738b',
  bright = '#4de7d5',
  gold = '#ffbe31'

function hoodie(ink: Ink, hips: T.Group) {
  const p = new Part(ink)
  p.oval(dark, 0, 0, 0, 0.22, 0.124, 0.17, 0, 0, 0, 14, 0.005)
  // Knit waistband. Radial grooves are part of the fabric and share a continuous edge.
  const hem = new T.CylinderGeometry(1, 0.986, 0.055, 96, 1, true)
  const belt = hem.getAttribute('position')
  for (let i = 0; i < belt.count; i++) {
    const r = (i % 97) % 3 ? 1 : 0.976
    belt.setXYZ(i, belt.getX(i) * 0.262 * r, belt.getY(i), belt.getZ(i) * 0.194 * r)
  }
  hem.computeVertexNormals()
  p.add(hem, '#00a59b', 0, 0.038, 0, 0, 0, 0, 0.002)
  p.dye((_x, _y, _z, i) => ((i % 97) % 3 ? 1.05 : 0.37))
  p.loft(sea, [
    [0.009, 0.209, 0.154],
    [0.014, 0.243, 0.174],
    [0.059, 0.243, 0.175],
    [0.069, 0.271, 0.208, -0.005],
    [0.086, 0.285, 0.212, -0.01, 0.012],
    [0.107, 0.284, 0.2, -0.007, 0.01],
    [0.126, 0.267, 0.192, 0.006, -0.01],
    [0.15, 0.27, 0.202, -0.008, 0.014],
    [0.239, 0.238, 0.192],
    [0.282, 0.249, 0.19, 0.007],
    [0.363, 0.256, 0.18],
    [0.419, 0.216, 0.165],
    [0.467, 0.12, 0.086],
  ])
  // The hood and arms cast soft shadows into the raglan seams.
  p.dye((x, y, z) => {
    const collar = T.MathUtils.smoothstep(y, 0.27, 0.43)
    const underarm = T.MathUtils.smoothstep(Math.abs(x), 0.14, 0.23)
    const side = Math.max(0, 1 - Math.abs(y - 0.28) * 8) * underarm
    const fold = Math.max(0, 1 - Math.abs(y - 0.126 + z * 0.065) * 36)
    return 1.06 - 0.64 * collar - 0.48 * side - 0.53 * fold
  })
  // Kangaroo pocket and hood with rolled trim and two drawcords.
  p.loft(
    '#00b7ac',
    [
      [0.064, 0.118, 0.018, -0.193],
      [0.074, 0.174, 0.032, -0.195],
      [0.106, 0.178, 0.044, -0.19],
      [0.135, 0.155, 0.045, -0.185],
      [0.205, 0.137, 0.037, -0.181],
      [0.211, 0.129, 0.029, -0.18],
    ],
    0,
    0,
    0,
    0,
    0,
    0,
    0.002,
  )
  p.dye((x, y) => 0.57 + 0.56 * T.MathUtils.smoothstep(y, 0.06, 0.14) - (0.2 * Math.abs(x)) / 0.18)
  p.oval(teal, 0, 0.405, 0.088, 0.267, 0.109, 0.21, 0, 0, 0.18, 20, 0.005)
  p.oval(bright, 0, 0.434, 0.075, 0.268, 0.09, 0.212, 0, 0, 0.1, 16)
  p.oval(teal, 0, 0.466, 0.052, 0.22, 0.066, 0.201)
  for (const s of [-1, 1]) {
    p.line(
      milk,
      0.011,
      [s * 0.071, 0.421, -0.143],
      [s * 0.061, 0.36, -0.194],
      [s * 0.063, 0.299, -0.205],
      [s * 0.078, 0.251, -0.218],
    )
    p.oval(gold, s * 0.078, 0.251, -0.218, 0.017, 0.023, 0.017, 0, 0, 0, 10, 0.002)
    p.line(
      '#006668',
      0.003,
      [s * 0.159, 0.079, -0.207],
      [s * 0.157, 0.11, -0.212],
      [s * 0.138, 0.136, -0.211],
      [s * 0.122, 0.202, -0.198],
      [0, 0.206, -0.22],
    )
    p.line('#00827f', 0.035, [s * 0.191, 0.457, -0.091], [s * 0.12, 0.401, -0.145], [0, 0.39, -0.146])
    p.line('#005060', 0.004, [s * 0.187, 0.419, -0.13], [s * 0.108, 0.383, -0.181], [0, 0.364, -0.18])
    p.oval(milk, s * 0.077, 0.259, -0.234, 0.007, 0.009, 0.004, 0, 0, 0, 6)
  }
  // Chest patch follows the curved jersey. Warm border, sun, surf and crest.
  p.oval(milk, -0.151, 0.297, -0.163, 0.066, 0.056, 0.012, 0, 0.54, 0, 16, 0.003)
  p.oval('#ff9b27', -0.154, 0.298, -0.167, 0.058, 0.048, 0.013, 0, 0.54, 0, 16)
  p.line(milk, 0.0025, [-0.132, 0.322, -0.196], [-0.161, 0.322, -0.179], [-0.188, 0.322, -0.161])
  p.line('#21c7c4', 0.005, [-0.138, 0.274, -0.197], [-0.164, 0.285, -0.184], [-0.184, 0.274, -0.169])
  p.oval('#039cac', -0.157, 0.281, -0.171, 0.054, 0.028, 0.011, 0, 0.54)
  p.line(
    ivory,
    0.005,
    [-0.119, 0.286, -0.205],
    [-0.144, 0.295, -0.199],
    [-0.164, 0.313, -0.182],
    [-0.187, 0.291, -0.17],
    [-0.207, 0.29, -0.151],
  )
  // Sewn-on sunset and breaking wave badge on the back.
  p.oval(teal, 0, 0.189, 0.192, 0.131, 0.132, 0.026)
  p.oval(ivory, 0, 0.189, 0.198, 0.119, 0.119, 0.026)
  p.oval(gold, 0, 0.189, 0.205, 0.103, 0.104, 0.024)
  p.oval('#ff5932', 0, 0.175, 0.214, 0.097, 0.081, 0.02)
  p.line(ivory, 0.009, [-0.081, 0.199, 0.231], [0, 0.199, 0.237], [0.081, 0.199, 0.231])
  p.line(
    blue,
    0.021,
    [-0.108, 0.159, 0.22],
    [-0.039, 0.155, 0.234],
    [0.02, 0.216, 0.236],
    [0.073, 0.218, 0.227],
  )
  p.line(
    teal,
    0.02,
    [-0.069, 0.139, 0.229],
    [-0.011, 0.137, 0.236],
    [0.047, 0.188, 0.236],
    [0.09, 0.175, 0.229],
  )
  p.line(milk, 0.008, [-0.06, 0.123, 0.229], [0, 0.119, 0.24], [0.071, 0.154, 0.23])
  p.box(gold, 0.157, 0.052, 0.157, 0.043, 0.051, 0.015, 0.004, 0, 0.49)
  return p.finish(hips, 'Breaker hoodie')
}

function plume(ink: Ink, root: T.Group) {
  const p = new Part(ink)
  // Catmull-Rom sweep with matched normals at each fur stripe.
  const path = new T.CatmullRomCurve3([
    new T.Vector3(0, 0, 0),
    new T.Vector3(0.19, -0.148, 0.14),
    new T.Vector3(0.36, -0.25, 0.32),
    new T.Vector3(0.516, -0.199, 0.468),
    new T.Vector3(0.55, -0.032, 0.612),
    new T.Vector3(0.517, 0.027, 0.707),
  ])
  const divisions = 3,
    count = 10 * divisions,
    radial = 12
  const frames = path.computeFrenetFrames(count, false)
  const bands = [brick, fur, espresso, caramel, brick, caramel, espresso, fur, brick, milk]
  const radii = [0.07, 0.092, 0.107, 0.121, 0.133, 0.143, 0.146, 0.14, 0.128, 0.103, 0.001]
  for (let stripe = 0; stripe < bands.length; stripe++) {
    const positions: number[] = [],
      normals: number[] = [],
      indices: number[] = []
    for (let j = 0; j <= divisions; j++) {
      const k = stripe * divisions + j,
        point = path.getPointAt(k / count)
      const r = T.MathUtils.lerp(radii[stripe], radii[stripe + 1], j / divisions)
      for (let i = 0; i < radial; i++) {
        const a = (2 * Math.PI * i) / radial
        const n = frames.normals[k]
          .clone()
          .multiplyScalar(Math.cos(a))
          .addScaledVector(frames.binormals[k], Math.sin(a))
        positions.push(point.x + n.x * r, point.y + n.y * r, point.z + n.z * r)
        normals.push(n.x, n.y, n.z)
        const u = j * radial + i,
          v = j * radial + ((i + 1) % radial)
        if (j < divisions) indices.push(u, v, u + radial, v, v + radial, u + radial)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    g.setIndex(indices)
    p.add(g, bands[stripe], 0, 0, 0, 0, 0, 0, 0.005)
  }
  return {
    model: p.finish(root, 'Ringtail'),
    path,
    // Each separate paint band repeats its boundary ring.
    along(vertex: number) {
      const row = Math.floor(vertex / radial)
      return (row - Math.floor(row / (divisions + 1))) / count
    },
  }
}

function board(ink: Ink, deck: T.Group) {
  const p = new Part(ink)
  // Curved laminated kicktails narrow toward both ends.
  const rows = [
    [-0.486, 0.031, 0.155],
    [-0.474, 0.078, 0.148],
    [-0.442, 0.111, 0.133],
    [-0.4, 0.119, 0.115],
    [-0.327, 0.119, 0.09],
    [0.327, 0.119, 0.09],
    [0.4, 0.119, 0.115],
    [0.442, 0.111, 0.133],
    [0.474, 0.078, 0.148],
    [0.486, 0.031, 0.155],
  ]
  for (const [t, h, c] of [
    [-0.015, 0.016, fur],
    [0.001, 0.012, gold],
    [0.013, 0.009, dark],
  ] as const) {
    const v: number[] = [],
      indices: number[] = []
    for (const [j, [z, w, y]] of rows.entries()) {
      for (const [sx, dy] of [
        [-1, 0],
        [-1, h],
        [1, h],
        [1, 0],
      ])
        v.push(sx * w, y + t + dy, z)
      if (!j) continue
      for (let k = 0; k < 4; k++) {
        const u = (j - 1) * 4 + k,
          b = (j - 1) * 4 + ((k + 1) % 4)
        indices.push(u, u + 4, b, b, u + 4, b + 4)
      }
    }
    const last = v.length / 3 - 4
    indices.push(0, 1, 2, 0, 2, 3, last, last + 2, last + 1, last, last + 3, last + 2)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    p.add(g, c, 0, 0, 0, 0, 0, 0, 0)
  }
  p.oval(sea, 0, 0.073, 0, 0.107, 0.01, 0.19)
  p.oval(milk, 0, 0.067, 0, 0.084, 0.009, 0.098)
  for (const s of [-1, 1]) {
    p.box(teal, s * 0.032, 0.059, 0.02, 0.052, 0.01, 0.131, 0.005, 0, -s * 0.52)
    p.box(gold, 0, 0.113, s * 0.127, 0.215, 0.003, 0.021, 0, 0, 0.19)
    p.box('#7a7791', 0, 0.058, s * 0.248, 0.15, 0.037, 0.056, 0.012)
    p.box(black, 0, 0.043, s * 0.248, 0.211, 0.019, 0.026, 0.009)
    for (const x of [-1, 1]) {
      p.add(
        new T.CylinderGeometry(0.039, 0.039, 0.043, 14),
        milk,
        x * 0.103,
        0.039,
        s * 0.248,
        Math.PI / 2,
      )
      p.add(
        new T.CylinderGeometry(0.023, 0.023, 0.048, 14),
        fur,
        x * 0.103,
        0.039,
        s * 0.248,
        Math.PI / 2,
        0,
        0,
        0,
      )
      p.add(
        new T.CylinderGeometry(0.012, 0.012, 0.053, 10),
        black,
        x * 0.103,
        0.039,
        s * 0.248,
        Math.PI / 2,
        0,
        0,
        0,
      )
    }
  }
  p.finish(deck, 'Sunset deck')
}

function highTops(ink: Ink, foot: T.Group, side: number) {
  const p = new Part(ink)
  // Follow the same rounded last from outsole to ankle. Each row lifts the vamp
  // and pulls the toe back, keeping the tread flat on the deck and during a push.
  type Band = [height: number, width: number, toe: number, heel: number]
  function wrap(color: string, rows: Band[], outline = 0.002) {
    const v: number[] = [],
      index: number[] = []
    const sides = 16
    function bend(value: number) {
      return Math.sign(value) * Math.pow(Math.abs(value), 0.7)
    }
    for (const [j, [y, w, toe, heel]] of rows.entries()) {
      for (let i = 0; i < sides; i++) {
        const a = (i * 2 * Math.PI) / sides
        v.push(w * bend(Math.cos(a)), y, (heel - toe + (heel + toe) * bend(Math.sin(a))) / 2)
        const k = j * sides + i,
          next = j * sides + ((i + 1) % sides)
        if (j) index.push(k - sides, k, next, next, next - sides, k - sides)
      }
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    p.add(geometry, color, 0, 0, 0, 0, 0, 0, outline)
  }
  wrap(
    '#37212a',
    [
      [-0.0745, 0.001, 0.001, 0.001],
      [-0.0745, 0.081, 0.185, 0.12],
      [-0.068, 0.088, 0.19, 0.13],
    ],
    0,
  )
  wrap(milk, [
    [-0.068, 0.088, 0.19, 0.13],
    [-0.062, 0.091, 0.194, 0.131],
    [-0.039, 0.092, 0.195, 0.13],
    [-0.033, 0.089, 0.191, 0.129],
  ])
  wrap('#ce3624', [
    [-0.034, 0.088, 0.19, 0.127],
    [0.002, 0.089, 0.17, 0.124],
    [0.034, 0.086, 0.135, 0.116],
    [0.071, 0.081, 0.092, 0.109],
    [0.107, 0.079, 0.068, 0.114],
    [0.121, 0.067, 0.061, 0.108],
  ])
  p.dye((_x, y, z) => 1.03 - 0.56 * T.MathUtils.smoothstep(y + z * 0.35, -0.02, 0.11))
  wrap('#922a26', [
    [0.079, 0.084, 0.093, 0.11],
    [0.104, 0.088, 0.079, 0.122],
    [0.123, 0.076, 0.07, 0.115],
    [0.126, 0.062, 0.061, 0.103],
  ])
  p.oval(ivory, 0, -0.016, -0.157, 0.078, 0.028, 0.042, 0, 0, 0, 14, 0.002)
  p.oval('#a72f1d', 0, 0.052, -0.119, 0.066, 0.021, 0.085, 0, 0, -0.83, 12, 0.002)
  // Lace across the curved vamp. Alternate the tips to form overlapping crosses.
  for (let i = 0; i < 4; i++) {
    const d = i % 2 ? -1 : 1
    const row = Math.floor(i / 2)
    const y = 0.019 + row * 0.03,
      z = -0.156 + row * 0.029
    p.line(
      ivory,
      0.006,
      [-0.062 * d, y - 0.018, z + 0.01],
      [-0.031 * d, y + 0.006, z - 0.012],
      [0.035 * d, y + 0.023, z + 0.003],
      [0.063 * d, y + 0.014, z + 0.034],
    )
  }
  for (const s of [-1, 1]) {
    const x = s * 0.092
    p.line(
      milk,
      0.009,
      [x * 0.79, -0.033, -0.116],
      [x * 0.91, -0.005, -0.086],
      [x * 0.94, 0.021, -0.049],
      [x * 0.97, 0.004, -0.011],
      [x * 0.83, 0.045, 0.074],
    )
    p.line(
      '#953320',
      0.002,
      [x * 0.95, -0.052, -0.111],
      [x * 1.01, -0.052, -0.028],
      [x, -0.052, 0.046],
      [x * 0.8, -0.052, 0.105],
    )
    p.oval(gold, x * 0.93, 0.013, 0.051, 0.006, 0.011, 0.011, 0, 0, 0, 6)
  }
  const shoe = p.finish(foot, 'Hi tops', 0.38)
  shoe.rotation.y = side > 0 ? 0.26 : 0.36
  shoe.scale.z = 1.09
  shoe.position.x = side > 0 ? -0.018 : -0.02
  shoe.position.z = side > 0 ? -0.024 : -0.039
  return shoe
}

function parts(ink: Ink, root: T.Group, foot: T.Group, side: number) {
  const shoe = highTops(ink, foot, side)
  const p = new Part(ink)
  p.loft(blue, [
    [-0.21, 0.021],
    [-0.176, 0.111],
    [-0.105, 0.135],
    [-0.06, 0.142, 0.137, 0.005, 0.014],
    [-0.032, 0.13, 0.13, 0, -0.006],
    [-0.018, 0.135, 0.134, -0.004, 0.01],
    [0.067, 0.133],
    [0.106, 0.125],
    [0.152, 0.131],
    [0.192, 0.107],
    [0.209, 0.05],
  ])
  p.dye(
    (_x, y, z) =>
      1 -
      0.58 * T.MathUtils.smoothstep(-y, 0.04, 0.16) -
      0.27 * Math.max(0, 1 - Math.abs(y + 0.031 + z * 0.1) * 41),
  )
  p.loft('#151b29', [
    [0.097, 0.129],
    [0.103, 0.135],
    [0.123, 0.132],
    [0.136, 0.128],
  ])
  const thigh = p.finish(root, 'Cargo thigh', 0.55)
  // Fold the hem above the ankle, leaving room for the high-top collar and tongue.
  p.loft('#273554', [
    [-0.2, 0.077],
    [-0.16, 0.117],
    [-0.093, 0.122, 0.119, 0, 0.008],
    [-0.069, 0.116, 0.113, 0.003, -0.004],
    [-0.045, 0.119, 0.117, -0.003, 0.007],
    [-0.016, 0.114, 0.114, -0.003, 0.008],
    [0.008, 0.106, 0.102, 0, -0.004],
    [0.014, 0.094, 0.098, -0.005],
    [0.025, 0.084],
  ])
  p.dye(
    (_x, y, z) =>
      1.05 -
      0.5 * T.MathUtils.smoothstep(-y, 0.07, 0.15) -
      0.52 * Math.max(0, 1 - Math.abs(y + 0.067 + z * 0.11) * 38),
  )
  p.loft(blue, [
    [0.006, 0.102],
    [0.019, 0.107],
    [0.032, 0.101, 0.094, 0.005],
    [0.041, 0.084],
    [0.043, 0.062],
  ])
  p.loft('#a93221', [
    [0.016, 0.071],
    [0.075, 0.064],
    [0.096, 0.054],
    [0.136, 0.034],
  ])
  const shin = p.finish(root, 'Gathered cuff', 0.56)
  p.oval('#1e2a43', 0.016, 0, 0, 0.127, 0.121, 0.131, 0, 0, 0, 16, 0.003)
  p.oval('#151a28', -0.061, 0.005, 0, 0.057, 0.089, 0.112, 0, 0, 0, 16)
  // A shallow hard shell over the padded strap. Keep the label on the flat face.
  p.loft(
    '#293549',
    [
      [0.06, 0.079, 0.096],
      [0.077, 0.082, 0.103],
      [0.104, 0.077, 0.099],
      [0.121, 0.065, 0.084],
      [0.132, 0.048, 0.059],
      [0.135, 0.021, 0.027],
      [0.135, 0.0001, 0.0001],
    ],
    0,
    0.005,
    0,
    Math.PI / 2,
    0,
    0,
    0,
  )
  p.dye((_x, y) => 0.56 + 0.55 * T.MathUtils.smoothstep(y, -0.067, 0.07))
  p.box(gold, -0.139, 0.004, 0.004, 0.012, 0.024, 0.069, 0.005)
  const kneePad = p.finish(root, 'Knee', 0.09)
  p.loft(sea, [
    [-0.236, 0.024],
    [-0.218, 0.073],
    [-0.154, 0.122],
    [-0.094, 0.125, 0.127, 0, 0.008],
    [-0.055, 0.12, 0.118, 0.003, -0.004],
    [-0.038, 0.12, 0.117, -0.003, 0.006],
    [0.024, 0.119],
    [0.117, 0.121],
    [0.147, 0.119],
    [0.187, 0.108],
    [0.215, 0.073],
    [0.231, 0.026],
  ])
  p.dye(
    (_x, y, z) =>
      1.04 -
      0.6 * T.MathUtils.smoothstep(-y, 0.05, 0.21) -
      0.36 * Math.max(0, 1 - Math.abs(y + 0.057 + z * 0.15) * 27),
  )
  p.loft(
    ivory,
    [
      [0.014, 0.122],
      [0.033, 0.123],
    ],
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  )
  p.loft(
    milk,
    [
      [0.064, 0.123],
      [0.119, 0.124],
    ],
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  )
  const upper = p.finish(root, 'Raglan')
  p.loft(sea, [
    [-0.215, 0.065],
    [-0.163, 0.113],
    [-0.121, 0.114],
    [-0.046, 0.116, 0.112, -0.003, 0.005],
    [-0.016, 0.113, 0.112, 0.002, -0.004],
    [0.021, 0.116, 0.116, -0.002, 0.009],
    [0.044, 0.118, 0.119, 0, 0.006],
    [0.059, 0.117],
    [0.07, 0.105],
    [0.074, 0.093],
  ])
  p.dye((x, y) => 1 - 0.43 * Math.max(0, 1 - Math.abs(y + 0.018 - 0.15 * x) * 33))
  const cuff = new T.CylinderGeometry(0.097, 0.099, 0.066, 60, 1, true)
  const edge = cuff.getAttribute('position')
  for (let i = 0; i < edge.count; i++) {
    const r = (i % 61) % 3 ? 1 : 0.95
    edge.setXYZ(i, edge.getX(i) * r, edge.getY(i), edge.getZ(i) * r)
  }
  cuff.computeVertexNormals()
  p.add(cuff, '#00aaa5', 0, 0.102, 0, 0, 0, 0, 0.003)
  p.dye((_x, _y, _z, i) => ((i % 61) % 3 ? 1.04 : 0.34))
  for (const h of [0.075, 0.135])
    p.add(new T.CylinderGeometry(0.102, 0.102, 0.005, 20, 1, true), '#095065', 0, h, 0, 0, 0, 0, 0)
  const lower = p.finish(root, 'Sleeve')
  p.oval(espresso, 0, -0.004, 0, 0.099, 0.104, 0.095, 0, 0, 0, 14, 0.004)
  for (const j of [-1, 0, 1]) {
    p.oval(
      '#5d2320',
      -0.056 + j * j * 0.009,
      j * 0.041 - 0.008,
      0.034 * side,
      0.044,
      0.039,
      0.056,
      -0.26 * side,
      0,
      0,
      9,
    )
  }
  // The curled paw has a single continuous surface with slim finger creases.
  const crease = '#331722'
  for (const angle of [-0.24, 0.14]) {
    const grooves: [number, number, number][] = []
    for (const a of [-0.56, -0.13, 0.19, 0.48, 0.67]) {
      const u = angle - 0.28 * a + a * a * 0.48
      grooves.push([
        -0.099 * Math.cos(a) * Math.cos(u),
        -0.004 + 0.104 * Math.sin(u),
        side * 0.095 * Math.sin(a) * Math.cos(u),
      ])
    }
    p.line(crease, 0.0024, ...grooves)
  }
  p.oval('#622727', -0.079, -0.019, -0.021 * side, 0.041, 0.056, 0.041, -side * 0.73, 0, 0, 12, 0.003)
  const glove = p.finish(root, 'Paw')
  return { glove, kneePad, upper, lower, thigh, shin, shoe }
}

/** Optional original avatar. One material pair and one light ramp per rider. */
export function createPanda(root: T.Group, hips: T.Group, head: T.Group, deck: T.Group) {
  const ink = makeInk()
  head.position.set(0, 0.673, -0.034)
  head.scale.setScalar(1.045)
  const { eyes, face } = portrait(ink, head)
  const jersey = hoodie(ink, hips)
  board(ink, deck)
  const brush = plume(ink, root)
  const tail = brush.model
  const socket = new T.Vector3()
  return {
    jersey,
    brush,
    eyes,
    face,
    limb(foot: T.Group, side: number) {
      return parts(ink, root, foot, side)
    },
    pose({
      lean,
      motion: m,
      speed,
      airTime,
    }: Pick<ReturnType<typeof createSkateboard>['state'], 'lean' | 'motion' | 'speed' | 'airTime'>) {
      // Secondary motion follows the same immutable sample as the feet.
      head.rotation.y += 0.322
      head.rotation.x += 0.137
      head.rotation.z += 0.069 * m.spread
      eyes.scale.y = 1 - 0.9 * T.MathUtils.smoothstep(m.impact, 0.32, 0.87)
      tail.position.copy(hips.position).add(socket.set(0, 0.015, 0.117).applyQuaternion(hips.quaternion))
      // Fan the rings clear of the rear shoe while rolling. Trail behind the rider on takeoff.
      const fan = 0.65 * (1 - m.spread)
      tail.rotation.set(
        0.02 - 0.22 * m.spread + 0.11 * m.impact - 0.12 * m.weight - 0.14 * m.bend,
        fan -
          0.24 -
          0.48 * Math.min(1, speed * 0.12) -
          0.25 * lean +
          0.1 * Math.sin(8 * airTime) -
          0.057 * m.spread,
        -0.13 * lean - 0.09 * m.impact,
      )
    },
    dispose: ink.dispose,
  }
}
