import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { portrait } from '../../../vehicles/skateboard/pandaFace'
import { makeInk } from '../../../vehicles/skateboard/pandaGeometry'

type Point = [number, number, number]
type Pose = {
  position: T.Vector3
  heading: number
  steerAngle: number
  wheelTravel: number
  height: number
  tilt: number
  spread: number
  reach: number
}

const { PI, sin, cos } = Math
const lemon = '#ffe058',
  amber = '#ffb10a',
  orange = '#eb6912',
  cream = '#fff4d7'
const black = '#101929',
  graphite = '#253548',
  blue = '#394f63',
  edge = '#748da0',
  chrome = '#c5d5d7',
  rubber = '#142131',
  deep = '#081120'
const up = new T.Vector3(0, 1, 0)
const sides = [-1, 1] as const

// Bake the machine by moving assembly. Small items like studs, louvres, hose
// fittings, stencils and tyre blocks share the draw of their parent panel.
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
  mesh(parent: T.Object3D, material: T.Material, name: string) {
    const mesh = new T.Mesh(mergeGeometries(this.parts), material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    this.parts.forEach((g) => g.dispose())
    this.parts = []
    return mesh
  }
}

// Four-piece solid tyre, pressed rim, recessed hub and directional tread.
function wheel(root: T.Group, material: T.Material, side: number, front: boolean) {
  const pivot = new T.Group()
  const r = front ? 0.36 : 0.31
  const half = front ? 0.114 : 0.095
  pivot.position.set(side * (front ? 0.53 : 0.448), r, front ? 0 : 1.54)
  root.add(pivot)
  const a = new Batch()
  const drum = (c: string, radius: number, width: number, offset = 0, tip = radius) =>
    a.rod(c, [side * (offset - width / 2), 0, 0], [side * (offset + width / 2), 0, 0], radius, tip, 28)
  drum(deep, r - 0.014, half * 1.38)
  for (const band of sides) {
    drum(rubber, r - 0.027, half * 0.52, band * half * 0.73, r - 0.052)
    drum(black, r * 0.78, 0.018, band * (half - 0.004))
    for (let j = 0; j < 22; j++) {
      const ang = ((j + 0.16 * band) * PI) / 11
      a.box(
        rubber,
        band * half * 0.42,
        cos(ang) * (r - 0.026),
        sin(ang) * (r - 0.026),
        half * 0.86,
        0.052,
        r * 0.22,
        0,
        ang,
        0,
        0,
      )
    }
  }
  drum(blue, r * 0.6, 0.024, half)
  drum(chrome, r * 0.536, 0.02, half + 0.011)
  drum(graphite, r * 0.472, 0.012, half + 0.02)
  drum(edge, r * 0.31, 0.018, half + 0.024)
  drum(amber, r * 0.195, 0.024, half + 0.026)
  for (let j = 0; j < 6; j++) {
    const ang = (j * PI) / 3
    const y = 0.389 * r * cos(ang),
      z = 0.389 * r * sin(ang)
    a.rod(cream, [side * (half + 0.02), y, z], [side * (half + 0.04), y, z], 0.013, 0.013, 6)
  }
  const hub = a.mesh(pivot, material, front ? 'Drive tyre' : 'Steer tyre')
  return (s: Pose) => {
    pivot.rotation.y = front ? 0 : s.steerAngle
    hub.rotation.x = -s.wheelTravel / r
  }
}

