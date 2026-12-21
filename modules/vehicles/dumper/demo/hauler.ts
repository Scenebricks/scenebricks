import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Pose = {
  position: T.Vector3
  heading: number
  articulation: number
  tip: number
  gate: number
  leftTravel: number
  rightTravel: number
  frontTravel: number
  speed: number
  braking: boolean
}

const { PI, sin, cos } = Math
const cyan = '#0094a9',
  navy = '#036280',
  mint = '#26c9c7',
  glass = '#a7e9f1',
  vermillion = '#fb521f'
const lemon = '#ffe058',
  amber = '#ffac03',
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

// Single wheel shape per axle type. Mirror the outboard hub and rotate the
// linked treads from signed distance so reversing works through a turn.
function wheels(rear: T.Group, front: T.Group, material: T.Material, leading: boolean) {
  const a = new Batch(),
    r = leading ? 0.675 : 0.49,
    half = leading ? 0.277 : 0.268
  const hub = (color: string, start: number, end: number, radius: number, n = 24) => {
    a.rod(color, [start, 0, 0], [end, 0, 0], radius, radius, n)
  }
  hub(rubber, -half, half, r - 0.051, 32)
  hub('#222c37', half - 0.012, half + 0.024, r * 0.851, 32)
  hub(black, half + 0.013, half + 0.031, r * 0.712, 32)
  hub(edge, half + 0.015, half + 0.041, r * 0.576)
  hub(chrome, half + 0.034, half + 0.05, r * 0.523)
  hub(navy, half + 0.042, half + 0.063, r * 0.463)
  hub(cyan, half + 0.061, half + 0.071, r * 0.417)
  hub(graphite, half + 0.068, half + 0.098, r * 0.249, 12)
  hub(mint, half + 0.092, half + 0.108, r * 0.171, 12)
  hub(navy, half + 0.105, half + 0.114, r * 0.139, 12)
  for (let i = 0; i < 8; i++) {
    const angle = (i * PI) / 4,
      y = r * 0.327 * cos(angle),
      z = r * 0.327 * sin(angle)
    a.rod(cream, [half + 0.065, y, z], [half + 0.092, y, z], 0.025, 0.025, 6)
  }
  for (let i = 0; i < 24; i++) {
    const angle = (i * PI) / 12
    for (const s of sides) {
      const lug = new T.BoxGeometry(half + 0.024, 0.071, r * 0.153)
      lug
        .rotateY(s * 0.286)
        .translate(0.47 * s * half, r - 0.035, 0)
        .rotateX(angle)
      a.add('#29313d', lug, 0, 0, 0)
    }
    if (i % 3 === 0) {
      a.box(
        graphite,
        half + 0.026,
        r * 0.774 * cos(angle),
        r * 0.774 * sin(angle),
        0.015,
        0.052,
        0.082,
        0,
        angle,
      )
    }
  }
  const geometry = a.bake()
  const tires = sides.map((side) => {
    const bank = group(leading ? front : rear, side * (leading ? 1.05 : 1.317), r, leading ? -2.12 : 0)
    return (leading ? [0] : [-1.06, 1.06]).map((offset) => {
      const mesh = new T.Mesh(geometry, material)
      mesh.name = leading ? 'Steer axle tyre' : 'Bogie tyre'
      mesh.scale.x = side
      mesh.position.z = offset
      mesh.castShadow = mesh.receiveShadow = true
      bank.add(mesh)
      return mesh
    })
  })
  return (s: Pose) => {
    for (let side = 0; side < 2; side++) {
      const d = leading ? s.frontTravel : side ? s.rightTravel : s.leftTravel
      for (const wheel of tires[side]) wheel.rotation.x = -d / r
    }
  }
}

