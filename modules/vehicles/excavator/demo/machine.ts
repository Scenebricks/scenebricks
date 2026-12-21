import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Pose = {
  position: T.Vector3
  heading: number
  slew: number
  boom: number
  stick: number
  bucket: number
  leftTravel: number
  rightTravel: number
  load: number
}

const { PI, sin, cos } = Math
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
const axle = v3(1, 0, 0)
function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

function tracks(root: T.Group, material: T.Material) {
  const a = new Batch()
  const radius = 0.375,
    run = 2.74,
    count = 46,
    loop = 2 * (run + PI * radius),
    pitch = loop / count
  const matrix = new T.Matrix4()
  // Drive each chain round the two idlers, with grouser bars facing out.
  a.box(blue, 0, 0, 0, 0.577, 0.059, pitch * 0.88)
  a.box(edge, 0, 0.04, -0.042, 0.535, 0.029, 0.019)
  a.box(graphite, 0, 0.04, 0.043, 0.558, 0.026, 0.02)
  a.box(black, 0, -0.04, 0, 0.17, 0.054, pitch)
  const shoes = new T.InstancedMesh(a.bake(), material, 2 * count)
  shoes.name = 'Steel track shoes'
  shoes.castShadow = shoes.receiveShadow = true
  shoes.instanceMatrix.setUsage(T.DynamicDrawUsage)
  shoes.boundingSphere = new T.Sphere(v3(0, 0.43, 0), 2.4)
  root.add(shoes)
  const drives: T.Mesh[] = []
  for (const s of sides) {
    const x = 0.985 * s
    const axlePart = (color: string, y: number, z: number, r: number, face: number, width: number) => {
      a.rod(color, [x + s * (face - width), y, z], [x + s * face, y, z], r, r, r > 0.21 ? 26 : 12)
    }
    axlePart(rubber, 0.43, 0, 0.322, 0.19, 0.38)
    axlePart(black, 0.43, 0, 0.284, 0.204, 0.024)
    for (let i = 0; i < 8; i++) {
      const angle = (i * PI) / 4
      axlePart(edge, 0.43 + 0.167 * cos(angle), 0.167 * sin(angle), 0.018, 0.269, 0.022)
      axlePart(graphite, 0.43 + 0.211 * cos(angle), 0.211 * sin(angle), 0.042, 0.26, 0.027)
    }
    axlePart(blue, 0.43, 0, 0.249, 0.249, 0.058)
    axlePart(graphite, 0.43, 0, 0.154, 0.264, 0.02)
    axlePart(edge, 0.43, 0, 0.133, 0.275, 0.03)
    axlePart(blue, 0.43, 0, 0.106, 0.284, 0.016)
    a.box(amber, x + s * 0.287, 0.433, 0.072, 0.008, 0.022, 0.042)
    // The sprocket rotates in its own frame about the rear drive axle.
    const drive = a.mesh(root, material, 'Travel motor')
    drive.geometry.translate(0, -0.43, 0)
    drive.position.set(0, 0.43, run / 2)
    drives.push(drive)
  }
  a.box(black, 0, 0.46, 0, 1.63, 0.326, 1.98, 0.069)
  a.rod(graphite, [0, 0.572, 0], [0, 0.842, 0], 0.896, 0.816, 32)
  a.rod(edge, [0, 0.842, 0], [0, 0.891, 0], 0.774, 0.774, 32)
  a.rod(deep, [0, 0.89, 0], [0, 0.987, 0], 0.79, 0.79, 32)
  for (const s of sides) {
    const x = 0.985 * s
    a.box(deep, x, 0.44, 0, 0.358, 0.55, run, 0.09)
    a.box(graphite, x, 0.453, 0, 0.413, 0.277, run - 0.03, 0.034)
    a.box(blue, x + s * 0.204, 0.54, 0, 0.03, 0.079, run - 0.45)
    a.box(black, x, 0.789, 0, 0.418, 0.066, run + 0.051)
    a.box(black, x, 0.07, 0, 0.43, 0.063, run + 0.051)
    for (let i = 0; i < 7; i++) {
      const z = (i - 3) * 0.328
      a.rod(black, [x, 0.245, z], [x + s * 0.216, 0.245, z], 0.151, 0.151, 16)
      a.rod(blue, [x + s * 0.212, 0.245, z], [x + s * 0.228, 0.245, z], 0.109)
      a.rod(edge, [x + s * 0.223, 0.245, z], [x + s * 0.237, 0.245, z], 0.049)
      a.rod(black, [x, 0.655, z], [x + s * 0.204, 0.655, z], 0.085)
    }
    let inner = -0.185
    for (const [r, face, color] of [
      [0.329, 0.19, black],
      [0.292, 0.226, blue],
      [0.223, 0.238, graphite],
      [0.163, 0.255, edge],
      [0.144, 0.271, blue],
      [0.051, 0.286, chrome],
    ] as const) {
      a.rod(color, [x + s * inner, 0.43, -run / 2], [x + s * face, 0.43, -run / 2], r, r, 24)
      inner = face - 0.006
    }
    a.box(graphite, x + s * 0.229, 0.421, -0.73, 0.05, 0.124, 1.31, 0.012)
    for (const z of [-0.96, -0.78, -0.589]) a.box(edge, x + s * 0.257, 0.421, z, 0.013, 0.03, 0.11)
  }
  a.mesh(root, material, 'Crawler frame, return rollers and slew ring')
  let previousLeft = NaN,
    previousRight = NaN
  return (state: Pose) => {
    if (state.leftTravel === previousLeft && state.rightTravel === previousRight) return
    previousLeft = state.leftTravel
    previousRight = state.rightTravel
    for (let side = 0; side < 2; side++) {
      const travel = side ? state.rightTravel : state.leftTravel
      drives[side].rotation.x = -travel / radius
      for (let i = 0; i < count; i++) {
        const d = T.MathUtils.euclideanModulo(i * pitch + travel, loop)
        const bottom = d >= loop / 2,
          t = bottom ? d - loop / 2 : d,
          direction = bottom ? -1 : 1
        const round = Math.max(0, (t - run) / radius)
        matrix.makeRotationX(-round - (bottom ? PI : 0))
        matrix.setPosition(
          sides[side] * 0.985,
          0.43 + direction * radius * cos(round),
          direction * (run / 2 - Math.min(t, run) - radius * sin(round)),
        )
        shoes.setMatrixAt(side * count + i, matrix)
      }
    }
    shoes.instanceMatrix.needsUpdate = true
  }
}