function bodywork(root: T.Group, material: T.Material) {
  const a = new Batch()
  // Low skirting, footwell and arches with space for the rear steering sweep.
  a.box(graphite, 0, 0.356, 0.9, 0.84, 0.4, 2.25, 0.055)
  a.box(black, 0, 0.46, 0.7, 1.26, 0.19, 0.63, 0.025)
  a.box(blue, 0, 0.519, 0.6, 1.04, 0.16, 1.05, 0.038)
  a.box(graphite, 0, 0.784, -0.015, 1.26, 0.15, 0.64, 0.05)
  a.box(amber, 0, 0.789, -0.02, 1.32, 0.106, 0.597, 0.038)
  a.box(amber, 0, 0.692, 1.29, 0.96, 0.29, 1.18, 0.08)
  a.box(black, 0, 0.885, 1.007, 0.9, 0.135, 0.744, 0.061)
  a.box(blue, 0, 0.895, 1.009, 0.83, 0.103, 0.708, 0.05)
  a.box(black, 0, 0.881, 1.239, 0.63, 0.1, 0.15, 0.033)
  // Rounded rear counterweight with an inset tow socket.
  a.box(graphite, 0, 0.766, 1.717, 1.305, 0.27, 0.826, 0.075)
  a.box(amber, 0, 0.943, 1.616, 1.34, 0.416, 0.994, 0.113)
  a.box(black, 0, 1.125, 1.573, 1.248, 0.103, 0.876, 0.05)
  a.box(amber, 0, 1.16, 1.566, 1.216, 0.071, 0.836, 0.033)
  a.box(orange, 0, 0.738, 1.947, 1.216, 0.108, 0.317, 0.03)
  a.box(amber, 0, 0.496, 1.987, 1.102, 0.468, 0.223, 0.061)
  a.box(graphite, 0, 0.385, 2.07, 1.127, 0.172, 0.129, 0.038)
  a.box(graphite, 0, 0.588, 2.096, 0.29, 0.154, 0.068, 0.029)
  a.box(deep, 0, 0.586, 2.128, 0.238, 0.087, 0.023)
  a.rod(edge, [0, 0.515, 2.14], [0, 0.681, 2.14], 0.031)
  // Dark inset cooling slot, marker lamps, hazard chevrons and rear model badge.
  a.box(graphite, 0, 0.935, 2.105, 0.778, 0.233, 0.04, 0.018)
  for (let j = 0; j < 4; j++) a.box(black, 0, 0.864 + 0.047 * j, 2.127, 0.722, 0.028, 0.022)
  for (let j = -3; j <= 3; j++) a.box(blue, 0.105 * j, 0.934, 2.137, 0.014, 0.179, 0.012)
  for (let j = -4; j <= 4; j++)
    a.box(amber, 0.102 * j, 0.383, 2.136, 0.051, 0.113, 0.008, 0, 0, 0, -0.49)
  for (const side of sides) {
    const x = side * 0.597
    // Yoke supports the mast pins without cutting into the drive tyres.
    a.plate(
      graphite,
      side * 0.374,
      0.075,
      [
        [-0.501, 0.092],
        [-0.527, 0.19],
        [-0.184, 0.465],
        [0.03, 0.23],
        [-0.098, 0.104],
      ],
      0.01,
    )
    a.rod(blue, [side * 0.328, 0.16, -0.47], [side * 0.55, 0.16, -0.47], 0.058)
    a.rod(edge, [side * 0.342, 0.676, -0.185], [side * 0.473, 0.676, -0.185], 0.063)
    a.box(amber, x, 0.405, 0.764, 0.115, 0.233, 0.738, 0.04)
    a.box(graphite, x, 0.481, 0.747, 0.135, 0.098, 0.69, 0.022)
    a.box(black, x, 0.287, 0.748, 0.162, 0.074, 0.63, 0.015)
    for (let j = 0; j < 6; j++) a.box(edge, x, 0.327, 0.493 + j * 0.097, 0.148, 0.007, 0.036)
    a.plate(
      amber,
      x,
      0.115,
      [
        [0.864, 0.547],
        [1.103, 1.07],
        [1.54, 1.071],
        [1.58, 0.724],
        [1.28, 0.68],
        [1.099, 0.445],
        [0.883, 0.442],
      ],
      0.016,
    )
    a.plate(orange, x + side * 0.061, 0.012, [
      [1.088, 0.547],
      [1.198, 0.718],
      [1.514, 0.718],
      [1.279, 0.638],
      [1.174, 0.547],
    ])
    a.box(black, side * 0.661, 0.959, 1.6, 0.03, 0.18, 0.615, 0.014)
    for (let j = 0; j < 4; j++)
      a.box(edge, side * 0.683, 0.962, 1.456 + j * 0.044, 0.013, 0.127, 0.017, 0, -0.26)
    // Pair of geometric "07" unit numbers.
    const xc = side * 0.68,
      z = 1.753 + side * 0.049
    a.box(cream, xc, 0.961, z, 0.008, 0.107, 0.077)
    a.box(black, xc + side * 0.004, 0.961, z, 0.008, 0.066, 0.035)
    a.box(cream, xc, 1.005, z - side * 0.1, 0.009, 0.02, 0.07)
    a.box(cream, xc, 0.961, z - side * 0.104, 0.01, 0.098, 0.021, 0, -side * 0.37)
    a.box(black, side * 0.488, 0.954, 2.075, 0.18, 0.17, 0.068, 0.03)
    a.box('#f92f18', side * 0.488, 0.983, 2.116, 0.134, 0.065, 0.025, 0.012)
    a.box('#ff9825', side * 0.488, 0.916, 2.116, 0.134, 0.038, 0.025, 0.012)
    a.box('#ff9277', side * 0.488, 0.996, 2.13, 0.114, 0.014, 0.004)
    a.box(black, side * 0.435, 0.757, 2.12, 0.258, 0.107, 0.028, 0.013)
    for (const end of sides) a.box(cream, side * 0.435 + end * 0.057, 0.757, 2.134, 0.093, 0.051, 0.009)
    a.box(edge, side * 0.592, 0.876, 0.014, 0.083, 0.153, 0.29, 0.025)
    a.box(black, side * 0.602, 0.899, 0.009, 0.093, 0.129, 0.292, 0.019)
    for (let i = -1; i <= 1; i++)
      a.box(orange, side * 0.652, 0.9, 0.069 * i, 0.011, 0.067, 0.029, 0, -0.47)
  }
  // Seat, control console and foot pedals.
  a.box(graphite, 0, 1.025, 0.928, 0.612, 0.16, 0.558, 0.067)
  a.box(black, 0, 1.073, 0.921, 0.605, 0.115, 0.542, 0.055)
  a.box(black, 0, 1.322, 1.172, 0.614, 0.563, 0.147, 0.067, 0.16)
  a.box(blue, 0, 1.366, 1.223, 0.53, 0.401, 0.093, 0.043, 0.16)
  a.box(amber, 0, 1.382, 1.264, 0.319, 0.044, 0.027, 0, 0.16)
  for (const side of sides) {
    a.rod(edge, [side * 0.149, 0.59, 0.34], [side * 0.149, 0.679, 0.25], 0.029)
    a.box(black, side * 0.149, 0.695, 0.246, 0.106, 0.049, 0.119, 0.01, -0.27)
  }
  a.box(black, 0.36, 1.015, 0.698, 0.22, 0.245, 0.411, 0.049)
  a.box(blue, 0.36, 1.118, 0.667, 0.216, 0.085, 0.36, 0.031)
  a.box(graphite, 0, 0.895, 0.125, 0.795, 0.172, 0.332, 0.034)
  a.box(blue, 0, 0.951, 0.146, 0.635, 0.112, 0.206, 0.012, 0.38)
  a.box(black, 0, 0.969, 0.243, 0.319, 0.112, 0.017, 0, 0.38)
  a.box('#30decc', 0, 0.979, 0.255, 0.263, 0.057, 0.015, 0, 0.38)
  return a.mesh(root, material, 'Chassis and seat')
}