function runningGear(rear: T.Group, front: T.Group, material: T.Material) {
  const a = new Batch()
  a.box(black, 0, 0.624, 0.031, 0.971, 0.464, 4.779, 0.09)
  a.box(graphite, 0, 0.802, 0.086, 1.263, 0.179, 4.695, 0.058)
  for (let i = 0; i < 7; i++) a.box(blue, 0, 0.891, -1.862 + 0.57 * i, 0.812, 0.034, 0.134, 0.015)
  a.box(graphite, 0, 0.723, -2.49, 1.243, 0.355, 0.919, 0.083)
  a.rod(blue, [0, 0.42, -2.93], [0, 0.944, -2.93], 0.307, 0.307, 16)
  a.rod(edge, [0, 0.941, -2.93], [0, 0.97, -2.93], 0.203, 0.203, 16)
  for (const s of sides) {
    const z = s * 1.06
    a.rod(blue, [-1.139, 0.49, z], [1.139, 0.49, z], 0.124, 0.124, 16)
    a.oval(black, 0, 0.493, z, 0.301, 0.257, 0.256)
    for (const x of [-0.864, 0.864]) {
      for (let k = 0; k < 3; k++) {
        a.plate(blue, x, 0.141, [
          [z - 0.521, 0.774 + k * 0.041],
          [z, 0.622 + k * 0.041],
          [z + 0.52, 0.774 + k * 0.041],
          [z + 0.516, 0.736 + k * 0.041],
          [z, 0.586 + k * 0.041],
          [z - 0.516, 0.736 + k * 0.041],
        ])
      }
      a.box(graphite, x, 0.597, z, 0.175, 0.224, 0.27, 0.021)
    }
    a.box(graphite, s * 1.324, 0.625, 1.738, 0.627, 0.71, 0.077, 0.035, 0.083)
    a.box(blue, s * 1.324, 0.91, 1.793, 0.611, 0.083, 0.046, 0.016)
    a.box(orange, s * 1.324, 0.389, 1.748, 0.549, 0.054, 0.016)
    a.box(blue, s * 0.584, 0.722, 1.977, 0.158, 0.38, 0.632, 0.046)
    a.box(rubber, s * 0.715, 0.849, 0.884, 0.44, 0.099, 1.722, 0.034)
    a.rod(black, [s * 0.499, 0.901, -2.126], [s * 0.499, 0.901, 2.074], 0.027)
    a.rod(edge, [s * 0.499, 0.901, -1.852], [s * 0.499, 0.901, -1.678], 0.031)
    a.box(blue, s * 0.424, 0.685, -1.711, 0.209, 0.256, 0.463, 0.034)
    a.tube(black, 0.038, [
      [s * 0.518, 0.686, -1.711],
      [s * 0.683, 0.686, -1.831],
      [s * 0.702, 0.454, -0.972],
      [s * 0.751, 0.496, -0.206],
    ])
    a.rod(graphite, [s * 0.552, 0.514, -0.139], [s * 0.979, 0.514, -0.139], 0.154)
    a.rod(edge, [s * 0.939, 0.514, -0.139], [s * 1.008, 0.514, -0.139], 0.098)
    a.rod(blue, [s * 0.289, 0.692, -2.176], [s * 0.649, 0.692, -2.176], 0.103)
    a.rod(black, [s * 1.563, 1.14, 2.35], [s * 1.746, 1.14, 2.35], 0.096)
    a.box(blue, s * 1.373, 0.895, 2.313, 0.453, 0.158, 0.179, 0.046)
    a.box(graphite, s * 1.629, 1.001, 2.341, 0.139, 0.293, 0.179, 0.044)
  }
  a.box(graphite, 0, 0.713, 2.378, 3.025, 0.323, 0.259, 0.079)
  a.box(black, 0, 0.477, 2.3, 1.186, 0.125, 0.18, 0.043)
  a.box(amber, 0, 0.754, 2.509, 0.561, 0.169, 0.026, 0.012)
  for (let j = -2; j <= 2; j++) a.box(black, j * 0.083, 0.75, 2.521, 0.03, 0.096, 0.014)
  for (const s of sides) {
    a.box(black, s * 1.12, 0.718, 2.491, 0.688, 0.245, 0.097, 0.039)
    a.box(cream, s * 0.881, 0.722, 2.54, 0.125, 0.134, 0.028, 0.013)
    a.box(amber, s * 1.334, 0.722, 2.54, 0.093, 0.134, 0.028, 0.013)
  }
  a.mesh(rear, material, 'Tandem springs, swing pin, shafts and bumper')
  for (const s of sides) a.box('#ba2425', s * 1.117, 0.722, 2.547, 0.286, 0.144, 0.036, 0.017)
  const brakes = new T.MeshStandardMaterial({ vertexColors: true, emissive: '#ff2617' })
  a.mesh(rear, brakes, 'Stop lamps')
  a.box(black, 0, 0.816, -1.998, 1.811, 0.637, 2.884, 0.113)
  a.box(blue, 0, 0.731, -0.498, 0.844, 0.257, 1.028, 0.098)
  a.rod(black, [0, 0.666, -2.12], [0, 0.676, -0.09], 0.165)
  a.rod(blue, [-1.1, 0.675, -2.12], [1.1, 0.675, -2.12], 0.162)
  for (const s of sides) {
    a.rod(graphite, [s * 0.45, 0.693, -0.734], [s * 0.681, 0.693, -0.734], 0.112)
    a.rod(chrome, [s * 0.916, 0.655, -2.112], [s * 0.784, 1.01, -2.232], 0.082)
    a.rod(amber, [s * 0.848, 0.843, -2.179], [s * 0.732, 1.274, -2.326], 0.106)
    a.box(graphite, s * 1.109, 0.885, -1.326, 0.656, 0.723, 0.095, 0.041, -0.12)
  }
  a.mesh(front, material, 'Prime mover frame')
  const steering = sides.map((s) =>
    cylinder(rear, material, [s * 0.566, 0.696, -2.176], 0.837, 0.088, 1),
  )
  const point = v3(0, 0, 0)
  const rearWheels = wheels(rear, front, material, false)
  const frontWheels = wheels(rear, front, material, true)
  return (s: Pose) => {
    brakes.emissiveIntensity = s.braking ? 2.4 : 0.061
    for (let i = 0; i < 2; i++)
      steering[i](
        point
          .set(sides[i] * 0.566, 0.696, -0.734)
          .applyQuaternion(front.quaternion)
          .add(front.position),
      )
    frontWheels(s)
    rearWheels(s)
  }
}