function housework(house: T.Group, material: T.Material) {
  const a = new Batch()
  a.box(graphite, 0, 1.054, 0.303, 2.411, 0.228, 3.005, 0.094)
  a.box(amber, 0, 1.183, 0.236, 2.457, 0.153, 2.91, 0.073)
  a.box(orange, 0, 1.117, 0.17, 2.453, 0.054, 2.89, 0.026)
  // Rounded rear counterweight with recessed cooling grille and reflectors.
  a.box(black, 0, 1.239, 1.188, 2.44, 0.481, 1.491, 0.203)
  a.box(amber, 0, 1.7, 1.165, 2.483, 0.962, 1.58, 0.221)
  a.box(graphite, 0.103, 2.101, 1.042, 1.733, 0.226, 1.215, 0.093)
  a.box(blue, 0.094, 2.206, 1.076, 1.441, 0.063, 0.96, 0.028)
  for (let j = 0; j < 10; j++) a.box(black, -0.352 + 0.107 * j, 2.235, 1.089, 0.049, 0.016, 0.779)
  a.box(deep, 0, 1.751, 1.933, 1.556, 0.47, 0.102, 0.043)
  for (let j = 0; j < 6; j++) a.box(blue, 0, 1.574 + j * 0.066, 1.983, 1.452, 0.034, 0.035)
  a.box(black, 0, 1.746, 2.001, 0.751, 0.405, 0.03, 0.013)
  // Geometric OM badge.
  a.box(cream, -0.175, 1.74, 2.02, 0.214, 0.222, 0.012)
  a.box(black, -0.175, 1.74, 2.03, 0.114, 0.126, 0.012)
  for (const side of sides) {
    a.box(cream, 0.117 + side * 0.126, 1.74, 2.02, 0.057, 0.22, 0.014)
    a.box(cream, 0.117 + side * 0.054, 1.788, 2.02, 0.056, 0.139, 0.014, 0, 0, 0, -side * 0.849)
    const x = side * 1.202
    a.box(graphite, x, 1.731, 1.067, 0.115, 0.568, 0.924, 0.051)
    for (let j = 0; j < 6; j++)
      a.box(deep, x + side * 0.059, 1.742, 0.786 + j * 0.115, 0.013, 0.424, 0.065, 0, -0.18)
    for (let j = 0; j < 3; j++)
      a.box(amber, x + side * 0.066, 1.975, 1.325 + j * 0.061, 0.025, 0.081, 0.033, 0, -0.23)
    a.box(graphite, side * 0.919, 1.723, 1.927, 0.2, 0.277, 0.085, 0.04)
    a.box('#f74424', side * 0.919, 1.766, 1.973, 0.16, 0.091, 0.03, 0.014)
    a.box(cream, side * 0.919, 1.665, 1.973, 0.16, 0.049, 0.03, 0.014)
    a.box(black, side * 0.724, 1.357, 1.929, 0.578, 0.116, 0.041, 0.015)
    for (let j = 0; j < 6; j++)
      a.box(lemon, side * (0.495 + j * 0.09), 1.357, 1.954, 0.046, 0.114, 0.011, 0, 0, 0, side * 0.478)
    // Pin bosses on the rising front pedestal.
    a.plate(
      orange,
      side * 0.235,
      0.082,
      [
        [0.014, 1.24],
        [-0.417, 1.62],
        [-0.664, 1.61],
        [-0.937, 1.24],
      ],
      0.022,
    )
    a.rod(graphite, [side * 0.21, 1.48, -0.55], [side * 0.301, 1.48, -0.55], 0.136)
    a.rod(edge, [side * 0.284, 1.48, -0.55], [side * 0.322, 1.48, -0.55], 0.086)
    a.rod(blue, [side * 0.16, 1.336, -1.201], [side * 0.355, 1.336, -1.201], 0.084)
  }
  a.box(amber, 0.765, 1.524, -0.257, 0.941, 0.638, 1.829, 0.086)
  a.box(graphite, 0.763, 1.823, -0.235, 0.961, 0.17, 1.744, 0.071)
  a.box(graphite, 1.235, 1.553, -0.265, 0.028, 0.343, 1.409, 0.013)
  a.box(amber, 1.247, 1.549, -0.265, 0.026, 0.315, 1.376, 0.012)
  a.box(black, 1.265, 1.572, 0.253, 0.019, 0.054, 0.162)
  a.rod(black, [0.811, 1.901, 0.194], [0.811, 1.95, 0.194], 0.139, 0.139, 16)
  for (const x of [0.535, 0.995]) {
    a.box(black, x, 1.608, -1.165, 0.262, 0.19, 0.067, 0.03)
    a.box('#efffff', x, 1.617, -1.204, 0.206, 0.112, 0.027, 0.012)
  }
  a.rod(black, [0.81, 2.132, 1.253], [0.81, 2.363, 1.253], 0.124, 0.099)
  a.tube(blue, 0.061, [
    [0.81, 2.352, 1.253],
    [0.81, 2.522, 1.253],
    [0.81, 2.605, 1.289],
    [0.81, 2.635, 1.384],
  ])
  a.rod(black, [0.81, 2.637, 1.378], [0.81, 2.645, 1.404], 0.055)
  a.tube(edge, 0.025, [
    [1.105, 1.858, -0.952],
    [1.105, 2.2, -0.933],
    [1.105, 2.243, -0.834],
    [1.105, 2.243, 0.043],
    [1.105, 2.2, 0.118],
    [1.105, 1.872, 0.13],
  ])
  a.mesh(house, material, 'Counterweight, service deck and pivot')
}

