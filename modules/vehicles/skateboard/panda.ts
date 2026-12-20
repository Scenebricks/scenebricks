import * as T from 'three'
import { Part, makeInk, type Ink } from './pandaGeometry'
import type { createSkateboard } from './index'

const rust = '#cc4219',
  caramel = '#ff8326',
  fur = '#f66118',
  brick = '#8d281c',
  espresso = '#481d25'
const milk = '#fff0bf',
  ivory = '#fff9df',
  black = '#1a1323',
  dark = '#112039',
  blue = '#263762'
const sea = '#00c4b7',
  teal = '#08738b',
  bright = '#4de7d5',
  peach = '#ff9865',
  gold = '#ffbe31'

function portrait(ink: Ink, head: T.Group) {
  const p = new Part(ink)
  // An asymmetric swept forelock over a broad, tapered cheek mask.
  p.oval(fur, 0, 0, 0, 0.302, 0.248, 0.257, 0, 0, 0, 32, 0.006)
  p.oval(rust, 0, -0.066, 0.045, 0.298, 0.183, 0.232, 0, 0, 0, 22)
  p.oval(milk, 0, -0.122, -0.055, 0.257, 0.116, 0.185, 0, 0, 0, 22)
  for (const s of [-1, 1]) {
    // Rounded triangular ears: pale rim, dark underfur, warm inner tuft.
    const a = -s * 0.38
    p.loft(
      espresso,
      [
        [-0.103, 0.083, 0.04],
        [-0.03, 0.117, 0.067],
        [0.071, 0.095, 0.05],
        [0.138, 0.046, 0.026],
        [0.15, 0.001, 0.001],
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
        [0.133, 0.036, 0.023],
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
    p.oval(peach, s * 0.24, 0.202, -0.071, 0.038, 0.054, 0.011, a)
    for (let i = 0; i < 3; i++) {
      p.oval(
        milk,
        s * (0.21 + i * 0.03),
        0.163 - i * 0.015,
        -0.072,
        0.015,
        0.052,
        0.013,
        -s * (0.27 + i * 0.18),
      )
    }
    // Cheek ruffs sweep outward. The outer tips read from the chase angle.
    p.oval(milk, s * 0.207, -0.073, -0.078, 0.126, 0.104, 0.132, s * 0.12, 0, 0, 16, 0.004)
    for (let i = 0; i < 3; i++) {
      p.loft(
        i === 0 ? caramel : milk,
        [
          [-0.08, 0.045, 0.045],
          [0, 0.057, 0.057],
          [0.089, 0.005, 0.005],
        ],
        s * (0.257 - i * 0.015),
        -0.032 - 0.048 * i,
        -0.035,
        -s * (1.42 + i * 0.24),
        0,
        0,
        0.003,
      )
    }
    p.oval(espresso, s * 0.133, -0.036, -0.207, 0.089, 0.113, 0.037, s * 0.43, -s * 0.45, 0, 20)
    p.oval(ivory, s * 0.131, 0.076, -0.215, 0.062, 0.025, 0.02, s * 0.18, -s * 0.47, 0, 16)
    p.oval(black, s * 0.122, -0.024, -0.235, 0.054, 0.068, 0.026, s * 0.05, -s * 0.38, 0, 18, 0.003)
    p.oval('#b45219', s * 0.119, -0.042, -0.249, 0.039, 0.043, 0.016, 0, -s * 0.38, 0, 16)
    p.oval(black, s * 0.116, -0.025, -0.256, 0.031, 0.046, 0.013, 0, -s * 0.38, 0, 16)
    p.oval('#ffffff', s * 0.104, 0.005, -0.271, 0.014, 0.017, 0.008)
    p.oval(milk, s * 0.131, -0.052, -0.268, 0.006, 0.006, 0.004)
    p.oval(peach, s * 0.212, -0.097, -0.207, 0.028, 0.012, 0.008, s * 0.12, -s * 0.55)
    p.oval(ivory, s * 0.051, -0.128, -0.232, 0.083, 0.069, 0.064, 0, 0, 0, 16)
    p.line(espresso, 0.005, [0, -0.14, -0.288], [s * 0.038, -0.158, -0.291], [s * 0.072, -0.145, -0.293])
  }
  p.oval(black, 0, -0.111, -0.294, 0.048, 0.03, 0.023, 0, 0, 0, 16)
  p.oval('#966054', -0.012, -0.099, -0.312, 0.016, 0.006, 0.004)
  for (let i = 0; i < 3; i++) {
    p.loft(
      i === 1 ? fur : caramel,
      [
        [-0.083, 0.055, 0.04],
        [0, 0.066, 0.064],
        [0.074, 0.044, 0.031],
        [0.136, 0.002, 0.001],
      ],
      -0.071 + i * 0.063,
      0.159,
      -0.095,
      -0.81 + i * 0.24,
      0,
      0.29,
      0.003,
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
    [0.061, 0.263, 0.201],
    [0.125, 0.262, 0.207],
    [0.239, 0.238, 0.192],
    [0.363, 0.246, 0.18],
    [0.419, 0.216, 0.165],
    [0.467, 0.12, 0.086],
  ])
  // Kangaroo pocket and hood with rolled trim and two drawcords.
  p.box(teal, 0, 0.145, -0.193, 0.31, 0.137, 0.038, 0.016)
  p.box(sea, 0, 0.154, -0.2, 0.291, 0.129, 0.034, 0.016)
  p.oval(teal, 0, 0.405, 0.088, 0.267, 0.109, 0.21, 0, 0, 0.18, 20, 0.005)
  p.oval(bright, 0, 0.434, 0.075, 0.268, 0.09, 0.212, 0, 0, 0.1, 20)
  p.oval(teal, 0, 0.466, 0.052, 0.22, 0.066, 0.201)
  for (const s of [-1, 1]) {
    p.line(
      milk,
      0.008,
      [s * 0.071, 0.421, -0.143],
      [s * 0.068, 0.342, -0.197],
      [s * 0.086, 0.251, -0.201],
    )
    p.oval(gold, s * 0.086, 0.251, -0.201, 0.014, 0.021, 0.014)
    p.line(teal, 0.009, [s * 0.151, 0.18, -0.209], [s * 0.13, 0.146, -0.217], [s * 0.11, 0.12, -0.219])
  }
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
    radial = 16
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

function highTops(ink: Ink, foot: T.Group) {
  const p = new Part(ink)
  p.box(black, 0, -0.065, 0, 0.17, 0.019, 0.329, 0.009)
  p.box(milk, 0, -0.047, 0, 0.174, 0.031, 0.33, 0.014, 0, 0, 0, 0.002)
  p.box(fur, 0, -0.018, -0.011, 0.165, 0.072, 0.303, 0.032, 0, 0, 0, 0.003)
  p.box(ivory, 0, -0.017, -0.109, 0.164, 0.057, 0.103, 0.028)
  p.box(rust, 0, 0.036, 0.062, 0.171, 0.136, 0.191, 0.047, 0, 0, 0, 0.003)
  p.box(dark, 0, 0.084, 0.059, 0.174, 0.048, 0.178, 0.023)
  p.box(gold, 0, 0.068, -0.031, 0.109, 0.079, 0.032, 0.014, 0, 0, -0.35)
  for (let i = 0; i < 3; i++)
    p.box(milk, 0, 0.023 + i * 0.017, -0.084 + i * 0.024, 0.119, 0.013, 0.014, 0.005, 0, (i - 1) * 0.16)
  for (const s of [-1, 1]) {
    p.box(milk, s * 0.084, 0.013, 0.012, 0.01, 0.026, 0.131, 0.004, 0, 0, -0.42)
    p.oval(gold, s * 0.085, 0.043, 0.083, 0.006, 0.024, 0.024)
    p.oval(teal, s * 0.09, 0.043, 0.083, 0.004, 0.014, 0.014)
  }
  p.finish(foot, 'Hi tops')
}

function parts(ink: Ink, root: T.Group, foot: T.Group, side: number) {
  highTops(ink, foot)
  const p = new Part(ink)
  p.loft(blue, [
    [-0.21, 0.021],
    [-0.176, 0.111],
    [-0.105, 0.135],
    [0.04, 0.134],
    [0.109, 0.122],
    [0.152, 0.131],
    [0.192, 0.107],
    [0.209, 0.05],
  ])
  p.loft(dark, [
    [0.106, 0.118],
    [0.118, 0.131],
    [0.139, 0.132],
    [0.153, 0.13],
  ])
  const thigh = p.finish(root, 'Cargo thigh')
  p.loft(dark, [
    [-0.2, 0.077],
    [-0.161, 0.114],
    [-0.082, 0.124],
    [0.044, 0.115],
    [0.085, 0.12],
    [0.108, 0.102],
    [0.131, 0.105],
    [0.15, 0.084],
    [0.18, 0.051],
  ])
  p.loft(blue, [
    [0.067, 0.112],
    [0.08, 0.121],
    [0.102, 0.116],
    [0.112, 0.101],
  ])
  p.loft(milk, [
    [0.116, 0.083],
    [0.193, 0.077],
  ])
  p.loft(
    fur,
    [
      [0.127, 0.085],
      [0.139, 0.084],
    ],
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  )
  const shin = p.finish(root, 'Gathered cuff')
  p.oval(blue, 0.02, 0, 0, 0.12, 0.118, 0.119, 0, 0, 0, 12, 0.004)
  p.oval(dark, -0.051, 0.006, 0, 0.065, 0.085, 0.101)
  p.box(gold, -0.113, 0.004, 0.004, 0.01, 0.023, 0.063, 0.004)
  const kneePad = p.finish(root, 'Knee')
  p.loft(sea, [
    [-0.236, 0.024],
    [-0.218, 0.073],
    [-0.152, 0.106],
    [-0.076, 0.114],
    [0.03, 0.11],
    [0.124, 0.119],
    [0.18, 0.11],
    [0.22, 0.076],
    [0.231, 0.026],
  ])
  p.loft(
    bright,
    [
      [0.046, 0.112],
      [0.089, 0.117],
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
      [0.089, 0.117],
      [0.114, 0.119],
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
    [-0.151, 0.108],
    [-0.086, 0.103],
    [-0.031, 0.112],
    [0.002, 0.108],
    [0.056, 0.111],
    [0.111, 0.081],
    [0.134, 0.058],
  ])
  p.loft(teal, [
    [0.083, 0.081],
    [0.096, 0.093],
    [0.156, 0.079],
    [0.166, 0.064],
  ])
  p.loft(
    gold,
    [
      [0.111, 0.09],
      [0.134, 0.087],
    ],
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  )
  const lower = p.finish(root, 'Sleeve')
  p.oval(espresso, 0, 0, 0, 0.075, 0.093, 0.081, 0, 0, 0, 14, 0.005)
  p.oval(espresso, -0.052, 0.017, -0.043 * side, 0.045, 0.061, 0.042, -side * 0.28, 0, 0, 12, 0.002)
  for (let i = 0; i < 3; i++) p.oval(black, -0.022, -0.057, (i - 1) * 0.039, 0.046, 0.036, 0.024)
  const glove = p.finish(root, 'Paw')
  return { glove, kneePad, upper, lower, thigh, shin }
}

/** Optional original avatar. One material pair and one light ramp per rider. */
export function createPanda(root: T.Group, hips: T.Group, head: T.Group, deck: T.Group) {
  const ink = makeInk()
  head.position.set(0, 0.662, -0.034)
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
      head.rotation.y += 0.145
      head.rotation.z -= 0.058 * m.spread
      tail.position.copy(hips.position).add(socket.set(0, 0.015, 0.117).applyQuaternion(hips.quaternion))
      // Fan the rings clear of the rear shoe while rolling. Trail behind the rider on takeoff.
      const fan = 0.65 * (1 - m.spread)
      tail.rotation.set(
        0.02 - 0.22 * m.spread + 0.11 * m.impact - 0.12 * m.weight - 0.14 * m.bend,
        fan - 0.24 - 0.48 * Math.min(1, speed * 0.12) - 0.25 * lean + 0.1 * Math.sin(8 * airTime),
        -0.13 * lean - 0.09 * m.impact,
      )
    },
    dispose: ink.dispose,
  }
}