function guard(root: T.Group, material: T.Material) {
  const a = new Batch()
  for (const side of sides) {
    const x = side * 0.523
    a.box(graphite, x, 1.5, 0.208, 0.081, 1.358, 0.089, 0.011, 0.254)
    a.box(edge, x + side * 0.041, 1.511, 0.222, 0.005, 1.208, 0.012, 0, 0.254)
    a.box(graphite, x, 1.625, 1.375, 0.095, 1.032, 0.119, 0.013, -0.124)
    a.box(blue, x + side * 0.045, 1.621, 1.379, 0.008, 0.902, 0.068, 0, -0.124)
    a.box(amber, x, 1.24, 1.419, 0.135, 0.168, 0.154, 0.019, -0.124)
    for (const h of [1.276, 1.218])
      a.rod(graphite, [x, h, 1.421], [side * 0.604, h, 1.421], 0.019, 0.019, 6)
    a.box(black, x, 2.13, 0.849, 0.116, 0.132, 1.175, 0.027)
    a.box(amber, x + side * 0.048, 2.152, 0.852, 0.039, 0.081, 1.102, 0.017)
    a.rod(amber, [x, 1.074, 0.109], [x, 1.134, 0.218], 0.019)
    a.rod(amber, [x, 1.134, 0.218], [x, 1.384, 0.279], 0.019)
    a.rod(amber, [x, 1.384, 0.279], [x, 1.468, 0.21], 0.019)
    // Work lamps on the front roof edge.
    a.box(black, x, 2.085, 0.264, 0.174, 0.129, 0.107, 0.024)
    a.box(chrome, x, 2.085, 0.213, 0.143, 0.093, 0.028, 0.013)
    for (const s of sides) a.box(cream, x + s * 0.031, 2.085, 0.194, 0.052, 0.064, 0.011)
    a.box(black, x, 1.656, 0.217, 0.097, 0.057, 0.097, 0.012)
    a.rod(edge, [x, 1.658, 0.217], [x + side * 0.077, 1.743, 0.249], 0.013)
    a.box(black, x + side * 0.087, 1.785, 0.251, 0.099, 0.172, 0.047, 0.019, 0, side * -0.43)
    a.box('#86c5c9', x + side * 0.075, 1.787, 0.275, 0.078, 0.137, 0.017, 0.006, 0, side * -0.43)
    a.box(blue, x, 1.951, 1.313, 0.098, 0.162, 0.108, 0.013)
    a.box('#ff4127', x, 1.949, 1.373, 0.073, 0.087, 0.028, 0.012)
  }
  for (const z of [0.344, 1.346]) a.box(graphite, 0, 2.153, z, 1.146, 0.093, 0.11, 0.018)
  for (let n = -3; n <= 3; n++) a.box(blue, n * 0.135, 2.162, 0.859, 0.044, 0.045, 0.966, 0.008)
  a.box(amber, 0, 2.157, 1.39, 0.858, 0.072, 0.044, 0.01)
  for (let j = -4; j <= 4; j++)
    a.box(black, j * 0.086, 2.157, 1.415, 0.044, 0.062, 0.007, 0, 0, 0, -0.47)
  a.box(graphite, 0.473, 2.02, 1.476, 0.181, 0.065, 0.259, 0.015)
  a.rod(black, [0.473, 2.042, 1.534], [0.473, 2.084, 1.534], 0.083)
  a.rod(orange, [0.473, 2.084, 1.534], [0.473, 2.192, 1.534], 0.068, 0.062)
  a.rod(lemon, [0.473, 2.192, 1.534], [0.473, 2.21, 1.534], 0.061, 0.053)
  a.mesh(root, material, 'Slatted overhead guard')
  const lit = new T.MeshBasicMaterial({ vertexColors: true })
  a.box(lemon, 0, 0, 0.064, 0.048, 0.074, 0.017, 0.007)
  const beacon = a.mesh(root, lit, 'Rotating warning light')
  beacon.castShadow = false
  beacon.position.set(0.473, 2.139, 1.534)
  return beacon
}

