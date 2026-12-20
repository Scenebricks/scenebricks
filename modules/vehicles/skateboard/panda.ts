import * as T from 'three'
import { Part, makeInk, type Ink } from './pandaGeometry'
import type { createSkateboard } from './index'

const rust = '#c44725',
  caramel = '#ff8f30',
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
  peach = '#ff906a',
  gold = '#ffbe31'

function portrait(ink: Ink, head: T.Group) {
  const p = new Part(ink)
  // An asymmetric swept forelock over a broad, tapered cheek mask.
  p.oval(fur, 0, 0, 0, 0.302, 0.248, 0.257, 0, 0, 0, 32, 0.006)
  p.oval(rust, 0, -0.066, 0.045, 0.298, 0.183, 0.232, 0, 0, 0, 18)
  p.oval(milk, 0, -0.122, -0.055, 0.265, 0.116, 0.195, 0, 0, 0, 18)
  for (const s of [-1, 1]) {
    // Rounded triangular ears: pale rim, dark underfur, warm inner tuft.
    const a = -s * 0.25
    p.loft(
      espresso,
      [
        [-0.122, 0.094, 0.052],
        [-0.03, 0.126, 0.071],
        [0.071, 0.095, 0.05],
        [0.104, 0.078, 0.042],
        [0.128, 0.054, 0.035],
        [0.142, 0.032, 0.022],
        [0.148, 0.001, 0.001],
      ],
      s * 0.224,
      0.171,
      0.018,
      a,
      0,
      0,
      0.006,
    )
    p.loft(
      milk,
      [
        [-0.078, 0.056, 0.046],
        [-0.019, 0.109, 0.048],
        [0.066, 0.085, 0.035],
        [0.105, 0.061, 0.032],
        [0.131, 0.035, 0.023],
        [0.143, 0.002, 0.001],
      ],
      s * 0.224,
      0.17,
      -0.015,
      a,
    )
    p.loft(
      espresso,
      [
        [-0.063, 0.037, 0.026],
        [-0.015, 0.083, 0.028],
        [0.053, 0.06, 0.028],
        [0.113, 0.005, 0.004],
      ],
      s * 0.226,
      0.17,
      -0.047,
      a,
      0,
      0,
      0,
    )
    p.oval('#cb5434', s * 0.24, 0.202, -0.071, 0.046, 0.06, 0.016, a)
    for (let i = 0; i < 3; i++) {
      p.oval(
        milk,
        s * (0.21 + i * 0.03),
        0.163 - i * 0.015,
        -0.072,
        0.017,
        0.052,
        0.013,
        -s * (0.27 + i * 0.18),
      )
    }
    // Cheek ruffs sweep outward. The outer tips read from the chase angle.
    p.oval(milk, s * 0.189, -0.103, -0.099, 0.126, 0.086, 0.125, s * 0.33, 0, 0, 20)
    for (let i = 0; i < 3; i++) {
      const tip = -s * (1.42 + i * 0.215)
      p.loft(
        i === 0 ? fur : rust,
        [
          [-0.09, 0.057, 0.061],
          [0, 0.064, 0.069],
          [0.067, 0.032, 0.041, -0.017],
          [0.093, 0.021, 0.023, -0.012],
          [0.122, 0.002, 0.002, 0.008],
        ],
        s * (0.24 - i * 0.009),
        -0.031 - 0.037 * i,
        0.014,
        tip,
        0,
        0,
        0.003,
      )
      p.loft(
        milk,
        [
          [-0.041, 0.04, 0.044],
          [0, 0.047, 0.047],
          [0.107, 0.001, 0.001],
        ],
        s * (0.23 - i * 0.009),
        -0.053 - 0.035 * i,
        -0.142,
        tip,
        -s * 0.57,
        0,
        0.0015,
      )
    }
    p.oval('#572021', s * 0.122, -0.047, -0.211, 0.087, 0.102, 0.038, s * 0.43, -s * 0.45, 0, 20)
    p.oval(ivory, s * 0.122, 0.05, -0.23, 0.064, 0.03, 0.02, s * 0.25, -s * 0.47, 0, 16, 0.002)
    p.oval(black, s * 0.112, -0.046, -0.244, 0.055, 0.071, 0.028, s * 0.05, -s * 0.38, 0, 18, 0.003)
    p.oval('#da701f', s * 0.11, -0.059, -0.256, 0.046, 0.051, 0.019, 0, -s * 0.38, 0, 16)
    p.oval('#250f18', s * 0.108, -0.036, -0.266, 0.038, 0.049, 0.016, 0, -s * 0.38, 0, 16)
    p.oval('#ffffff', s * 0.099, -0.023, -0.283, 0.015, 0.018, 0.008)
    p.oval(gold, s * 0.119, -0.085, -0.271, 0.008, 0.007, 0.005)
    for (let j = -1; j < 2; j++)
      p.oval(
        j === 0 ? '#ff8164' : peach,
        s * (0.193 + j * 0.019),
        -0.105 + j * 0.002,
        -0.226 + j * 0.003,
        0.012,
        0.019,
        0.003,
        0.87,
        -s * 0.28,
        0,
        8,
      )
    p.line(
      espresso,
      0.0038,
      [0, -0.132, -0.312],
      [s * 0.045, -0.145, -0.311],
      [s * 0.066, -0.13, -0.305],
    )
  }
  p.oval(ivory, 0, -0.143, -0.227, 0.158, 0.079, 0.082, 0, 0, 0, 22)
  p.loft(
    '#4c151f',
    [
      [-0.052, 0.004, 0.001],
      [-0.044, 0.023, 0.004],
      [-0.025, 0.036, 0.005],
      [0, 0.043, 0.003],
    ],
    0,
    -0.136,
    -0.313,
    0,
    0,
    -0.19,
    0,
  )
  p.oval('#ff8063', 0, -0.173, -0.314, 0.026, 0.012, 0.003, 0.08, 0, -0.25)
  p.oval(black, 0, -0.111, -0.304, 0.037, 0.024, 0.019, 0, 0, 0, 16)
  p.oval('#bc8a7b', -0.004, -0.102, -0.32, 0.014, 0.005, 0.004)
  for (const [x, y, z, roll] of [
    [-0.021, 0.185, -0.102, -0.52],
    [0.019, 0.195, -0.14, -1.53],
    [0.031, 0.173, -0.154, -2.01],
  ]) {
    p.loft(
      fur,
      [
        [-0.043, 0.028, 0.013],
        [0, 0.036, 0.026],
        [0.032, 0.031, 0.022, -0.015],
        [0.055, 0.019, 0.017, -0.025],
        [0.081, 0.001, 0.001, -0.021],
      ],
      x,
      y,
      z,
      roll,
      0,
      -0.09,
      0.002,
    )
  }
  p.finish(head, 'Red panda')
}