// Cylinder in parent space. Overlapping sleeves expose progressively more of
// each chrome tube, while the barrel and gland keep their physical dimensions.
function cylinder(
  parent: T.Group,
  material: T.Material,
  start: Point,
  length: number,
  r: number,
  stages: number,
  pairOffset = 0,
) {
  const joint = group(parent, ...start),
    a = new Batch()
  // The symmetric bed rams share one transform as they only pivot about X.
  const offsets = pairOffset ? [-pairOffset, pairOffset] : [0]
  for (const x of offsets) {
    a.rod(blue, [x, 0, 0], [x, length, 0], r)
    a.rod(amber, [x, 0.088, 0], [x, length - 0.115, 0], r * 1.018)
    a.rod(black, [x, length - 0.105, 0], [x, length - 0.027, 0], r * 1.097)
    a.rod(chrome, [x, length - 0.032, 0], [x, length, 0], r * 1.044)
  }
  a.mesh(joint, material, 'Cylinder barrel')
  const rods: T.Mesh[] = []
  for (let i = 0; i < stages; i++) {
    const radius = r * (0.803 - 0.173 * i)
    for (const x of offsets) {
      a.rod(chrome, [x, -0.042, 0], [x, 1, 0], radius, radius, 14)
      if (i < stages - 1) a.rod(blue, [x, 0.94, 0], [x, 1, 0], radius * 1.095)
    }
    rods.push(a.mesh(joint, material, 'Piston'))
  }
  const axis = v3(0, 0, 0)
  return (end: T.Vector3) => {
    axis.subVectors(end, joint.position)
    const travel = (axis.length() - length) / stages
    joint.quaternion.setFromUnitVectors(up, axis.normalize())
    for (let i = 0; i < rods.length; i++) {
      rods[i].position.y = length + i * travel
      rods[i].scale.y = travel
    }
  }
}