function mast(root: T.Group, material: T.Material) {
  const a = new Batch()
  const pivot = new T.Group()
  root.add(pivot)
  pivot.position.set(0, 0.16, -0.47)
  const joint = new T.Group()
  root.add(joint)
  joint.position.set(0, 0.676, -0.185)
  for (const side of sides) {
    const x = side * 0.41
    a.rod(graphite, [x, 0, 0], [x, 0, -0.196], 0.048)
    a.rod(amber, [x, 0, -0.175], [x, 0, -0.212], 0.052)
  }
  a.mesh(joint, material, 'Tilt cylinders')
  for (const side of sides) {
    const x = side * 0.41
    a.rod(chrome, [x, 0, 0], [x, 0, -1], 0.027)
  }
  const plungers = a.mesh(joint, material, 'Tilt plungers')
  const stages = [0, 1, 2].map((stage) => {
    const span = 0.502 - stage * 0.101
    for (const side of sides) {
      const x = side * span
      a.box(stage === 1 ? blue : graphite, x, 1.087, 0, 0.059, 2.153, 0.094)
      for (const z of [-0.052, 0.052]) a.box(black, x, 1.085, z, 0.092, 2.165, 0.032)
      a.box(edge, x, 1.076, -0.069, 0.016, 2.124, 0.006)
      if (!stage) {
        a.rod(blue, [side * 0.372, 0.811, 0.07], [side * 0.513, 0.811, 0.07], 0.065)
        a.rod(blue, [side * 0.587, 0.035, 0.01], [side * 0.587, 1.623, 0.01], 0.048)
        a.rod(black, [side * 0.587, 1.593, 0.01], [side * 0.587, 1.689, 0.01], 0.054)
        a.rod(amber, [side * 0.587, 1.622, 0.01], [side * 0.587, 1.652, 0.01], 0.055)
        a.rod(edge, [side * 0.473, 0, 0], [side * 0.644, 0, 0], 0.094)
        a.rod(graphite, [side * 0.64, 0, 0], [side * 0.655, 0, 0], 0.061)
        a.box(orange, side * 0.552, 0.97, 0.019, 0.019, 0.296, 0.079)
      }
      if (stage === 1) {
        // Polished plunger follows the middle stage.
        a.rod(chrome, [side * 0.587, 0.307, 0.01], [side * 0.587, 2.064, 0.01], 0.029)
        a.box(graphite, side * 0.504, 2.072, 0.012, 0.257, 0.079, 0.078, 0.009)
        a.rod(blue, [side * 0.341, 0.035, 0.103], [side * 0.341, 1.79, 0.103], 0.042)
      }
      if (stage === 2) {
        a.rod(chrome, [side * 0.341, 0.092, 0.103], [side * 0.341, 2.074, 0.103], 0.024)
        a.box(graphite, side * 0.318, 2.087, 0.042, 0.094, 0.084, 0.188)
        a.rod(blue, [side * 0.211, 2.097, -0.047], [side * 0.26, 2.097, -0.047], 0.087, 0.087, 16)
        a.box(black, side * 0.235, 1.076, -0.071, 0.026, 2.102, 0.019)
      }
    }
    a.box(graphite, 0, 2.129, 0.026, 2 * span, 0.108, 0.091)
    a.box(black, 0, 0.058, 0.023, 2 * span, 0.072, 0.089)
    return a.mesh(pivot, material, 'Telescopic stage ' + (stage + 1))
  })
  // Sliding guide supports a pantograph. Its outer links only translate along
  // the mast. The free ends slide in the upright slots as the cross extends.
  const guide = new T.Group()
  pivot.add(guide)
  for (const s of sides) a.box(blue, s * 0.412, 0.381, -0.089, 0.122, 0.829, 0.037)
  a.box(black, 0, 0.155, -0.096, 0.968, 0.075, 0.042)
  a.box(black, 0, 0.72, -0.096, 0.968, 0.075, 0.042)
  a.mesh(guide, material, 'Crosshead')
  const length = 0.869
  const links = sides.map((cross) => {
    for (const side of sides) {
      const x = side * (0.393 + cross * 0.031)
      a.box(cross > 0 ? amber : blue, x, 0, 0, 0.039, length, 0.04, 0.01)
      for (const end of [-1, 0, 1]) {
        const y = (end * length) / 2
        a.rod(graphite, [x - side * 0.02, y, 0], [x + side * 0.04, y, 0], 0.04)
        a.rod(chrome, [x + side * 0.04, y, 0], [x + side * 0.045, y, 0], 0.023, 0.023, 6)
      }
    }
    return a.mesh(guide, material, 'Reach links')
  })
  const carriage = new T.Group()
  guide.add(carriage)
  for (const y of [0.052, 0.483, 0.883]) {
    a.box(y > 0.8 ? amber : graphite, 0, y, 0.073, 1.24, y > 0.8 ? 0.034 : 0.09, 0.082, 0.007)
    if (y < 0.8) a.box(edge, 0, y, 0.024, 1.215, 0.046, 0.023)
  }
  for (const side of sides) {
    a.box(blue, side * 0.585, 0.408, 0.075, 0.058, 0.888, 0.075, 0.006)
    a.box(amber, side * 0.585, 0.694, 0.071, 0.062, 0.419, 0.081, 0.006)
    a.box(blue, side * 0.411, 0.395, 0.092, 0.068, 0.853, 0.055)
    for (let j = 1; j <= 3; j++) a.box(blue, side * j * 0.133, 0.692, 0.063, 0.021, 0.35, 0.034)
  }
  a.box(blue, 0, 0.685, 0.075, 0.021, 0.37, 0.034)
  a.rod(chrome, [-0.598, 0.207, 0.042], [0.598, 0.207, 0.042], 0.02)
  a.mesh(carriage, material, 'Side shifter and load backrest')
  const forks = sides.map(() => {
    a.plate(blue, 0, 0.12, [
      [-1.16, 0],
      [-1.16, -0.018],
      [-1.005, -0.06],
      [0.054, -0.06],
      [0.054, 0.01],
      [0, 0],
    ])
    a.box(edge, 0, 0.0005, -0.591, 0.117, 0.001, 1.122)
    a.box(graphite, 0, 0.236, 0.006, 0.12, 0.576, 0.051, 0.01)
    a.box(orange, 0, 0.541, 0.042, 0.149, 0.046, 0.109, 0.009)
    a.rod(black, [0, 0.531, 0.039], [0, 0.582, 0.039], 0.018)
    a.rod(chrome, [-0.058, 0.578, 0.039], [0.058, 0.578, 0.039], 0.011)
    return a.mesh(carriage, material, 'Fork')
  })
  return (s: Pose) => {
    pivot.rotation.x = s.tilt
    // Keep both tilt rams pinned between the fenders and the outer mast.
    const dy = pivot.position.y + 0.811 * cos(s.tilt) - 0.07 * sin(s.tilt) - joint.position.y
    const dz = pivot.position.z + 0.811 * sin(s.tilt) + 0.07 * cos(s.tilt) - joint.position.z
    joint.rotation.x = Math.atan2(dy, -dz)
    plungers.scale.z = Math.hypot(dy, dz)
    const extra = Math.max(0, s.height + 0.64 - 2.35)
    stages[1].position.y = extra * 0.5
    stages[2].position.y = extra
    guide.position.y = s.height - 0.16
    carriage.position.z = -0.24 - s.reach
    const gap = 0.044 + s.reach
    for (let i = 0; i < 2; i++) {
      links[i].position.set(0, 0.389, -0.124 - gap * 0.5)
      links[i].rotation.x = sides[i] * Math.asin(gap / length)
      forks[i].position.x = sides[i] * s.spread * 0.5
    }
  }
}