function cabin(house: T.Group, material: T.Material) {
  const a = new Batch()
  const cab = group(house, -0.813, 0, -0.384)
  a.box(black, 0, 1.35, -0.066, 0.926, 0.213, 1.488, 0.072)
  a.box(graphite, 0, 1.524, 0.052, 0.869, 0.287, 1.211, 0.057)
  a.box(blue, 0, 1.557, -0.626, 0.892, 0.24, 0.344, 0.037)
  a.box(black, 0, 2.283, 0.617, 0.913, 1.581, 0.131, 0.048)
  a.box(graphite, 0, 3.029, -0.013, 1.001, 0.156, 1.537, 0.062)
  a.box(amber, 0, 3.11, -0.011, 1.017, 0.081, 1.517, 0.038)
  a.box(black, 0, 3.152, -0.006, 0.738, 0.029, 0.895, 0.013)
  for (let j = 0; j < 5; j++) a.box(blue, 0, 3.168, -0.31 + j * 0.154, 0.781, 0.025, 0.036)
  for (const side of sides) {
    const x = side * 0.409
    a.plate(
      black,
      x,
      0.084,
      [
        [-0.845, 1.472],
        [-0.831, 1.909],
        [-0.686, 2.51],
        [-0.5, 3.001],
        [-0.408, 3.001],
        [-0.609, 2.443],
        [-0.743, 1.885],
        [-0.742, 1.498],
      ],
      0.009,
    )
    a.box(black, x, 2.018, -0.134, 0.069, 0.048, 1.281)
    a.box(blue, x, 1.791, -0.108, 0.071, 0.434, 1.163, 0.029)
    a.box(graphite, x, 2.273, 0.427, 0.099, 1.543, 0.15, 0.037)
    a.box(black, x * 0.766, 3.012, -0.782, 0.275, 0.161, 0.164, 0.048)
    a.box(cream, x * 0.766, 3.016, -0.865, 0.21, 0.103, 0.032, 0.014)
    a.box(amber, x * 0.766, 2.969, -0.871, 0.216, 0.028, 0.033)
    a.box(black, x * 0.56, 2.713, 0.547, 0.319, 0.271, 0.037)
  }
  a.box(blue, -0.469, 1.742, -0.067, 0.044, 0.337, 1.21, 0.019)
  a.box(black, -0.486, 1.825, 0.36, 0.025, 0.091, 0.15)
  a.box(edge, -0.495, 1.846, 0.36, 0.022, 0.031, 0.141)
  // Fleet number and high-visibility chevrons on the near side.
  a.box(graphite, -0.495, 1.753, -0.203, 0.011, 0.243, 0.732)
  a.box(cream, -0.505, 1.749, -0.465, 0.009, 0.173, 0.039)
  a.box(cream, -0.506, 1.797, -0.488, 0.009, 0.035, 0.066, 0, -0.609)
  for (const y of [1.677, 1.75, 1.82]) a.box(cream, -0.506, y, -0.326, 0.01, 0.033, 0.16)
  for (const s of sides) a.box(cream, -0.506, 1.75 + s * 0.036, -0.326 + s * 0.062, 0.009, 0.078, 0.037)
  for (let j = 0; j < 3; j++)
    a.box(j === 0 ? orange : lemon, -0.507, 1.749, -0.121 + 0.088 * j, 0.01, 0.189, 0.045, 0, 0.335)
  a.box(orange, -0.494, 1.604, -0.084, 0.013, 0.022, 1.064)
  a.box(graphite, -0.47, 1.249, -0.319, 0.185, 0.077, 0.965, 0.024)
  for (let i = 0; i < 9; i++) a.box(edge, -0.524, 1.29, -0.711 + i * 0.096, 0.063, 0.009, 0.023)
  a.tube(chrome, 0.019, [
    [-0.412, 1.631, 0.476],
    [-0.498, 1.707, 0.476],
    [-0.498, 2.783, 0.476],
    [-0.413, 2.834, 0.476],
  ])
  a.tube(black, 0.016, [
    [-0.334, 2.911, -0.581],
    [-0.55, 2.855, -0.738],
    [-0.611, 2.717, -0.741],
  ])
  a.box(graphite, -0.614, 2.665, -0.744, 0.126, 0.225, 0.062, 0.029)
  a.box('#90b0c4', -0.614, 2.666, -0.711, 0.104, 0.204, 0.017, 0.008)
  a.box(graphite, 0, 1.789, -0.611, 0.588, 0.252, 0.228, 0.064)
  a.box(black, 0.203, 2.059, -0.574, 0.245, 0.183, 0.067, 0.024, -0.195)
  a.box('#4ac5cf', 0.201, 2.071, -0.54, 0.195, 0.122, 0.015, 0, -0.195)
  a.rod(black, [0.31, 3.13, 0.458], [0.31, 3.226, 0.458], 0.085, 0.085, 15)
  a.rod(orange, [0.31, 3.226, 0.458], [0.31, 3.35, 0.458], 0.073, 0.063, 15)
  a.rod(lemon, [0.31, 3.35, 0.458], [0.31, 3.36, 0.458], 0.066, 0.059, 15)
  a.mesh(cab, material, 'Safety cage, cab steps and work lights')
  a.box(cream, 0, 0, -0.072, 0.037, 0.098, 0.023)
  const beacon = a.mesh(cab, material, 'Warning beacon')
  beacon.position.set(0.31, 3.285, 0.458)
  a.box('#a4e3f7', 0, 2.223, -0.724, 0.735, 1.023, 0.017, 0, 0.236)
  a.box('#a4e3f7', 0, 2.807, -0.56, 0.729, 0.382, 0.017, 0, 0.351)
  const glass = a.mesh(
    cab,
    new T.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.215,
      depthWrite: false,
      roughness: 0.28,
    }),
    'Windscreen',
  )
  glass.castShadow = false
  const animate = operator(cab, material)
  return (s: Pose, time: number) => {
    animate(s, time)
    beacon.rotation.y = time * 9
  }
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
  const levers = sides.map((side) => {
    a.rod(chrome, [0, 0, 0], [0, 0.148, 0], 0.018)
    a.rod(black, [0, 0.128, 0], [0, 0.219, 0], 0.035)
    a.rod(orange, [0, 0.188, 0], [0, 0.209, 0], 0.039)
    a.oval(graphite, 0, 0.153, 0, 0.069, 0.063, 0.072)
    a.rod(suit, [0, 0.129, 0.126], [0, 0.15, 0.039], 0.068, 0.057)
    const stick = a.mesh(cab, material, 'Joystick')
    stick.position.set(side * 0.261, 1.977, -0.245)
    return stick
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
  return (s: Pose, time: number) => {
    head.rotation.set(
      (s.boom - 0.77) * 0.42 + 0.023 * sin(time * 2.09),
      -0.105 + 0.104 * sin(time * 1.46),
      0.027 * cos(time * 1.88),
    )
    eyes.scale.y = 1 - 0.937 * Math.max(0, 1 - Math.abs((time % 4.577) - 1.795) / 0.099)
    levers[0].rotation.set((s.stick + 1.52) * 0.276, 0, 0.193 * sin(s.slew))
    levers[1].rotation.set((s.boom - 0.55) * 0.413, 0, -(s.bucket + 0.81) * 0.122)
  }
}

// Telescopic ram in the joint's YZ plane. A pair of lift cylinders shares one
// transform. Only the chrome piston scales so the glands stay a fixed width.
function ram(
  parent: T.Group,
  material: T.Material,
  xs: number[],
  start: Point,
  length: number,
  r: number,
) {
  const a = new Batch()
  const pivot = group(parent, ...start)
  for (const x of xs) {
    a.rod(graphite, [x, 0, 0], [x, 0.13, 0], r * 0.83)
    a.rod(amber, [x, 0.077, 0], [x, length, 0], r)
    a.rod(orange, [x, length - 0.083, 0], [x, length - 0.043, 0], r * 1.052)
    a.rod(graphite, [x, length - 0.043, 0], [x, length + 0.027, 0], r * 1.074)
    a.rod(black, [x, 0.202, r], [x, length - 0.147, r], 0.014)
    a.rod(blue, [x, 0.146, r], [x, 0.236, r], 0.021)
  }
  a.mesh(pivot, material, 'Hydraulic barrel')
  for (const x of xs) a.rod(chrome, [x, 0, 0], [x, 1, 0], r * 0.619)
  const shaft = a.mesh(pivot, material, 'Hydraulic piston')
  const delta = new T.Vector3()
  return (end: T.Vector3) => {
    delta.subVectors(end, pivot.position)
    pivot.rotation.x = Math.atan2(delta.z, delta.y)
    shaft.scale.y = delta.length()
  }
}

function pin(a: Batch, y: number, z: number, width: number, r: number) {
  a.rod(graphite, [-width, y, z], [width, y, z], r, r, 18)
  for (const s of sides) {
    a.rod(edge, [s * width, y, z], [s * (width + 0.024), y, z], r * 0.698, r * 0.695, 16)
    a.rod(blue, [s * (width + 0.022), y, z], [s * (width + 0.034), y, z], r * 0.34, r * 0.34, 6)
  }
}

// Flexible black hose across a joint. Animate as short instanced segments so
// lifting or crowding the arm never rebuilds a buffer or material.
function hose(parent: T.Group, material: T.Material, x: number, from: Point, out: Point, slack: Point) {
  const a = new Batch()
  const steps = 12
  for (const dx of [-0.036, 0.036]) a.rod(deep, [dx, -0.065, 0], [dx, 1.065, 0], 0.018, 0.018, 7)
  const mesh = new T.InstancedMesh(a.bake(), material, steps)
  parent.add(mesh)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.name = 'Hydraulic lines'
  mesh.castShadow = true
  const cursor = new T.Object3D(),
    pt = new T.Vector3(),
    p0 = v3(...from),
    p1 = v3(...out),
    p2 = v3(...slack),
    curve = new T.CubicBezierCurve3(p0, p1, p2, v3(0, 0, 0))
  return (to: T.Vector3) => {
    curve.v3.copy(to)
    cursor.position.copy(p0)
    for (let i = 0; i < steps; i++) {
      curve.getPoint((i + 1) / steps, pt)
      const dy = pt.y - cursor.position.y,
        dz = pt.z - cursor.position.z
      cursor.position.x = x
      cursor.rotation.x = Math.atan2(dz, dy)
      cursor.scale.y = Math.hypot(dy, dz)
      cursor.updateMatrix()
      mesh.setMatrixAt(i, cursor.matrix)
      cursor.position.copy(pt)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}

function arms(house: T.Group, material: T.Material) {
  const a = new Batch()
  const boom = group(house, 0, 1.48, -0.55)
  const stick = group(boom, 0, 0, -3.6)
  const bucket = group(stick, 0, 0, -2.6)
  const beam: [number, number][] = [
    [0.073, -0.104],
    [0.109, 0.152],
    [-1.156, 0.971],
    [-1.529, 1.019],
    [-1.805, 0.997],
    [-3.612, 0.149],
    [-3.68, 0.085],
    [-3.691, -0.076],
    [-3.553, -0.142],
    [-1.753, 0.363],
    [-1.438, 0.364],
    [-0.077, -0.144],
  ]
  a.plate(amber, 0, 0.384, beam, 0.022)
  a.plate(
    orange,
    0,
    0.381,
    [
      [-0.032, -0.141],
      [-1.449, 0.357],
      [-1.753, 0.357],
      [-3.582, -0.154],
      [-3.538, -0.096],
      [-1.7, 0.417],
      [-1.427, 0.416],
    ],
    0.008,
  )
  a.plate(
    amber,
    0,
    0.225,
    [
      [-1.057, 0.807],
      [-1.309, 1.191],
      [-1.493, 1.177],
      [-1.58, 0.838],
    ],
    0.019,
  )
  for (const side of sides) {
    const x = 0.196 * side
    a.plate('#ffbd18', x, 0.012, [
      [-0.289, 0.214],
      [-1.192, 0.912],
      [-1.531, 0.917],
      [-1.016, 0.703],
    ])
    a.plate(black, x, 0.013, [
      [-1.819, 0.931],
      [-2.954, 0.406],
      [-2.834, 0.217],
      [-1.819, 0.524],
    ])
    for (let i = 0; i < 4; i++)
      a.box(
        lemon,
        x + side * 0.012,
        0.651 - 0.032 * i,
        -1.927 - 0.098 * i,
        0.012,
        0.242 - 0.018 * i,
        0.053,
        0,
        0.139,
      )
    a.rod(cream, [x + side * 0.012, 0.54, -2.363], [x + side * 0.012, 0.36, -2.814], 0.023)
    a.rod(graphite, [x, 0.596, -1.559], [x + side * 0.126, 0.596, -1.559], 0.111)
    a.rod(edge, [x, 0.596, -1.559], [x + side * 0.151, 0.596, -1.559], 0.075)
    a.rod(blue, [x, 0.596, -1.559], [x + side * 0.164, 0.596, -1.559], 0.032)
    a.tube(black, 0.024, [
      [x * 0.686, 0.278, -0.076],
      [x * 0.686, 0.814, -0.753],
      [x * 0.686, 1.064, -1.241],
      [x * 0.686, 1.064, -1.742],
      [x * 0.686, 0.611, -2.794],
      [x * 0.686, 0.426, -3.113],
    ])
  }
  for (const z of [-1.124, -1.781, -2.582])
    a.box(
      blue,
      0,
      z === -1.124 ? 1.022 : 1.083 + (z + 1.78) * 0.437,
      z,
      0.341,
      0.068,
      0.059,
      0,
      z === -1.124 ? -0.423 : 0.425,
    )
  a.box(black, 0, 0.342, -1.793, 0.294, 0.142, 0.225, 0.043, 0.37)
  a.box(cream, 0, 0.298, -1.906, 0.254, 0.074, 0.056, 0.016, 0.37)
  pin(a, 1.094, -1.39, 0.141, 0.105)
  pin(a, 0, -3.6, 0.251, 0.146)
  a.mesh(boom, material, 'Boom')
  a.plate(
    amber,
    0,
    0.295,
    [
      [0.399, 0.215],
      [0.366, 0.369],
      [0.242, 0.436],
      [-0.497, 0.249],
      [-2.561, 0.116],
      [-2.696, 0.063],
      [-2.673, -0.068],
      [-2.55, -0.108],
      [-0.29, -0.244],
      [0.126, -0.219],
    ],
    0.017,
  )
  for (const side of sides) {
    a.plate(orange, side * 0.153, 0.014, [
      [-0.289, -0.232],
      [-1.95, -0.14],
      [-1.98, -0.083],
      [-0.294, -0.136],
    ])
    a.plate(graphite, side * 0.157, 0.023, [
      [-1.927, 0.143],
      [-2.597, 0.102],
      [-2.56, -0.113],
      [-2.053, -0.13],
    ])
    a.plate(amber, side * 0.107, 0.042, [
      [-0.253, 0.222],
      [-0.306, 0.433],
      [-0.462, 0.431],
      [-0.552, 0.227],
    ])
    a.tube(graphite, 0.024, [
      [side * 0.101, 0.276, -0.581],
      [side * 0.101, 0.256, -1.109],
      [side * 0.101, 0.204, -1.862],
      [side * 0.139, 0.081, -2.03],
    ])
  }
  pin(a, 0.289, 0.289, 0.166, 0.106)
  pin(a, 0.351, -0.382, 0.148, 0.085)
  pin(a, 0, -2.03, 0.217, 0.102)
  pin(a, 0, -2.6, 0.281, 0.136)
  a.mesh(stick, material, 'Stick')
  const raise = ram(house, material, [-0.258, 0.258], [0, 1.336, -1.201], 1.03, 0.09)
  const crowd = ram(boom, material, [0], [0, 1.094, -1.39], 1.616, 0.097)
  const curl = ram(stick, material, [0], [0, 0.351, -0.382], 1.324, 0.081)
  const pressure = hose(
    boom,
    material,
    0.139,
    [0, 0.426, -3.113],
    [0, 0.691, -3.542],
    [0, 0.684, -4.047],
  )
  const feed = hose(house, material, 0.09, [0, 1.402, -0.067], [0, 2.128, -0.074], [0, 2.198, -0.707])
  const linkage = bellCrank(stick, material)
  const load = scoop(bucket, material)
  const target = v3(0, 0, 0)
  return (s: Pose) => {
    boom.rotation.x = s.boom
    stick.rotation.x = s.stick
    bucket.rotation.x = s.bucket
    raise(target.set(0, 0.596, -1.559).applyQuaternion(boom.quaternion).add(boom.position))
    crowd(target.set(0, 0.289, 0.289).applyQuaternion(stick.quaternion).add(stick.position))
    curl(linkage(s.bucket))
    pressure(target.set(0, 0.276, -0.581).applyQuaternion(stick.quaternion).add(stick.position))
    feed(target.set(0, 0.278, -0.076).applyQuaternion(boom.quaternion).add(boom.position))
    load(s.load)
  }
}

// Two rigid links meet at the intersection of two circles. Choose the outer
// intersection so curling the bucket does not flip the linkage through the stick.
function bellCrank(stick: T.Group, material: T.Material) {
  const short = 0.49,
    long = 0.511
  // Independent bars rotate about the fixed stick pin and moving dogbone pin.
  const link = (radius: number, x: number, color: string) => {
    const b = new Batch()
    for (const s of sides) {
      b.box(color, s * x, radius / 2, 0, 0.058, radius, 0.109, 0.017)
      if (color === amber) b.box(orange, s * (x + 0.031), radius / 2, 0, 0.012, 0.296, 0.043)
    }
    if (color === amber) pin(b, radius, 0, 0.256, 0.093)
    return b.mesh(stick, material, 'Bucket linkage')
  }
  const first = link(long, 0.193, amber),
    second = link(short, 0.134, blue)
  first.position.z = -2.03
  const mount = v3(0, 0, 0)
  return (angle: number) => {
    mount.set(0, 0.32, -0.24).applyAxisAngle(axle, angle)
    mount.z -= 2.6
    const dy = mount.y,
      dz = mount.z - first.position.z,
      d = Math.hypot(dy, dz)
    const along = (long * long - short * short + d * d) / (2 * d)
    const normal = Math.sqrt(Math.max(0, long * long - along * along))
    const cy = (dy * along - dz * normal) / d,
      cz = (dz * along + dy * normal) / d
    first.rotation.x = Math.atan2(cz, cy)
    second.position.set(0, cy, first.position.z + cz)
    second.rotation.x = Math.atan2(dz - cz, dy - cy)
    return second.position
  }
}

function scoop(bucket: T.Group, material: T.Material) {
  const a = new Batch()
  // Trace the open shell in the bucket's side elevation and form a single
  // curved band across its full width. The cutting edge faces local minus Y.
  const back: [number, number][] = [
    [-0.929, 0.074],
    [-0.637, 0.392],
    [-0.471, 0.529],
    [-0.313, 0.602],
    [-0.131, 0.603],
    [0.04, 0.523],
    [0.145, 0.368],
    [0.172, 0.167],
    [0.094, 0.017],
  ]
  const inside: [number, number][] = [
    [-0.026, 0.04],
    [0.073, 0.184],
    [0.049, 0.335],
    [-0.023, 0.445],
    [-0.15, 0.509],
    [-0.302, 0.505],
    [-0.426, 0.45],
    [-0.579, 0.316],
    [-0.863, 0.014],
  ]
  a.plate(graphite, 0, 1.062, [...back, ...inside], 0.011)
  for (const s of sides) {
    a.plate(
      blue,
      s * 0.554,
      0.068,
      [...back, [-0.147, -0.067], [-0.515, -0.078], [-0.797, -0.043], [-0.925, 0.006]],
      0.01,
    )
    a.plate(graphite, s * 0.589, 0.008, [
      [-0.07, 0.073],
      [-0.681, 0.002],
      [-0.57, 0.201],
      [-0.303, 0.444],
      [-0.048, 0.407],
    ])
    a.plate(edge, s * 0.589, 0.011, [
      [-0.854, -0.052],
      [-0.893, 0.029],
      [-0.84, 0.109],
      [-0.708, -0.041],
    ])
    a.plate(
      amber,
      s * 0.207,
      0.081,
      [
        [0.072, -0.027],
        [0.134, 0.186],
        [-0.154, 0.377],
        [-0.273, 0.402],
        [-0.361, 0.287],
        [-0.208, 0.104],
        [-0.052, -0.102],
      ],
      0.009,
    )
    a.rod(edge, [s * 0.579, 0.167, -0.284], [s * 0.608, 0.167, -0.284], 0.068)
    for (let i = 0; i < 3; i++)
      a.box(black, s * (0.126 + 0.138 * i), 0.264, -0.779, 0.064, 0.045, 0.434, 0, -0.821)
  }
  pin(a, 0.32, -0.24, 0.291, 0.112)
  a.box(blue, 0, 0.037, -0.897, 1.132, 0.102, 0.158, 0.023, -0.137)
  for (let i = -2; i <= 2; i++) {
    a.plate(
      edge,
      i * 0.244,
      0.134,
      [
        [-0.814, -0.017],
        [-1.09, 0],
        [-1.047, 0.051],
        [-0.926, 0.123],
        [-0.815, 0.091],
      ],
      0.006,
    )
    a.box(chrome, i * 0.244, 0.026, -1.059, 0.132, 0.024, 0.051, 0, -0.382)
    a.rod(graphite, [i * 0.244, 0.063, -0.886], [i * 0.244, 0.127, -0.886], 0.026, 0.026, 6)
  }
  a.mesh(bucket, material, 'Digging bucket')
  // The host meters the soil units. This mound shrinks into the bowl as it empties.
  const clod = (x: number, y: number, z: number, size: number, c: string) => {
    a.add(
      c,
      new T.DodecahedronGeometry(1)
        .scale(size, size * 0.79, size * 0.91)
        .rotateX(x * 28)
        .rotateZ(z * 9),
      x,
      y,
      z,
    )
  }
  a.oval('#744332', 0, 0.042, 0, 0.497, 0.288, 0.306)
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 5; i++) {
      const color = ['#985433', '#bc703d', '#91482a', '#703f2c', '#d28b4d'][(i + 3 * j) % 5]
      clod(
        (i - 2) * 0.181,
        -0.114 + 0.052 * cos(11 * i + 1.57 * j),
        0.143 * (j - 1),
        0.147 - 0.019 * sin(i + j),
        color,
      )
    }
  }
  const dirt = a.mesh(bucket, material, 'Excavated soil')
  return (units: number) => {
    dirt.visible = units > 0
    const fill = T.MathUtils.clamp(units / 12, 0, 1)
    dirt.position.set(0, 0.367 - 0.226 * fill, -0.371)
    dirt.scale.set(0.52 + 0.48 * fill, 0.29 + 0.71 * fill, 0.62 + 0.38 * fill)
  }
}

/** Host owns the scene and disposes its meshes, instances and materials. */
export function createMachine(scene: T.Scene) {
  const root = group(scene)
  const house = group(root)
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.61, metalness: 0.096 })
  housework(house, material)
  const drive = tracks(root, material)
  const operate = cabin(house, material)
  const animate = arms(house, material)
  function update(s: Pose, time: number) {
    root.position.copy(s.position)
    root.rotation.y = s.heading
    house.rotation.y = s.slew
    drive(s)
    operate(s, time)
    animate(s)
  }
  return { root, update }
}