function dumpBody(rear: T.Group, material: T.Material) {
  const pivot = group(rear, 0, 1.14, 2.35)
  const bed = group(pivot, 0, 0, -2.35)
  const gate = group(bed, 0, 1.1, 2.425)
  const a = new Batch()
  // Inner load volume 3.1 by 4.7 by 1.1 m. Keep the steel liner flush with
  // the working face. Reinforcing rails and ribs live outside the bed.
  a.box(navy, 0, -0.078, 0, 3.4, 0.144, 4.7, 0.038)
  a.box('#62808a', 0, -0.024, 0, 3.11, 0.048, 4.7)
  for (let j = -3; j <= 3; j++) {
    a.box('#8da7a8', 0, 0.001, 0.632 * j, 3.094, 0.004, 0.016)
    a.box(graphite, 0, -0.179, 0.632 * j, 2.023, 0.082, 0.139, 0.023)
  }
  for (const s of sides) {
    const x = s * 1.625
    a.box(cyan, x, 0.55, 0, 0.15, 1.1, 4.7, 0.018)
    a.box(navy, x + s * 0.019, 0.016, 0, 0.19, 0.239, 4.7, 0.037)
    a.box(mint, x + s * 0.018, 1.045, 0, 0.185, 0.11, 4.7, 0.024)
    a.box('#468699', s * 1.55, 0.534, 0, 0.004, 0.926, 4.704)
    for (let j = -3; j <= 3; j++) {
      const z = j * 0.698
      a.box(navy, x + s * 0.099, 0.565, z, 0.083, 0.89, 0.126, 0.013, -0.142)
      a.box(cyan, x + s * 0.118, 0.554, z - 0.036, 0.068, 0.9, 0.093, 0.014, -0.142)
      a.box(j % 2 ? cream : vermillion, x + s * 0.119, 0.005, z, 0.021, 0.091, 0.512)
    }
    a.box(blue, x + s * 0.066, 0.685, 2.108, 0.121, 0.161, 0.493, 0.031)
    a.rod(graphite, [s * 1.593, 0.501, 2.241], [s * 1.808, 0.501, 2.241], 0.096)
    a.rod(edge, [s * 1.802, 0.501, 2.241], [s * 1.826, 0.501, 2.241], 0.057)
    a.rod(graphite, [s * 1.587, 0.727, 1.973], [s * 1.89, 0.727, 1.973], 0.081)
    a.rod(edge, [s * 1.883, 0.727, 1.973], [s * 1.91, 0.727, 1.973], 0.046)
    a.rod(blue, [s * 0.58, -0.16, -1.816], [s * 1.034, -0.16, -1.816], 0.117)
    a.rod(edge, [s * 1.022, -0.16, -1.816], [s * 1.081, -0.16, -1.816], 0.079)
    a.box(graphite, s * 0.566, -0.161, -0.013, 0.115, 0.112, 4.538, 0.031)
    a.rod(edge, [s * 1.737, 0, 2.35], [s * 1.779, 0, 2.35], 0.054)
  }
  a.box(cyan, 0, 0.532, -2.425, 3.4, 1.134, 0.15, 0.014)
  a.box(mint, 0, 1.044, -2.443, 3.405, 0.112, 0.178, 0.023)
  for (let j = -2; j <= 2; j++) a.box(navy, j * 0.642, 0.489, -2.529, 0.098, 1.074, 0.073)
  a.box('#468699', 0, 0.535, -2.351, 3.102, 0.93, 0.006)
  a.mesh(bed, material, 'Tipper body')
  a.box(cyan, 0, -0.55, 0, 3.4, 1.1, 0.15, 0.023)
  a.box('#468699', 0, -0.554, -0.075, 3.335, 0.912, 0.004)
  a.box(mint, 0, -0.053, 0, 3.405, 0.111, 0.146, 0.019)
  a.box(navy, 0, -1.015, 0.011, 3.401, 0.161, 0.167, 0.021)
  for (const s of sides) {
    a.rod(graphite, [s * 1.344, 0, 0], [s * 1.792, 0, 0], 0.093)
    a.rod(chrome, [s * 1.787, 0, 0], [s * 1.811, 0, 0], 0.056)
    a.box(navy, s * 1.225, -0.524, 0.075, 0.143, 0.852, 0.097, 0.021)
    a.box(navy, s * 1.443, -0.502, 0.073, 0.093, 0.897, 0.097, 0.021)
    a.box(blue, s * 1.43, -0.383, 0.096, 0.171, 0.782, 0.138, 0.036)
    // The gate arms run behind the back edge so they clear the bed sides.
    a.rod(blue, [s * 1.409, -0.662, 0.114], [s * 1.886, -0.662, 0.114], 0.066)
    a.rod(edge, [s * 1.871, -0.662, 0.114], [s * 1.899, -0.662, 0.114], 0.046)
    a.box(vermillion, s * 0.371, -1.011, 0.098, 0.568, 0.078, 0.022)
    a.box(cream, s * 1.041, -1.011, 0.098, 0.421, 0.078, 0.022)
    for (let i = 0; i < 2; i++)
      a.box(
        i ? cream : amber,
        s * 0.755,
        -0.426 - 0.261 * i,
        0.094,
        0.656,
        0.166,
        0.027,
        0,
        0,
        0,
        -s * 0.512,
      )
  }
  a.box(navy, 0, -0.53, 0.083, 0.752, 0.46, 0.039, 0.016)
  a.box(cream, -0.172, -0.528, 0.108, 0.215, 0.218, 0.015)
  a.box(navy, -0.172, -0.528, 0.119, 0.117, 0.119, 0.014)
  for (const s of sides) {
    a.box(cream, 0.121 + s * 0.123, -0.527, 0.108, 0.051, 0.221, 0.012)
    a.box(cream, 0.121 + s * 0.055, -0.481, 0.108, 0.056, 0.153, 0.013, 0, 0, 0, -s * 0.807)
  }
  a.mesh(gate, material, 'Tailgate')
  const lifters = cylinder(rear, material, [0, 0.514, -0.139], 1.507, 0.127, 2, 0.849)
  const slides = cylinder(bed, material, [0, 0.501, 2.241], 0.558, 0.074, 2, 1.731)
  const openers = cylinder(bed, material, [0, 0.727, 1.973], 0.55, 0.058, 3, 1.866)
  const point = v3(0, 0, 0)
  return (s: Pose) => {
    pivot.rotation.x = s.tip
    gate.rotation.x = -s.gate
    // The upper hinge rises as the gate opens to keep oversize rocks moving.
    const slide = s.gate / ((140 * PI) / 180)
    gate.position.set(0, 1.1 + 0.78 * slide, 2.425 + 0.24 * slide)
    lifters(
      point
        .set(0, -0.16, -1.816 - 2.35)
        .applyQuaternion(pivot.quaternion)
        .add(pivot.position),
    )
    slides(gate.position)
    openers(point.set(0, -0.662, 0.114).applyQuaternion(gate.quaternion).add(gate.position))
  }
}