function operator(root: T.Group, material: T.Material) {
  const a = new Batch()
  const overalls = '#164661',
    visor = '#fe8c08',
    vest = '#ffdc2b'
  // Seated red panda, high-vis jacket, boots and two-point lap belt.
  a.oval(overalls, 0, 1.169, 0.907, 0.217, 0.125, 0.173)
  a.rod(vest, [0, 1.17, 0.91], [0, 1.467, 0.85], 0.197, 0.164, 14)
  a.rod(cream, [0, 1.271, 0.891], [0, 1.315, 0.882], 0.192, 0.188, 14)
  a.rod(orange, [0, 1.355, 0.873], [0, 1.529, 0.838], 0.159, 0.144, 14)
  a.box(overalls, 0, 1.339, 0.698, 0.033, 0.309, 0.035, 0.01, 0.11)
  a.rod(black, [-0.223, 1.134, 0.899], [0, 1.205, 0.699], 0.023)
  a.rod(black, [0.223, 1.134, 0.899], [0, 1.205, 0.699], 0.023)
  a.box(edge, 0, 1.203, 0.681, 0.081, 0.054, 0.038, 0.01)
  for (const s of sides) {
    a.rod(cream, [s * 0.077, 1.307, 0.716], [s * 0.109, 1.469, 0.723], 0.019)
    a.rod(overalls, [s * 0.116, 1.15, 0.866], [s * 0.166, 1.109, 0.508], 0.102, 0.085)
    a.oval(overalls, s * 0.166, 1.11, 0.504, 0.089, 0.092, 0.093)
    a.rod(overalls, [s * 0.166, 1.105, 0.503], [s * 0.164, 0.802, 0.353], 0.085, 0.068)
    a.rod(amber, [s * 0.164, 0.889, 0.391], [s * 0.164, 0.86, 0.375], 0.079)
    a.box(black, s * 0.155, 0.78, 0.307, 0.148, 0.152, 0.235, 0.04, -0.29)
    a.box(graphite, s * 0.155, 0.728, 0.297, 0.151, 0.041, 0.241, 0.018, -0.29)
  }
  // Curled tail tucked into the cab, clear of both rear tyres.
  const tail: Point[] = [
    [0.193, 1.16, 1.074],
    [0.353, 1.153, 1.089],
    [0.418, 1.24, 1.13],
    [0.423, 1.334, 1.113],
    [0.408, 1.416, 1.084],
    [0.368, 1.48, 1.006],
  ]
  for (let i = 1; i < tail.length; i++) {
    const fur = i % 2 ? '#a43c20' : '#f78619'
    a.rod(fur, tail[i - 1], tail[i], 0.072)
    a.oval(fur, ...tail[i], 0.073, 0.073, 0.073)
  }
  const wheel = new T.Group()
  root.add(wheel)
  wheel.position.set(-0.042, 1.289, 0.345)
  wheel.rotation.x = -0.62
  a.rod(black, [-0.042, 0.997, 0.154], [-0.042, 1.276, 0.334], 0.066, 0.045)
  for (let j = 0; j < 2; j++) {
    const x = 0.381 + 0.067 * j
    a.rod(chrome, [x, 1.147, 0.619], [x, 1.281, 0.578], 0.014)
    a.oval(black, x, 1.294, 0.575, 0.032, 0.046, 0.032)
  }
  a.mesh(root, material, 'Operator and controls')
  a.add(black, new T.TorusGeometry(0.169, 0.018, 7, 24), 0, 0, 0)
  a.rod(graphite, [0, 0, -0.034], [0, 0, 0.036], 0.047)
  for (let j = 0; j < 3; j++)
    a.rod(black, [0, 0, 0], [0.164 * cos((j * 2 * PI) / 3), 0.164 * sin((j * 2 * PI) / 3), 0], 0.014)
  a.rod(amber, [0, 0, 0.034], [0, 0, 0.038], 0.032)
  const steering = a.mesh(wheel, material, 'Steering wheel')
  const lever = new T.Group()
  lever.position.set(0.301, 1.152, 0.619)
  root.add(lever)
  a.rod(chrome, [0, 0, 0], [0, 0.164, 0], 0.014)
  a.oval(orange, 0, 0.173, 0, 0.036, 0.047, 0.036)
  a.mesh(lever, material, 'Hydraulic lever')
  const hands = sides.map(() => {
    a.rod(overalls, [0, 0, 0], [0, 1, 0], 0.078, 0.063)
    const arm = a.mesh(root, material, 'Sleeve')
    a.rod(overalls, [0, 0, 0], [0, 0.66, 0], 0.064, 0.056)
    a.rod(vest, [0, 0.66, 0], [0, 0.8, 0], 0.059)
    a.rod(black, [0, 0.8, 0], [0, 1, 0], 0.055)
    const wrist = a.mesh(root, material, 'Wrist')
    a.oval(black, 0, 0, 0, 0.066, 0.061, 0.069)
    const glove = a.mesh(root, material, 'Grip')
    return { arm, wrist, glove }
  })
  const head = new T.Group()
  head.position.set(0, 1.729, 0.815)
  head.scale.setScalar(0.918)
  root.add(head)
  const ink = makeInk()
  // The host owns meshes and material disposal. Dispose the shared ramp alongside its pigment.
  const ramp = ink.pigment.gradientMap
  ink.pigment.addEventListener('dispose', () => ramp?.dispose())
  const { eyes } = portrait(ink, head)
  a.oval(amber, 0, 0.176, -0.024, 0.289, 0.197, 0.272)
  a.oval(visor, 0, 0.153, -0.128, 0.302, 0.031, 0.245)
  a.oval(lemon, 0, 0.163, -0.136, 0.307, 0.024, 0.242)
  a.add(lemon, new T.TorusGeometry(0.189, 0.023, 6, 22, PI).rotateY(PI / 2), 0, 0.176, -0.015)
  a.box(cream, 0, 0.237, -0.287, 0.124, 0.067, 0.013, 0.005, 0.39)
  a.box(orange, 0, 0.236, -0.297, 0.093, 0.028, 0.012, 0.005, 0.39)
  a.mesh(head, material, 'Safety helmet')

  const shoulder = new T.Vector3(),
    elbow = new T.Vector3(),
    v = new T.Vector3()
  function aim(mesh: T.Mesh, from: T.Vector3, to: T.Vector3) {
    mesh.position.copy(from)
    v.copy(to).sub(from)
    mesh.scale.y = v.length()
    mesh.quaternion.setFromUnitVectors(up, v.normalize())
  }
  let lastTime = -1,
    lastLift = 0,
    lastTravel = 0,
    actuate = 0,
    glance = 0
  return (s: Pose, time: number) => {
    const motion = s.height + 0.42 * s.reach + 0.6 * s.tilt + 0.25 * s.spread
    const dt = time - lastTime
    if (lastTime < 0 || dt < 0 || dt > 0.25) {
      actuate = glance = 0
    } else if (dt > 0) {
      const leverInput = T.MathUtils.clamp(((motion - lastLift) * 0.53) / dt, -1, 1)
      actuate += (1 - Math.exp(-18 * dt)) * (leverInput - actuate)
      glance += (1 - Math.exp(-8 * dt)) * ((s.wheelTravel < lastTravel - 0.0001 ? 1 : 0) - glance)
    }
    lastTime = time
    lastLift = motion
    lastTravel = s.wheelTravel
    steering.rotation.z = -s.steerAngle * 1.3
    lever.rotation.x = -0.17 + actuate * 0.35
    head.rotation.set(
      T.MathUtils.clamp((s.height - 1.34) * 0.116, -0.075, 0.32),
      -s.steerAngle * 0.58 + glance * 1.43 + 0.045 * sin(time * 1.76),
      0.021 * cos(time * 1.85),
    )
    eyes.scale.y = 1 - 0.92 * Math.max(0, 1 - Math.abs((time % 4.7) - 3.6) / 0.104)
    for (let i = 0; i < 2; i++) {
      const side = sides[i],
        { arm, wrist, glove } = hands[i]
      const grip = glove.position
      if (i === 0)
        grip
          .set(-0.166, 0.01, 0.028)
          .applyQuaternion(steering.quaternion)
          .applyQuaternion(wheel.quaternion)
          .add(wheel.position)
      else grip.set(0, 0.174, 0.027).applyQuaternion(lever.quaternion).add(lever.position)
      shoulder.set(side * 0.172, 1.422, 0.866)
      elbow.copy(shoulder).lerp(grip, 0.52)
      elbow.x += side * 0.052
      elbow.y -= i ? 0.135 : 0.097
      aim(arm, shoulder, elbow)
      aim(wrist, elbow, grip)
    }
  }
}

/** The chassis is referenced to the front axle at floor height. Forward is −Z.
 * Fork tops, rails and the mast hinge use the same local offsets as the colliders. */
export function createTruck(scene: T.Scene) {
  const root = new T.Group()
  scene.add(root)
  const material = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.06, roughness: 0.61 })
  bodywork(root, material)
  const beacon = guard(root, material)
  const wheels = sides.flatMap((s) => [wheel(root, material, s, true), wheel(root, material, s, false)])
  const lift = mast(root, material)
  const driver = operator(root, material)
  function update(s: Pose, time: number) {
    root.position.copy(s.position)
    root.rotation.y = s.heading
    beacon.rotation.y = time * 9
    for (const turn of wheels) turn(s)
    lift(s)
    driver(s, time)
  }
  return { root, update }
}
