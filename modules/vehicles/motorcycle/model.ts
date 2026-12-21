import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]

/** Renderer-neutral controller output. Angular values are in radians. */
export interface MotorcyclePose {
  position: T.Vector3
  rotation: T.Quaternion
  pitch: number
  roll: number
  steer: number
  frontSpin: number
  rearSpin: number
  speed: number
  tuck: number
  slip: number
}

const { PI, sin, cos } = Math
const black = '#0e1728',
  rubber = '#202739',
  tread = '#303548',
  graphite = '#314557',
  shade = '#435d72',
  light = '#91a5b4',
  metal = '#c4d9db',
  white = '#fffbdf',
  yellow = '#ffd543',
  gold = '#ee992a',
  coral = '#ff501d',
  aqua = '#25e4db',
  navy = '#064455',
  teal = '#008993'
const up = new T.Vector3(0, 1, 0)
const sides = [-1, 1] as const
// Bake paint, stickers and hardware into a single mesh per moving assembly.
class Batch {
  private parts: T.BufferGeometry[] = []
  add(c: string, shape: T.BufferGeometry, x: number, y: number, z: number) {
    const g = shape.index ? shape.toNonIndexed() : shape
    if (g !== shape) shape.dispose()
    g.deleteAttribute('uv')
    g.translate(x, y, z)
    const n = g.getAttribute('normal')
    const colors = new Float32Array(n.count * 3),
      tint = new T.Color(c)
    for (let i = 0; i < n.count; i++) {
      const gain = 0.91 + 0.09 * n.getY(i)
      colors[3 * i] = tint.r * gain
      colors[3 * i + 1] = tint.g * gain
      colors[3 * i + 2] = tint.b * gain
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    this.parts.push(g)
  }
  box(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)
    this.add(c, g.rotateX(rx).rotateY(ry).rotateZ(rz), x, y, z)
  }
  oval(c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.add(c, new T.SphereGeometry(1, 14, 9).scale(w, h, d), x, y, z)
  }
  rod(c: string, a: Point, b: Point, r: number, tip = r, sides = 10) {
    const v = new T.Vector3(...b).sub(new T.Vector3(...a))
    const g = new T.CylinderGeometry(tip, r, v.length(), sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, v.normalize()))
    this.add(c, g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
  }
  // Plate traced in side elevation, with coordinates [z,y].
  plate(c: string, x: number, w: number, points: [number, number][], r = 0) {
    const p = new T.Shape(points.map(([z, y]) => new T.Vector2(z, y)))
    const g = new T.ExtrudeGeometry(p, {
      depth: w - 2 * r,
      bevelEnabled: r > 0,
      bevelSize: r,
      bevelThickness: r,
      bevelSegments: 1,
    })
    this.add(c, g.rotateY(-PI / 2), x + w / 2 - r, 0, 0)
  }
  tube(c: string, r: number, pts: Point[]) {
    const path = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)))
    this.add(c, new T.TubeGeometry(path, pts.length * 3, r, 7), 0, 0, 0)
  }
  bake() {
    const g = mergeGeometries(this.parts)
    this.parts.forEach((part) => part.dispose())
    this.parts = []
    return g
  }
  mesh(parent: T.Object3D, material: T.Material, name: string) {
    const mesh = new T.Mesh(this.bake(), material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
}

const v3 = (...p: Point) => new T.Vector3(...p)
function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

// Axles are local X. The crown of the smooth tyre and the tread blocks stay
// within the same 350 mm contact radius as the simulator.
function wheel(parent: T.Object3D, material: T.Material, front: boolean, color: string) {
  const a = new Batch()
  const half = front ? 0.068 : 0.086
  function hoop(c: string, r: number, thickness: number, x = 0, width = thickness) {
    a.add(
      c,
      new T.TorusGeometry(r, thickness, 10, 40).scale(1, 1, width / thickness).rotateY(PI / 2),
      x,
      0,
      0,
    )
  }
  function disc(c: string, x: number, r: number, d: number) {
    a.rod(c, [x - d / 2, 0, 0], [x + d / 2, 0, 0], r, r, 32)
  }
  hoop(rubber, 0.286, 0.064, 0, half)
  hoop(black, 0.221, 0.013, 0, 0.046)
  for (const s of sides) {
    hoop(tread, 0.28, 0.005, s * half)
    hoop(graphite, 0.242, 0.006, s * half * 0.75)
    hoop(color, 0.229, 0.006, s * 0.041)
    hoop(metal, 0.215, 0.003, s * 0.035)
    for (let i = 0; i < 32; i++) {
      const angle = (i * PI) / 16
      const lug = new T.BoxGeometry(half * 0.64, 0.012, 0.038)
      lug
        .rotateY(0.27 * s)
        .rotateZ(-0.46 * s)
        .translate(half * 0.5 * s, 0.335, 0)
        .rotateX(angle)
      a.add(tread, lug, 0, 0, 0)
    }
    for (let i = 0; i < 12; i++) {
      const ang = (PI * i) / 6
      a.rod(
        shade,
        [0.032 * s, 0.042 * sin(ang), 0.042 * cos(ang)],
        [0, 0.22 * sin(ang + 0.29 * s), 0.22 * cos(ang + 0.29 * s)],
        0.007,
        0.005,
        6,
      )
      a.rod(
        light,
        [0.032 * s, 0.042 * sin(ang), 0.042 * cos(ang)],
        [0, 0.22 * sin(ang - 0.29 * s), 0.22 * cos(ang - 0.29 * s)],
        0.004,
        0.003,
        5,
      )
    }
  }
  disc(black, 0, 0.05, 0.175)
  const size = front ? 0.135 : 0.111
  hoop(metal, size, 0.019, 0.054, 0.004)
  hoop(light, size + 0.017, 0.004, 0.054)
  for (let i = 0; i < 12; i++) {
    const ang = (i * PI) / 6
    if (i % 2 === 0)
      a.rod(graphite, [0.054, 0, 0], [0.054, size * sin(ang), size * cos(ang)], 0.013, 0.017, 6)
    a.rod(
      rubber,
      [0.053, size * sin(ang), size * cos(ang)],
      [0.06, size * sin(ang), size * cos(ang)],
      0.007,
      0.007,
      6,
    )
  }
  if (!front) {
    disc(graphite, -0.107, 0.103, 0.013)
    disc(gold, -0.116, 0.095, 0.006)
    disc(graphite, -0.124, 0.067, 0.01)
    for (let i = 0; i < 8; i++) {
      const ang = (i * PI) / 4
      a.rod(
        metal,
        [-0.123, 0.053 * sin(ang), 0.053 * cos(ang)],
        [-0.132, 0.053 * sin(ang), 0.053 * cos(ang)],
        0.007,
        0.007,
        6,
      )
    }
  }
  for (const s of sides) {
    disc(color, 0.081 * s, 0.043, 0.015)
    disc(light, 0.095 * s, 0.026, 0.024)
  }
  return a.mesh(parent, material, front ? 'Front wheel' : 'Rear wheel')
}

function chassis(root: T.Group, mat: T.Material, color: string) {
  const a = new Batch()
  // V-twin, crankcase and radiator
  a.box(black, 0, 0.54, -0.021, 0.283, 0.29, 0.37, 0.051)
  a.box(graphite, 0, 0.59, -0.292, 0.314, 0.261, 0.08, 0.025, 0.39)
  for (let i = 0; i < 9; i++) {
    a.box(black, 0, 0.5 + i * 0.023, -0.375 + i * 0.008, 0.286, 0.014, 0.028, 0.005, 0.39)
  }
  for (const s of sides) {
    a.rod(rubber, [0, 0.57, 0], [0, 0.79, s * 0.12], 0.122, 0.121)
    for (let j = 0; j < 5; j++) {
      a.box(shade, 0, 0.58 + j * 0.034, s * (0.033 + j * 0.019), 0.276, 0.021, 0.154, 0.009, s * 0.462)
    }
    a.rod(graphite, [0.12 * s, 0.481, 0.012], [0.17 * s, 0.481, 0.012], 0.104, 0.097, 20)
    a.rod(shade, [0.17 * s, 0.481, 0.012], [0.181 * s, 0.481, 0.012], 0.079, 0.066, 16)
    a.rod(rubber, [0.179 * s, 0.481, 0.012], [0.185 * s, 0.481, 0.012], 0.044, 0.04, 16)
    a.box(color, 0.187 * s, 0.481, 0.012, 0.009, 0.012, 0.053, 0, -0.28)
    for (const side of [-1, 1])
      a.rod(
        light,
        [s * 0.17, 0.48 + side * 0.073, 0.012],
        [s * 0.182, 0.48 + side * 0.073, 0.012],
        0.009,
        0.009,
        6,
      )
    // Tubular frame rails and brushed alloy swingarms
    a.tube(color, 0.028, [
      [0.082 * s, 0.904, -0.413],
      [0.14 * s, 0.74, -0.286],
      [0.16 * s, 0.675, 0.118],
      [0.137 * s, 0.43, 0.219],
    ])
    a.rod(color, [0.155 * s, 0.676, 0.122], [0.136 * s, 0.855, 0.605], 0.02)
    a.rod(graphite, [0.135 * s, 0.44, 0.186], [0.121 * s, 0.35, 0.77], 0.041, 0.033, 8)
    a.plate(
      shade,
      0.124 * s,
      0.031,
      [
        [0.181, 0.423],
        [0.53, 0.351],
        [0.515, 0.424],
        [0.196, 0.491],
      ],
      0.005,
    )
    a.rod(light, [0.12 * s, 0.35, 0.77], [0.157 * s, 0.35, 0.77], 0.019, 0.019, 6)
    a.rod(black, [0.126 * s, 0.425, 0.174], [0.267 * s, 0.425, 0.174], 0.021)
    a.box(rubber, 0.213 * s, 0.43, 0.174, 0.097, 0.023, 0.051, 0.007)
  }
  a.plate(
    graphite,
    0,
    0.3,
    [
      [-0.28, 0.414],
      [-0.19, 0.31],
      [0.146, 0.31],
      [0.187, 0.369],
      [-0.15, 0.374],
    ],
    0.012,
  )
  for (let i = 0; i < 6; i++) a.box(light, 0, 0.308, -0.155 + 0.05 * i, 0.31, 0.011, 0.015)
  // Golden roller chain and rear spring
  for (const s of sides) {
    a.rod(gold, [-0.145, 0.444 + 0.047 * s, 0.18], [-0.117, 0.35 + 0.102 * s, 0.77], 0.009, 0.009, 6)
  }
  a.rod(metal, [0, 0.454, 0.368], [0, 0.794, 0.18], 0.038)
  for (let i = 0; i < 9; i++)
    a.rod(
      i % 2 === 0 ? yellow : gold,
      [0, 0.5 + 0.028 * i, 0.344 - 0.015 * i],
      [0, 0.515 + 0.028 * i, 0.336 - 0.015 * i],
      0.061,
    )
  a.tube(light, 0.034, [
    [0.07, 0.63, -0.161],
    [0.119, 0.475, -0.278],
    [0.158, 0.379, -0.233],
    [0.141, 0.36, 0.223],
    [0.129, 0.608, 0.419],
    [0.133, 0.701, 0.56],
  ])
  // Under-tail exhaust with a dark inset muzzle
  a.rod(black, [0.135, 0.668, 0.431], [0.157, 0.795, 0.817], 0.049, 0.095, 12)
  a.rod(shade, [0.137, 0.692, 0.503], [0.157, 0.792, 0.807], 0.078, 0.091, 12)
  for (const u of [0, 0.82, 1])
    a.rod(
      light,
      [0.137 + 0.019 * u, 0.693 + 0.101 * u, 0.504 + 0.307 * u],
      [0.138 + 0.019 * u, 0.699 + 0.101 * u, 0.522 + 0.307 * u],
      0.083 + 0.009 * u,
    )
  a.rod(black, [0.157, 0.796, 0.817], [0.16, 0.809, 0.855], 0.075, 0.048)
  a.rod('#040914', [0.16, 0.809, 0.854], [0.16, 0.81, 0.856], 0.036)
  // Tail cowl, seat and shark-fin tank shrouds
  a.plate(
    color,
    0,
    0.234,
    [
      [0.14, 0.801],
      [0.624, 0.807],
      [0.883, 0.88],
      [0.887, 0.914],
      [0.544, 0.899],
      [0.183, 0.878],
    ],
    0.012,
  )
  a.box(black, 0, 0.866, 0.851, 0.222, 0.055, 0.071, 0.016, -0.23)
  a.box('#fe2346', 0, 0.877, 0.887, 0.175, 0.03, 0.021, 0.009, -0.23)
  a.box('#ffa097', 0, 0.88, 0.898, 0.105, 0.01, 0.006)
  a.box(black, 0, 0.822, 0.879, 0.119, 0.109, 0.021, 0.005, -0.39)
  a.box(white, 0, 0.824, 0.893, 0.098, 0.067, 0.011, 0.004, -0.39)
  a.box(black, 0, 0.827, 0.902, 0.067, 0.019, 0.011, 0.003, -0.39)
  a.plate(
    black,
    0,
    0.251,
    [
      [-0.171, 0.851],
      [0.19, 0.816],
      [0.711, 0.866],
      [0.695, 0.919],
      [0.142, 0.903],
      [-0.184, 0.935],
    ],
    0.014,
  )
  a.plate(
    rubber,
    0,
    0.231,
    [
      [-0.149, 0.927],
      [0.211, 0.894],
      [0.638, 0.904],
      [0.622, 0.928],
      [0.182, 0.925],
      [-0.149, 0.955],
    ],
    0.012,
  )
  a.plate(
    color,
    0,
    0.32,
    [
      [-0.42, 0.867],
      [-0.299, 0.736],
      [-0.112, 0.738],
      [0.046, 0.889],
      [-0.151, 0.992],
      [-0.32, 0.979],
    ],
    0.032,
  )
  a.rod(black, [0, 1.002, -0.245], [0, 1.016, -0.245], 0.058)
  a.rod(metal, [0, 1.017, -0.245], [0, 1.022, -0.245], 0.045)
  for (const s of sides) {
    a.plate(
      color,
      0.17 * s,
      0.048,
      [
        [-0.426, 0.866],
        [-0.325, 0.623],
        [-0.161, 0.755],
        [0.076, 0.863],
        [-0.106, 0.891],
        [-0.278, 0.947],
      ],
      0.011,
    )
    a.plate(
      white,
      0.202 * s,
      0.011,
      [
        [-0.426, 0.858],
        [-0.322, 0.713],
        [-0.117, 0.835],
        [-0.266, 0.808],
        [-0.341, 0.862],
      ],
      0.003,
    )
    a.plate(black, 0.203 * s, 0.009, [
      [-0.356, 0.775],
      [-0.329, 0.733],
      [-0.143, 0.827],
      [-0.298, 0.793],
    ])
    a.plate(yellow, 0.203 * s, 0.009, [
      [-0.294, 0.908],
      [-0.158, 0.872],
      [-0.009, 0.874],
      [-0.128, 0.896],
    ])
    a.plate(
      color,
      0.134 * s,
      0.034,
      [
        [0.237, 0.87],
        [0.321, 0.731],
        [0.704, 0.888],
      ],
      0.006,
    )
    a.plate(
      white,
      0.156 * s,
      0.009,
      [
        [0.286, 0.856],
        [0.337, 0.762],
        [0.596, 0.868],
      ],
      0.002,
    )
    a.plate(black, 0.163 * s, 0.004, [
      [0.353, 0.784],
      [0.398, 0.798],
      [0.459, 0.853],
      [0.338, 0.849],
      [0.343, 0.829],
      [0.394, 0.831],
    ])
  }
  a.mesh(root, mat, 'Ember 7 • chassis')
}

// Struts, bar, guard, headlamp and saddle-shaped mudguard. The fork
// turns around its own inclined axis, without moving the front hub.
function cockpit(fork: T.Group, mat: T.Material, color: string) {
  const a = new Batch()
  for (const s of sides) {
    const x = 0.103 * s
    a.rod(light, [x, 0, 0], [x, 0.421, 0.182], 0.026)
    a.rod(black, [x, 0.292, 0.124], [x, 0.63, 0.275], 0.046)
    a.rod(gold, [x, 0.317, 0.137], [x, 0.624, 0.27], 0.046)
    a.rod(graphite, [x, 0, 0], [x, 0.244, 0.103], 0.041, 0.039)
    a.rod(color, [x, 0, -0.023], [x, 0.257, 0.084], 0.034, 0.042)
    a.rod(white, [x, 0.122, 0.021], [x, 0.216, 0.06], 0.036, 0.039)
    a.rod(metal, [x, 0, 0], [x + 0.04 * s, 0, 0], 0.025, 0.025, 6)
    a.rod(rubber, [x, 0.549, 0.236], [x, 0.678, 0.301], 0.036)
    a.rod(metal, [x, 0.646, 0.279], [x, 0.68, 0.293], 0.043)
    a.tube(graphite, 0.024, [
      [0, 0.674, 0.316],
      [0.145 * s, 0.685, 0.301],
      [0.236 * s, 0.757, 0.334],
      [0.397 * s, 0.75, 0.383],
    ])
    a.rod(black, [0.288 * s, 0.754, 0.351], [0.416 * s, 0.75, 0.39], 0.026)
    a.rod(color, [0.395 * s, 0.75, 0.385], [0.42 * s, 0.75, 0.392], 0.03)
    a.tube(color, 0.022, [
      [0.229 * s, 0.739, 0.325],
      [0.297 * s, 0.749, 0.276],
      [0.409 * s, 0.742, 0.307],
      [0.423 * s, 0.75, 0.384],
    ])
    a.box(color, 0.337 * s, 0.741, 0.28, 0.136, 0.082, 0.044, 0.016, -0.15, -s * 0.19)
    a.box(white, 0.337 * s, 0.753, 0.255, 0.088, 0.012, 0.007, 0.002, -0.14, -s * 0.19)
  }
  a.rod(black, [-0.131, 0.492, 0.21], [0.131, 0.492, 0.21], 0.052)
  a.rod(black, [-0.123, 0.632, 0.277], [0.123, 0.632, 0.277], 0.043)
  a.tube(black, 0.01, [
    [0.267, 0.749, 0.329],
    [0.178, 0.805, 0.175],
    [0.03, 0.76, 0.15],
    [-0.097, 0.57, 0.229],
    [-0.096, 0.092, 0.129],
  ])
  a.box(rubber, 0, 0.714, 0.337, 0.176, 0.086, 0.059, 0.018, 0.34)
  a.box(aqua, 0, 0.738, 0.366, 0.102, 0.035, 0.012, 0.005, 0.34)
  a.plate(
    color,
    0,
    0.174,
    [
      [-0.29, 0.45],
      [-0.268, 0.404],
      [-0.098, 0.403],
      [0.16, 0.384],
      [0.284, 0.344],
      [0.12, 0.44],
      [-0.085, 0.46],
    ],
    0.009,
  )
  a.box(white, 0, 0.465, -0.123, 0.049, 0.013, 0.292, 0.006, 0.032)
  a.box(color, 0, 0.561, 0.117, 0.313, 0.242, 0.075, 0.03, 0.319)
  a.box(white, 0, 0.613, 0.111, 0.267, 0.144, 0.061, 0.022, 0.319)
  a.box(black, 0, 0.652, 0.089, 0.106, 0.027, 0.018, 0.004, 0.319)
  a.box(black, 0.005, 0.608, 0.073, 0.03, 0.103, 0.015, 0.003, 0.319, 0, -0.46)
  a.box(black, 0, 0.505, 0.053, 0.232, 0.099, 0.053, 0.016, 0.319)
  a.box('#a4eff7', 0, 0.508, 0.026, 0.204, 0.066, 0.017, 0.011, 0.319)
  a.box('#ffffee', 0, 0.507, 0.015, 0.168, 0.04, 0.008, 0.003, 0.319)
  a.mesh(fork, mat, 'Steering and suspension')
}

// Rider coordinate origin is the pelvis. The tail is attached to the
// pelvis rather than the seat, so the hips can rise during an endo.
function panda(hips: T.Group, material: T.Material, color: string) {
  const a = new Batch(),
    jacket = group(hips),
    head = group(hips),
    tail = group(hips, 0, 0.067, 0.122)
  const fur = '#ca5227',
    chestnut = '#963221',
    biscuit = '#ffe6ac',
    flame = '#fd8237'
  a.oval(black, 0, 0.009, 0, 0.187, 0.108, 0.15)
  a.rod(graphite, [0, -0.026, 0], [0, 0.043, 0], 0.167, 0.158, 14)
  a.mesh(hips, material, 'Seat leathers')

  const curve = new T.CatmullRomCurve3([
    v3(0, 0, 0),
    v3(0.025, 0.081, 0.139),
    v3(0.055, 0.102, 0.375),
    v3(0.061, 0.109, 0.521),
    v3(0.042, 0.163, 0.699),
    v3(-0.025, 0.251, 0.795),
    v3(-0.093, 0.393, 0.792),
  ])
  const path = (t: number) => curve.getPoint(t)
  const bands = [fur, chestnut, flame, chestnut, flame, chestnut, flame, chestnut, flame, biscuit]
  // A continuous bent cone keeps adjacent fur bands flush as the tail curls.
  const tube = new T.TubeGeometry(curve, 40, 1, 12, false).toNonIndexed()
  const positions = tube.getAttribute('position'),
    tex = tube.getAttribute('uv')
  for (let i = 0; i < positions.count; i++) {
    const t = tex.getX(i)
    const p = curve.getPointAt(t)
    const v = new T.Vector3().fromBufferAttribute(positions, i).sub(p)
    v.multiplyScalar(0.066 + 0.054 * sin(PI * t)).add(p)
    positions.setXYZ(i, v.x, v.y, v.z)
  }
  for (let i = 0; i < bands.length; i++) {
    const g = new T.BufferGeometry()
    for (const name of ['position', 'normal']) {
      const array = tube.getAttribute(name).array
      const n = array.length / bands.length
      g.setAttribute(name, new T.BufferAttribute(array.slice(i * n, (i + 1) * n), 3))
    }
    a.add(bands[i], g, 0, 0, 0)
  }
  tube.dispose()
  a.oval(biscuit, ...path(1).toArray(), 0.067, 0.067, 0.067)
  a.mesh(tail, material, 'Striped tail')

  // Two-tone race jacket with race number.
  a.rod(navy, [0, 0, 0], [0, 0.33, 0], 0.129, 0.193, 14)
  a.oval(navy, 0, 0.321, 0, 0.205, 0.132, 0.168)
  a.rod(teal, [0, 0.048, 0], [0, 0.088, 0], 0.153, 0.156, 14)
  a.rod(color, [0, 0.078, 0], [0, 0.095, 0], 0.155, 0.156, 14)
  a.rod(black, [0, 0.392, 0], [0, 0.483, 0], 0.133, 0.107)
  a.rod(color, [0, 0.39, 0], [0, 0.421, 0], 0.157, 0.154, 14)
  a.box(white, 0, 0.247, 0.171, 0.204, 0.203, 0.05, 0.02, 0.12)
  a.box(teal, 0, 0.254, 0.193, 0.188, 0.186, 0.028, 0.013, 0.121)
  a.box(white, 0, 0.309, 0.218, 0.129, 0.034, 0.014, 0.007, 0.12)
  a.box(white, 0, 0.242, 0.207, 0.039, 0.145, 0.02, 0.007, 0.12, 0, -0.487)
  for (const s of sides) {
    a.oval(teal, 0.15 * s, 0.321, 0.012, 0.084, 0.102, 0.108)
    a.tube(aqua, 0.011, [
      [0.065 * s, 0.411, 0.085],
      [0.146 * s, 0.376, 0.123],
      [0.143 * s, 0.29, 0.105],
      [0.123 * s, 0.19, 0.106],
    ])
    a.rod(white, [0.044 * s, 0.145, -0.135], [0.066 * s, 0.33, -0.18], 0.009)
  }
  a.mesh(jacket, material, 'Team jacket')

  // Rust, ivory and chestnut markings frame a short dark muzzle.
  a.oval(fur, 0, 0, 0, 0.251, 0.215, 0.215)
  a.oval(biscuit, 0, -0.079, -0.103, 0.228, 0.134, 0.131)
  a.oval(white, 0, -0.099, -0.209, 0.099, 0.066, 0.068)
  a.oval(black, 0, -0.08, -0.27, 0.043, 0.028, 0.026)
  a.tube(chestnut, 0.007, [
    [-0.037, -0.123, -0.27],
    [0, -0.136, -0.268],
    [0.036, -0.124, -0.27],
  ])
  for (const s of sides) {
    a.oval(white, 0.169 * s, -0.069, -0.11, 0.107, 0.077, 0.096)
    a.rod(biscuit, [0.198 * s, -0.081, -0.083], [0.304 * s, -0.077, -0.064], 0.062, 0.003, 8)
    a.rod(white, [0.199 * s, -0.061, -0.106], [0.319 * s, -0.031, -0.087], 0.055, 0.002, 8)
    a.rod(rubber, [0.203 * s, -0.054, 0.008], [0.109 * s, -0.17, -0.059], 0.022)
  }
  // Hard-shell open face helmet, pivot bolts and crown stripes.
  a.oval(black, 0, 0.064, 0.036, 0.277, 0.217, 0.246)
  a.oval(color, 0, 0.083, 0.037, 0.274, 0.215, 0.247)
  a.oval(color, 0, 0.109, 0.04, 0.279, 0.19, 0.252)
  a.add(
    white,
    new T.TorusGeometry(0.237, 0.022, 6, 32, PI).scale(1, 0.83, 0.66).rotateY(PI / 2),
    0,
    0.107,
    0.036,
  )
  for (const s of sides) {
    a.add(
      white,
      new T.TorusGeometry(0.233, 0.014, 6, 32, PI).scale(1, 0.825, 0.64).rotateY(PI / 2),
      0.047 * s,
      0.106,
      0.036,
    )
    for (let stripe = 0; stripe < 2; stripe++) {
      a.box(
        stripe ? black : white,
        0.135 * s,
        0.102 + stripe * 0.035,
        0.259,
        0.101,
        0.017,
        0.015,
        0.006,
        0,
        0.52 * s,
        0.21 * s,
      )
    }
    // Triangular ears protrude through padded slots.
    a.oval(black, 0.191 * s, 0.204, 0.002, 0.111, 0.062, 0.112)
    a.add(
      biscuit,
      new T.SphereGeometry(1, 12, 9).scale(0.097, 0.125, 0.063).rotateZ(-s * 0.49),
      0.209 * s,
      0.255,
      -0.006,
    )
    a.add(
      chestnut,
      new T.SphereGeometry(1, 12, 9).scale(0.063, 0.087, 0.023).rotateZ(-s * 0.45),
      0.217 * s,
      0.26,
      -0.059,
    )
    a.add(
      fur,
      new T.SphereGeometry(1, 12, 9).scale(0.079, 0.099, 0.032).rotateZ(-s * 0.49),
      0.213 * s,
      0.263,
      0.035,
    )
    a.rod(black, [s * 0.197, 0.032, 0], [s * 0.281, 0.032, 0], 0.075, 0.065, 12)
    a.rod(gold, [s * 0.276, 0.032, 0], [s * 0.29, 0.032, 0], 0.05, 0.035, 12)
    a.rod(white, [s * 0.288, 0.032, 0], [s * 0.295, 0.032, 0], 0.017)
    // Goggle frames and clear glints
    a.tube(black, 0.036, [
      [s * 0.259, 0.025, 0.022],
      [s * 0.236, 0.022, -0.112],
      [s * 0.165, 0.019, -0.184],
    ])
    const lens = (c: string, r: number, h: number, d: number, z: number) =>
      a.add(c, new T.SphereGeometry(1, 16, 10).scale(r, h, d).rotateY(-s * 0.32), s * 0.101, 0.011, z)
    lens(black, 0.133, 0.098, 0.066, -0.179)
    lens(aqua, 0.124, 0.088, 0.063, -0.192)
    lens(navy, 0.112, 0.075, 0.058, -0.207)
    a.oval('#06111d', s * 0.095, 0.006, -0.255, 0.033, 0.046, 0.013)
    a.oval(white, s * 0.095 - 0.01, 0.027, -0.266, 0.012, 0.014, 0.007)
    a.add(
      '#9dffff',
      new T.SphereGeometry(1, 10, 6)
        .scale(0.037, 0.008, 0.009)
        .rotateZ(0.54)
        .rotateY(-s * 0.36),
      s * 0.14,
      0.041,
      -0.247,
    )
  }
  a.rod(black, [-0.046, 0.03, -0.222], [0.046, 0.03, -0.222], 0.019)
  a.add(
    black,
    new T.SphereGeometry(1, 22, 7).scale(0.274, 0.024, 0.187).rotateX(-0.09),
    0,
    0.126,
    -0.141,
  )
  a.add(
    color,
    new T.SphereGeometry(1, 22, 7).scale(0.277, 0.027, 0.194).rotateX(-0.09),
    0,
    0.141,
    -0.142,
  )
  a.box(white, 0, 0.164, -0.242, 0.045, 0.013, 0.14, 0.006, -0.079)
  a.mesh(head, material, 'Pip • red panda')
  return { jacket, head, tail }
}

type Armature = ReturnType<typeof panda>

// Cylindrical bones are transformed rather than rebuilt each tick. Project
// the preferred bend onto the plane perpendicular to the shoulder–grip line.
function joint(root: T.Group, mat: T.Material, arm: boolean, sign: number, color: string) {
  const a = new Batch(),
    length = arm ? 0.287 : 0.41
  const start = v3(0, 0, 0),
    bend = v3(0, 0, 0),
    end = v3(0, 0, 0),
    dir = v3(0, 0, 0)
  const pole = v3(sign * (arm ? 0.9 : 0.22), arm ? -0.61 : 0.01, arm ? 0.65 : -1)
  const point = (ht: number) => [0, length * ht, 0] as Point
  const r = arm ? 0.071 : 0.084
  a.rod(arm ? teal : black, point(0), point(1), r * 1.18, r)
  a.oval(arm ? teal : black, 0, 0, 0, r * 1.17, r * 1.16, r * 1.17)
  a.rod(arm ? white : graphite, point(0.32), point(0.55), r * 1.15, r * 1.12)
  a.rod(color, point(0.51), point(0.59), r * 1.15, r * 1.12)
  const upper = a.mesh(root, mat, arm ? 'Upper sleeve' : 'Thigh')
  a.rod(arm ? navy : rubber, point(0), point(1), r, r * 0.77)
  a.rod(arm ? teal : graphite, point(0.38), point(0.82), r * 0.98, r * 0.87)
  a.rod(arm ? color : white, point(0.67), point(0.74), r * 0.95, r * 0.91)
  a.oval(graphite, 0, 0, 0, r * 1.03, r * 1.04, r * 1.03)
  a.oval(arm ? teal : color, sign * r * 0.77, 0, 0, r * 0.43, r * 0.89, r * 0.75)
  const lower = a.mesh(root, mat, arm ? 'Gauntlet' : 'Boot shaft')
  const between = (mesh: T.Mesh, from: T.Vector3, to: T.Vector3) => {
    dir.copy(to).sub(from)
    mesh.position.copy(from)
    mesh.scale.y = dir.length() / length
    mesh.quaternion.setFromUnitVectors(up, dir.normalize())
  }
  return (hips: T.Group, jacket: Armature['jacket'], fork: T.Group, contact: T.Object3D) => {
    if (arm) {
      start
        .set(0.183 * sign, 0.316, 0)
        .applyQuaternion(jacket.quaternion)
        .add(hips.position)
      end.copy(contact.position).applyQuaternion(fork.quaternion).add(fork.position)
    } else {
      start.set(0.145 * sign, 0.016, 0.006).add(hips.position)
      end.copy(contact.position)
      end.y += 0.075
      end.z += 0.027
    }
    dir.copy(end).sub(start)
    const distance = dir.length()
    dir.normalize()
    const arc = Math.sqrt(Math.max(0.0006, length * length - distance * distance * 0.25))
    bend.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize().multiplyScalar(arc)
    bend.add(start).addScaledVector(dir, distance / 2)
    between(upper, start, bend)
    between(lower, bend, end)
  }
}

/** Optional Ember 7 reference rig. Scene owns lighting, camera and renderer.
 * Mounts are local Object3D attachments. Query world transforms after updating
 * the rig. The controller and the model have independent lifetimes. */
export function createModel(scene: T.Object3D, options: { color?: string } = {}) {
  const color = options.color ?? coral
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.08 })
  const root = group(scene)
  root.name = 'Ember 7'
  chassis(root, mat, color)
  const fork = group(root, 0, 0.35, -0.77),
    axis = v3(0, 0.7, 0.31).normalize()
  const rearWheel = wheel(root, mat, false, color),
    frontWheel = wheel(fork, mat, true, color)
  rearWheel.position.set(0, 0.35, 0.77)
  cockpit(fork, mat, color)
  const rider = group(root),
    seat = group(root, 0, 0.934, 0.19)
  const { jacket, head, tail } = panda(rider, mat, color)
  const mounts: Record<string, T.Object3D> = {
    frontWheel,
    rearWheel,
    seat,
    rider,
    fork,
    head,
    tail,
    grips: group(fork, 0, 0.75, 0.367),
  }
  const updateLinks = sides.map((sign) => {
    const side = sign < 0 ? 'left' : 'right'
    const a = new Batch()
    const grip = group(fork, sign * 0.35, 0.75, 0.367),
      peg = group(root, sign * 0.213, 0.441, 0.174)
    a.oval(rubber, 0, 0, 0, 0.058, 0.055, 0.067)
    a.box(color, 0, 0.037, -0.008, 0.084, 0.041, 0.085, 0.017)
    a.box(white, 0, 0.058, -0.002, 0.038, 0.005, 0.046, 0.002)
    const hand = a.mesh(grip, mat, side + ' glove')
    a.box(black, 0, 0.053, -0.033, 0.126, 0.096, 0.221, 0.028)
    a.box(light, 0, 0.017, -0.033, 0.127, 0.024, 0.224, 0.012)
    a.box(color, 0, 0.064, -0.099, 0.128, 0.052, 0.05, 0.01)
    a.box(graphite, 0, 0.087, 0.021, 0.138, 0.091, 0.138, 0.021)
    a.box(white, 0.07 * sign, 0.104, 0.019, 0.011, 0.021, 0.087, 0.005)
    const foot = a.mesh(peg, mat, side + ' boot')
    mounts[side + 'Grip'] = grip
    mounts[side + 'Hand'] = hand
    mounts[side + 'Foot'] = foot
    mounts[side + 'Peg'] = peg
    const arm = joint(root, mat, true, sign, color),
      leg = joint(root, mat, false, sign, color)
    return () => {
      arm(rider, jacket, fork, grip)
      leg(rider, jacket, fork, peg)
    }
  })
  let disposed = false
  function update(state: MotorcyclePose) {
    if (disposed) throw Error('Motorcycle model disposed')
    const { pitch, roll, steer, slip } = state
    root.position.copy(state.position)
    root.quaternion.copy(state.rotation)
    frontWheel.rotation.x = state.frontSpin
    rearWheel.rotation.x = state.rearSpin
    fork.quaternion.setFromAxisAngle(axis, steer)
    const tuck = T.MathUtils.clamp(state.tuck, 0, 1)
    const wheelie = T.MathUtils.clamp(pitch, 0, 1.2)
    const endo = T.MathUtils.clamp(-pitch, 0, 1.2)
    const lean = T.MathUtils.clamp(roll * 0.55 + slip * 0.16, -0.46, 0.46)
    const lift = wheelie * 0.045 + endo * 0.086
    rider.position.set(-0.057 * lean, 1.016 + lift, 0.192 - 0.031 * wheelie - 0.077 * endo)
    jacket.rotation.set(-0.335 - 0.322 * tuck - 0.244 * wheelie - 0.25 * endo, steer * 0.6, lean, 'YXZ')
    head.position.set(0, 0.612, 0).applyQuaternion(jacket.quaternion)
    head.rotation.set(
      -0.068 - 0.15 * tuck - 0.66 * pitch,
      0.69 * steer - 0.3 * slip,
      -0.33 * roll,
      'YXZ',
    )
    tail.rotation.set(
      -0.025 -
        0.054 * sin(state.rearSpin * 0.084) * Math.min(1, Math.abs(state.speed) / 4) -
        lift * 0.49,
      -0.5 * slip + 0.32 * roll,
      0,
    )
    for (const link of updateLinks) link()
  }
  update({
    position: v3(0, 0, 0),
    rotation: new T.Quaternion(),
    pitch: 0,
    roll: 0,
    steer: 0,
    frontSpin: 0,
    rearSpin: 0,
    speed: 0,
    tuck: 0,
    slip: 0,
  })
  return {
    root,
    mounts,
    update,
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      root.traverse((n) => {
        if (n instanceof T.Mesh && n.material === mat) n.geometry.dispose()
      })
      mat.dispose()
    },
  }
}