function hoodie(ink: Ink, hips: T.Group) {
  const p = new Part(ink)
  p.oval(dark, 0, 0, 0, 0.22, 0.124, 0.17, 0, 0, 0, 14, 0.005)
  p.loft(
    teal,
    [
      [0.01, 0.211, 0.166],
      [0.012, 0.237, 0.183],
      [0.065, 0.242, 0.188],
    ],
    0,
    0,
    0,
  )
  p.loft(sea, [
    [0.034, 0.206, 0.161],
    [0.066, 0.251, 0.196],
    [0.082, 0.288, 0.208, -0.007],
    [0.113, 0.277, 0.193, 0.009],
    [0.135, 0.272, 0.205],
    [0.239, 0.238, 0.192],
    [0.282, 0.249, 0.19, 0.007],
    [0.363, 0.256, 0.18],
    [0.419, 0.216, 0.165],
    [0.467, 0.12, 0.086],
  ])
  for (let i = 0; i < 46; i++) {
    const angle = (i * 2 * Math.PI) / 46
    p.add(
      new T.CylinderGeometry(0.003, 0.003, 0.048, 4, 1, true),
      '#0f5464',
      0.239 * Math.cos(angle),
      0.038,
      0.186 * Math.sin(angle),
      0,
      0,
      0,
      0,
    )
  }
  // Kangaroo pocket and hood with rolled trim and two drawcords.
  p.box(teal, 0, 0.145, -0.193, 0.31, 0.137, 0.038, 0.016)
  p.box(sea, 0, 0.154, -0.2, 0.291, 0.129, 0.034, 0.016)
  p.oval(teal, 0, 0.405, 0.088, 0.267, 0.109, 0.21, 0, 0, 0.18, 20, 0.005)
  p.oval(bright, 0, 0.434, 0.075, 0.268, 0.09, 0.212, 0, 0, 0.1, 20)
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
      '#006066',
      0.004,
      [s * 0.155, 0.102, -0.205],
      [s * 0.131, 0.135, -0.221],
      [s * 0.105, 0.209, -0.219],
      [0, 0.216, -0.216],
    )
    p.line('#009e99', 0.031, [s * 0.19, 0.436, -0.101], [s * 0.093, 0.407, -0.146], [0, 0.375, -0.168])
    p.oval(teal, s * 0.062, 0.394, -0.174, 0.021, 0.02, 0.009, 0, 0, 0, 8)
    p.oval(milk, s * 0.077, 0.259, -0.234, 0.007, 0.009, 0.004, 0, 0, 0, 8)
  }
  // Chest patch follows the curved jersey. Warm border, sun, surf and crest.
  p.oval(milk, -0.151, 0.297, -0.163, 0.066, 0.056, 0.012, 0, 0.54, 0, 16, 0.003)
  p.oval('#ff9b27', -0.154, 0.298, -0.167, 0.058, 0.048, 0.013, 0, 0.54, 0, 16)
  p.line(milk, 0.0025, [-0.132, 0.322, -0.196], [-0.161, 0.322, -0.179], [-0.188, 0.322, -0.161])
  p.line('#21c7c4', 0.005, [-0.138, 0.274, -0.197], [-0.164, 0.285, -0.184], [-0.184, 0.274, -0.169])
  p.oval(teal, -0.157, 0.281, -0.171, 0.054, 0.028, 0.011, 0, 0.54)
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
  p.finish(hips, 'Breaker hoodie')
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
  const count = 40,
    radial = 12
  const frames = path.computeFrenetFrames(count, false)
  const bands = [brick, fur, espresso, caramel, brick, caramel, espresso, fur, brick, milk]
  const radii = [0.07, 0.092, 0.107, 0.121, 0.133, 0.143, 0.146, 0.14, 0.128, 0.103, 0.001]
  for (let stripe = 0; stripe < bands.length; stripe++) {
    const positions: number[] = [],
      normals: number[] = [],
      indices: number[] = []
    for (let j = 0; j <= 4; j++) {
      const k = stripe * 4 + j,
        point = path.getPointAt(k / count)
      const r = T.MathUtils.lerp(radii[stripe], radii[stripe + 1], j / 4)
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
        if (j < 4) indices.push(u, v, u + radial, v, v + radial, u + radial)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    g.setIndex(indices)
    p.add(g, bands[stripe], 0, 0, 0, 0, 0, 0, 0.005)
  }
  return p.finish(root, 'Ringtail')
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
      [-0.064, 0.088, 0.19, 0.13],
    ],
    0,
  )
  wrap(milk, [
    [-0.065, 0.088, 0.19, 0.13],
    [-0.059, 0.091, 0.194, 0.131],
    [-0.029, 0.092, 0.195, 0.13],
    [-0.023, 0.089, 0.191, 0.129],
  ])
  wrap('#ce3624', [
    [-0.025, 0.088, 0.19, 0.127],
    [0.025, 0.089, 0.163, 0.124],
    [0.075, 0.086, 0.12, 0.11],
    [0.108, 0.083, 0.083, 0.1],
    [0.12, 0.061, 0.067, 0.087],
  ])
  wrap('#922a26', [
    [0.086, 0.086, 0.104, 0.104],
    [0.115, 0.087, 0.093, 0.106],
    [0.126, 0.07, 0.077, 0.096],
  ])
  p.oval(ivory, 0, -0.003, -0.146, 0.08, 0.04, 0.049, 0, 0, 0, 16, 0.002)
  p.box('#ab231c', 0, 0.081, -0.116, 0.108, 0.027, 0.145, 0.013, 0, 0, -0.93)
  for (let i = 0; i < 4; i++) {
    const d = i % 2 ? -1 : 1
    const y = 0.041 + i * 0.021,
      z = -0.157 + i * 0.014
    p.line(
      ivory,
      0.007,
      [-0.062 * d, y - 0.004, z + 0.013],
      [0, y + 0.008, z - 0.005],
      [0.062 * d, y + 0.014, z + 0.024],
    )
  }
  for (const s of [-1, 1]) {
    const x = s * 0.089
    p.line(milk, 0.01, [x, 0.01, -0.08], [x, 0.053, -0.037], [x, 0.029, 0.014], [x, 0.049, 0.078])
    p.oval(gold, x, 0.019, 0.055, 0.005, 0.011, 0.011, 0, 0, 0, 8)
  }
  const shoe = p.finish(foot, 'Hi tops')
  shoe.rotation.y = side > 0 ? 0.39 : 0.09
  shoe.position.x = side > 0 ? -0.05 : 0.043
  shoe.position.z = side > 0 ? -0.024 : 0.031
}