function cabShell(front: T.Group, material: T.Material) {
  const a = new Batch()
  // The narrow rear shoulders clear the bed at full steering lock.
  a.box(navy, 0, 1.291, -2.071, 2.519, 0.293, 3.148, 0.096)
  a.box(cyan, 0, 1.477, -1.556, 2.334, 0.46, 2.038, 0.127)
  a.box(cyan, 0, 1.576, -3.033, 2.216, 0.742, 1.308, 0.172)
  a.box(mint, 0, 1.901, -3.028, 2.148, 0.103, 1.222, 0.047)
  a.box(black, 0, 1.458, -3.674, 1.679, 0.797, 0.098, 0.045)
  for (let j = 0; j < 6; j++) a.box(blue, 0, 1.162 + j * 0.119, -3.72, 1.596, 0.049, 0.053, 0.021)
  a.box(black, 0, 1.564, -3.744, 0.292, 0.324, 0.027)
  a.box(mint, 0, 1.567, -3.764, 0.173, 0.173, 0.021, 0.007, 0, 0, PI / 4)
  a.box(navy, 0, 1.563, -3.775, 0.094, 0.094, 0.022, 0.005, 0, 0, PI / 4)
  for (let j = 0; j < 5; j++) a.box(blue, 0.416, 1.958, -2.779 - 0.128 * j, 0.567, 0.027, 0.049)
  a.box(blue, 0, 0.837, -3.532, 2.801, 0.443, 0.366, 0.094)
  a.box(black, 0, 0.651, -3.51, 2.4, 0.106, 0.302, 0.041)
  a.box(amber, 0, 0.846, -3.717, 1.108, 0.204, 0.041, 0.018)
  for (let j = -3; j <= 3; j++)
    a.box(graphite, j * 0.144, 0.847, -3.743, 0.067, 0.202, 0.014, 0, 0, 0, -0.41)
  // Wraparound cab, rear louvres, service grille, roof and skylight.
  a.box(black, 0, 1.832, -1.443, 2.269, 0.389, 1.784, 0.097)
  a.box(cyan, 0, 1.824, -1.441, 2.351, 0.391, 1.759, 0.072)
  a.box(black, 0, 2.504, -0.623, 2.31, 1.076, 0.106, 0.051)
  a.box(navy, 0, 2.965, -1.509, 2.449, 0.139, 2.031, 0.063)
  a.box('#ceede6', 0, 3.049, -1.506, 2.373, 0.114, 1.943, 0.056)
  a.box(graphite, 0, 3.11, -1.512, 1.213, 0.041, 0.752, 0.017)
  a.box('#41768a', 0, 3.127, -1.512, 1.076, 0.014, 0.651)
  a.box('#285a70', 0, 2.557, -0.563, 1.948, 0.717, 0.024, 0.011)
  a.box(blue, 0, 2.265, -0.539, 1.814, 0.054, 0.033)
  for (let i = 0; i < 6; i++) a.box(graphite, 0, 2.336 + i * 0.104, -0.542, 1.868, 0.039, 0.031)
  a.box(blue, 0, 1.769, -0.503, 1.813, 0.298, 0.069, 0.032)
  for (const s of sides) {
    const x = 1.104 * s
    a.box(navy, s * 1.101, 1.349, -3.589, 0.535, 0.572, 0.187, 0.078)
    a.box(black, s * 1.087, 1.409, -3.68, 0.481, 0.377, 0.073, 0.034)
    a.box(cream, s * 1.093, 1.465, -3.718, 0.398, 0.179, 0.04, 0.018)
    a.box(orange, s * 1.093, 1.277, -3.719, 0.389, 0.091, 0.039, 0.018)
    a.box(graphite, s * 1.068, 0.846, -3.708, 0.326, 0.155, 0.047, 0.021)
    a.box(edge, s * 1.069, 0.851, -3.74, 0.203, 0.046, 0.021)
    a.plate(
      navy,
      s * 1.188,
      0.441,
      [
        [-3.493, 1.151],
        [-3.083, 1.132],
        [-2.713, 1.443],
        [-1.418, 1.452],
        [-1.285, 1.112],
        [-1.223, 1.297],
        [-1.343, 1.552],
        [-2.833, 1.557],
        [-3.188, 1.258],
        [-3.491, 1.274],
      ],
      0.013,
    )
    a.box(cyan, s * 1.305, 1.56, -2.053, 0.232, 0.124, 1.419, 0.034)
    a.box(amber, s * 1.41, 1.545, -2.553, 0.033, 0.065, 0.185)
    for (let i = 0; i < 3; i++)
      a.box(black, s * 1.122, 1.752, -3.163 + i * 0.139, 0.024, 0.202, 0.068, 0, -0.164)
    for (const z of [-1.255, -0.679]) a.box(graphite, x, 2.486, z, 0.128, 0.997, 0.117, 0.026)
    a.box(graphite, x, 2.463, -2.328, 0.131, 1.133, 0.128, 0.026, 0.148)
    a.box(graphite, x, 2.027, -1.462, 0.146, 0.091, 1.721, 0.02)
    a.box(black, s * 1.172, 1.831, -0.864, 0.061, 0.108, 0.232, 0.027)
    a.box(edge, s * 1.203, 1.842, -0.859, 0.019, 0.038, 0.176)
    a.box(navy, s * 1.184, 1.821, -1.74, 0.027, 0.278, 0.814)
    for (let i = -1; i <= 1; i++)
      a.box(mint, s * 1.2, 1.817, -1.742 + 0.12 * i, 0.016, 0.192, 0.066, 0, -0.436)
    a.tube(black, 0.031, [
      [x, 2.803, -2.314],
      [x * 1.18, 2.721, -2.347],
      [x * 1.272, 2.581, -2.364],
    ])
    a.box(black, s * 1.338, 2.499, -2.354, 0.166, 0.367, 0.142, 0.062)
    a.box(glass, s * 1.339, 2.5, -2.281, 0.139, 0.286, 0.021, 0.01)
    a.box(black, s * 0.849, 2.972, -2.517, 0.351, 0.139, 0.102, 0.038)
    a.box(cream, s * 0.849, 2.973, -2.571, 0.299, 0.092, 0.014)
    a.box(graphite, s * 0.532, 2.07, -2.153, 0.841, 0.238, 0.487, 0.073)
    a.rod(graphite, [s * 0.893, 2.002, -2.479], [s * 0.163, 2.241, -2.42], 0.017)
    a.box(black, s * 0.312, 2.25, -2.416, 0.401, 0.029, 0.026, 0.011, 0.164, 0, 0.021 * s)
    for (let j = 0; j < 4; j++) {
      const y = 0.451 + j * 0.278
      a.box(blue, s * 1.173, y, -0.97, 0.467, 0.069, 0.578, 0.02)
      for (let k = -1; k <= 1; k++)
        a.box(edge, s * 1.363, y + 0.031, -0.966 + k * 0.146, 0.086, 0.018, 0.094)
    }
    for (const z of [-0.704, -1.221]) a.box(graphite, s * 1.22, 0.839, z, 0.082, 0.915, 0.069)
    a.tube(amber, 0.034, [
      [s * 1.104, 1.379, -0.634],
      [s * 1.263, 1.488, -0.663],
      [s * 1.263, 2.205, -0.721],
      [s * 1.222, 2.272, -0.847],
      [s * 1.116, 2.272, -0.98],
    ])
    a.box('#151c26', s * 0.889, 1.762, -0.457, 0.181, 0.133, 0.08, 0.03)
    a.box('#ed4923', s * 0.889, 1.769, -0.414, 0.153, 0.099, 0.014)
  }
  a.rod(blue, [0.88, 1.311, -0.471], [0.88, 2.616, -0.471], 0.121, 0.121, 14)
  a.tube(graphite, 0.089, [
    [0.88, 2.532, -0.471],
    [0.88, 2.89, -0.456],
    [0.876, 3.012, -0.411],
    [0.803, 3.044, -0.313],
  ])
  a.rod(black, [0.824, 3.034, -0.34], [0.791, 3.049, -0.291], 0.086)
  a.rod(black, [-0.862, 3.057, -1.012], [-0.862, 3.144, -1.012], 0.124, 0.119, 16)
  a.rod(orange, [-0.862, 3.144, -1.012], [-0.862, 3.253, -1.012], 0.1, 0.092, 16)
  a.rod(lemon, [-0.862, 3.252, -1.012], [-0.862, 3.265, -1.012], 0.094, 0.091, 16)
  a.mesh(front, material, 'Cab, engine cover and safety steps')
  a.box(cream, 0, 0, -0.097, 0.071, 0.086, 0.03)
  const beacon = a.mesh(front, material, 'Amber beacon')
  beacon.position.set(-0.862, 3.196, -1.012)
  a.box(glass, 0, 2.465, -2.325, 2.114, 0.997, 0.026, 0, 0.148)
  for (const s of sides) a.box(glass, s * 1.102, 2.486, -0.964, 0.017, 0.886, 0.484)
  const pane = a.mesh(
    front,
    new T.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.203,
      depthWrite: false,
    }),
    'Windscreen',
  )
  pane.castShadow = false
  return beacon
}