function parts(ink: Ink, root: T.Group, foot: T.Group, side: number) {
  highTops(ink, foot, side)
  const p = new Part(ink)
  p.loft(blue, [
    [-0.21, 0.021],
    [-0.176, 0.111],
    [-0.105, 0.135],
    [-0.06, 0.142, 0.137, 0.005],
    [-0.032, 0.13],
    [-0.018, 0.135, 0.134, -0.004],
    [0.067, 0.131],
    [0.106, 0.119],
    [0.152, 0.131],
    [0.192, 0.107],
    [0.209, 0.05],
  ])
  p.loft('#151b29', [
    [0.073, 0.129],
    [0.079, 0.133],
    [0.107, 0.125],
    [0.114, 0.122],
  ])
  const thigh = p.finish(root, 'Cargo thigh')
  // Fold the hem above the ankle, leaving room for the high-top collar and tongue.
  p.loft('#273554', [
    [-0.2, 0.077],
    [-0.16, 0.117],
    [-0.093, 0.123],
    [-0.069, 0.116, 0.108, 0.009],
    [-0.045, 0.119, 0.119, -0.007],
    [0.008, 0.106],
    [0.014, 0.094, 0.098, -0.005],
    [0.025, 0.084],
  ])
  p.loft(blue, [
    [0.004, 0.102],
    [0.016, 0.104],
    [0.027, 0.1, 0.094, 0.005],
    [0.034, 0.083],
    [0.038, 0.059],
  ])
  p.loft('#a93221', [
    [0.016, 0.074],
    [0.093, 0.073],
    [0.114, 0.064],
    [0.151, 0.052],
  ])
  const shin = p.finish(root, 'Gathered cuff')
  p.oval('#1e2a43', 0.02, 0, 0, 0.12, 0.119, 0.122, 0, 0, 0, 12, 0.004)
  p.oval('#121622', -0.051, 0.006, 0, 0.071, 0.098, 0.112, 0, 0, 0, 12, 0.004)
  p.oval('#232c39', -0.066, 0.007, 0, 0.062, 0.088, 0.101)
  p.box(gold, -0.127, 0.004, 0.004, 0.012, 0.023, 0.063, 0.005)
  const kneePad = p.finish(root, 'Knee')
  p.loft(sea, [
    [-0.236, 0.024],
    [-0.218, 0.073],
    [-0.152, 0.119],
    [-0.094, 0.125],
    [-0.055, 0.109, 0.109, 0.006],
    [-0.038, 0.116, 0.117, -0.003],
    [0.024, 0.119],
    [0.117, 0.121],
    [0.162, 0.115],
    [0.22, 0.076],
    [0.231, 0.026],
  ])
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
    [-0.151, 0.111],
    [-0.101, 0.109],
    [-0.058, 0.116, 0.11, -0.008],
    [-0.035, 0.103, 0.106, 0.005],
    [0.005, 0.114],
    [0.037, 0.113],
    [0.057, 0.085],
  ])
  p.loft(teal, [
    [0.037, 0.083],
    [0.051, 0.094],
    [0.141, 0.09],
    [0.154, 0.073],
  ])
  // Raised ribbing rotates with the forearm and makes the wrist break visible.
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 9
    p.add(
      new T.CylinderGeometry(0.004, 0.005, 0.083, 5, 1, true),
      sea,
      0.09 * Math.cos(a),
      0.095,
      0.09 * Math.sin(a),
      0,
      0,
      0,
      0,
    )
  }
  const lower = p.finish(root, 'Sleeve')
  p.oval(espresso, 0, 0, 0, 0.09, 0.108, 0.095, 0, 0, 0, 18, 0.004)
  for (let i = -1; i <= 1; i++) {
    const y = i * 0.041
    p.oval(
      '#602525',
      -0.041 + i * i * 0.008,
      y - 0.009,
      0.033 * side,
      0.052,
      0.041,
      0.057,
      -0.45 * side,
      0,
      0,
      10,
      0.0025,
    )
  }
  p.oval(espresso, -0.069, -0.011, -0.033 * side, 0.041, 0.058, 0.044, -side * 0.42, 0, 0, 12, 0.003)
  const glove = p.finish(root, 'Paw')
  return { glove, kneePad, upper, lower, thigh, shin }
}

/** Optional original avatar. One material pair and one light ramp per rider. */
export function createPanda(root: T.Group, hips: T.Group, head: T.Group, deck: T.Group) {
  const ink = makeInk()
  head.position.set(0, 0.665, -0.034)
  head.scale.setScalar(1.045)
  portrait(ink, head)
  hoodie(ink, hips)
  board(ink, deck)
  const tail = plume(ink, root)
  const socket = new T.Vector3()
  return {
    limb(foot: T.Group, side: number) {
      return parts(ink, root, foot, side)
    },
    pose({ lean, motion: m, speed, airTime }: ReturnType<typeof createSkateboard>['state']) {
      // Secondary motion follows the same immutable sample as the feet.
      head.rotation.y += 0.298
      head.rotation.x += 0.116
      head.rotation.z += 0.069 * m.spread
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