function operator(cab: T.Group, material: T.Material) {
  const a = new Batch()
  const suit = '#194764',
    red = '#db5422',
    dark = '#632318',
    vest = '#ffc72e'
  a.box(black, 0, 2.021, 0.258, 0.53, 0.768, 0.149, 0.065, 0.14)
  a.box(blue, 0, 1.783, 0.025, 0.567, 0.17, 0.581, 0.065)
  a.oval(suit, 0, 1.964, 0.041, 0.243, 0.215, 0.186)
  a.oval(vest, 0, 2.13, 0.048, 0.244, 0.251, 0.201)
  for (const side of sides) {
    const x = side * 0.261
    a.box(graphite, x, 1.917, -0.069, 0.115, 0.214, 0.398, 0.043)
    a.rod(suit, [side * 0.114, 1.943, 0.043], [side * 0.144, 1.871, -0.292], 0.094, 0.084)
    a.rod(black, [side * 0.144, 1.887, -0.291], [side * 0.14, 1.619, -0.496], 0.092, 0.066)
    a.rod(cream, [side * 0.077, 2.02, -0.128], [side * 0.111, 2.306, -0.078], 0.018)
    a.rod(suit, [side * 0.191, 2.227, 0.035], [side * 0.263, 2.092, -0.118], 0.082, 0.07)
    a.oval(suit, side * 0.263, 2.092, -0.118, 0.073, 0.071, 0.068)
  }
  a.mesh(cab, material, 'Operator seat and safety vest')

  a.rod(blue, [0, 2.028, -0.563], [0, 2.222, -0.393], 0.049)
  a.mesh(cab, material, 'Column')
  a.add(black, new T.TorusGeometry(0.22, 0.026, 8, 22), 0, 0, 0)
  const column = group(cab, 0, 2.222, -0.393)
  column.rotation.x = -0.669
  for (let j = 0; j < 3; j++) {
    const angle = (PI * j * 2) / 3 + PI / 2
    a.rod(black, [0, 0, 0], [0.217 * cos(angle), 0.217 * sin(angle), 0], 0.016)
  }
  a.rod(cyan, [0, 0, -0.026], [0, 0, 0.025], 0.067)
  for (const s of sides) a.oval(graphite, s * 0.217, 0, 0.009, 0.065, 0.066, 0.063)
  const wheel = a.mesh(column, material, 'Steering wheel and gloves')
  const arms = sides.map((side) => {
    a.rod(suit, [0, 0, 0], [0, 0.698, 0], 0.067, 0.057)
    a.rod(vest, [0, 0.698, 0], [0, 0.821, 0], 0.061)
    a.rod(graphite, [0, 0.821, 0], [0, 1, 0], 0.057)
    const arm = a.mesh(cab, material, 'Sleeve')
    arm.position.set(side * 0.263, 2.092, -0.118)
    return arm
  })
  const head = group(cab, 0, 2.525, -0.036)
  a.oval(red, 0, 0, 0, 0.298, 0.26, 0.245)
  a.oval('#f57825', 0, 0.042, -0.107, 0.254, 0.197, 0.155)
  a.oval(cream, 0, -0.137, -0.108, 0.214, 0.128, 0.142)
  for (const side of sides) {
    const cheek = side * 0.209
    a.oval(cream, cheek, -0.067, -0.089, 0.104, 0.119, 0.127)
    a.oval('#ff9633', side * 0.262, 0.004, -0.029, 0.054, 0.068, 0.101)
    a.oval(cream, side * 0.259, 0.182, -0.055, 0.084, 0.132, 0.089)
    a.oval(dark, side * 0.27, 0.192, -0.089, 0.061, 0.099, 0.075)
    a.oval(dark, side * 0.127, -0.062, -0.206, 0.085, 0.093, 0.056)
    a.oval(cream, side * 0.128, 0.034, -0.224, 0.056, 0.026, 0.03)
    a.oval(cream, side * 0.05, -0.121, -0.236, 0.081, 0.062, 0.067)
  }
  a.oval(black, 0, -0.104, -0.301, 0.052, 0.032, 0.025)
  a.oval('#dd7922', 0, 0.16, 0.006, 0.302, 0.192, 0.278)
  a.oval(amber, 0, 0.211, 0.01, 0.286, 0.171, 0.269)
  a.oval(lemon, 0, 0.148, -0.134, 0.305, 0.033, 0.243)
  a.add(lemon, new T.TorusGeometry(0.194, 0.022, 6, 20, PI).rotateY(PI / 2), 0, 0.182, -0.009)
  a.box(cream, 0, 0.229, -0.269, 0.121, 0.058, 0.017, 0.006, 0.334)
  a.box(orange, 0, 0.229, -0.282, 0.089, 0.024, 0.009, 0.003, 0.334)
  a.mesh(head, material, 'Red panda operator')
  for (const side of sides) {
    a.oval('#130d17', side * 0.126, 0, -0.259, 0.043, 0.055, 0.027)
    a.oval('#ffffff', side * 0.123 + 0.009, 0.021, -0.283, 0.014, 0.016, 0.008)
  }
  const eyes = a.mesh(head, material, 'Eyes')
  eyes.position.y = -0.05

  const grip = v3(0, 0, 0)
  return (s: Pose, time: number) => {
    wheel.rotation.z = s.articulation * 1.23
    for (let i = 0; i < 2; i++) {
      grip
        .set(sides[i] * 0.217, 0, 0.009)
        .applyQuaternion(wheel.quaternion)
        .applyQuaternion(column.quaternion)
        .add(column.position)
        .sub(arms[i].position)
      arms[i].scale.y = grip.length()
      arms[i].quaternion.setFromUnitVectors(up, grip.normalize())
    }
    head.rotation.set(
      0.023 * cos(2 * time) + 0.08 * s.tip,
      s.articulation * 0.503 +
        0.488 * s.tip +
        0.084 * cos(1.266 * time) +
        T.MathUtils.clamp(-s.speed * 0.31, 0, 1.08),
      0.044 * sin(time * 1.577),
    )
    eyes.scale.y = 1 - 0.956 * Math.max(0, 1 - Math.abs((time % 4.91) - 1.073) / 0.103)
  }
}

/** Host disposes the generated scene meshes and materials. Ground origin is
 * under the bed centre, forward -Z, distances in metres, angles in radians. */
export function createHauler(scene: T.Scene) {
  const root = group(scene)
  const front = group(root, 0, 0, -2.93)
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.077 })
  const wheelsAndRams = runningGear(root, front, material)
  const beacon = cabShell(front, material)
  const driver = operator(group(front, -0.568, -0.025, -1.575), material)
  const tip = dumpBody(root, material)
  function update(s: Pose, time: number) {
    root.position.copy(s.position)
    root.rotation.y = s.heading
    front.rotation.y = s.articulation
    beacon.rotation.y = time * 9
    wheelsAndRams(s)
    driver(s, time)
    tip(s)
  }
  return { root, update }
}
