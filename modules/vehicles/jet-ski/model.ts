import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { JetState } from './index'

type Pose = Pick<
  JetState,
  | 'position'
  | 'heading'
  | 'pitch'
  | 'roll'
  | 'speed'
  | 'steering'
  | 'rider'
  | 'riderYaw'
  | 'time'
  | 'mode'
>
const ink = '#142339',
  rubber = '#283f50',
  sun = '#ffc62d',
  white = '#fffaf1',
  ice = '#3affe1',
  blue = '#176797',
  black = '#271728',
  fur = '#de5427',
  cream = '#ffefcb'
const pi = Math.PI
type Pt = [number, number, number]

/** Build a single vertex-colour batch for each moving part. */
function batch(parent: T.Object3D, name: string) {
  const group = new T.Group()
  group.name = name
  parent.add(group)
  const shapes: T.BufferGeometry[] = []
  function add(color: string, g: T.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const geo = g.index ? g.toNonIndexed() : g
    if (g.index) g.dispose()
    geo.deleteAttribute('uv')
    geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z))
    const c = new T.Color(color),
      count = geo.getAttribute('position').count
    const array = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) c.toArray(array, i * 3)
    geo.setAttribute('color', new T.BufferAttribute(array, 3))
    shapes.push(geo)
  }
  const box = (
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.018,
    rx = 0,
    ry = 0,
    rz = 0,
  ) =>
    add(c, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), x, y, z, rx, ry, rz)
  const oval = (
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => add(c, new T.SphereGeometry(1, 16, 12).scale(w, h, d), x, y, z, rx, ry, rz)
  function rod(c: string, a: Pt, b: Pt, r: number, r2 = r) {
    const d = new T.Vector3(...b).sub(new T.Vector3(...a))
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())
    add(
      c,
      new T.CylinderGeometry(r2, r, d.length(), 10).applyQuaternion(q),
      a[0] + d.x / 2,
      a[1] + d.y / 2,
      a[2] + d.z / 2,
    )
  }
  function finish() {
    const geom = mergeGeometries(shapes)
    const m = new T.Mesh(geom, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.53 }))
    m.receiveShadow = m.castShadow = true
    group.add(m)
    for (const g of shapes) g.dispose()
    return group
  }
  return { group, add, oval, box, rod, finish }
}

/** State and mounts use local metres with −Z forward. The optional rig owns only its meshes. */
export function createModel(scene: T.Object3D, options: { color?: string } = {}) {
  const paint = options.color ?? '#ff4127'
  const root = new T.Group()
  root.name = 'Reef runner'
  scene.add(root)
  const h = batch(root, 'Hull')
  // Station z / half beam / keel / gunwale. Sweep hard chines around a shallow V.
  const profile = [
    [-1.67, 0.044, 0.26, 0.32],
    [-1.49, 0.31, 0.04, 0.33],
    [-1.19, 0.5, -0.15, 0.31],
    [-0.75, 0.59, -0.28, 0.245],
    [-0.24, 0.61, -0.31, 0.19],
    [0.56, 0.58, -0.27, 0.145],
    [1.18, 0.52, -0.22, 0.125],
    [1.44, 0.43, -0.15, 0.11],
  ]
  const stations = profile.map(
    ([z, w, k, y]) =>
      [
        [0, k, z],
        [w * 0.7, k + (y - k) * 0.24, z],
        [w * 0.95, y - 0.1, z],
        [w, y - 0.065, z],
        [w, y, z],
        [0.89 * w, y + 0.08, z],
        [0, y + 0.088, z],
      ] as Pt[],
  )
  const bands = [ink, rubber, paint, ink, white, paint]
  for (const side of [-1, 1])
    for (let j = 0; j < bands.length; j++) {
      const coords: number[] = []
      for (let i = 1; i < stations.length; i++) {
        const a = stations[i - 1],
          b = stations[i]
        for (const [x, y, z] of side > 0
          ? [a[j], a[j + 1], b[j], a[j + 1], b[j + 1], b[j]]
          : [a[j], b[j], a[j + 1], a[j + 1], b[j], b[j + 1]])
          coords.push(x * side, y, z)
      }
      const strip = new T.BufferGeometry()
      strip.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
      strip.computeVertexNormals()

      h.add(bands[j], strip)
    }
  h.box(ink, 0, 0.018, 1.425, 0.85, 0.27, 0.082)
  h.rod(ink, [0, -0.06, 1.36], [0, -0.06, 1.57], 0.13, 0.102)
  h.rod(rubber, [0, -0.06, 1.56], [0, -0.06, 1.58], 0.078)
  h.box(rubber, 0, 0.203, 0.75, 0.94, 0.068, 1.32)
  h.box(ink, 0, 0.254, 1.2, 0.81, 0.044, 0.25)
  h.oval(white, 0, 0.302, -0.796, 0.524, 0.251, 0.78)
  h.oval(paint, 0, 0.346, -0.811, 0.442, 0.226, 0.72)
  h.box(ink, 0, 0.445, -1.223, 0.48, 0.088, 0.267, 0.035, -0.31)
  h.box(ice, 0, 0.432, -1.31, 0.41, 0.055, 0.094, 0.022, -0.31)
  h.box(ink, 0, 0.537, -0.87, 0.27, 0.053, 0.344, 0.029, 0.112)
  for (let i = 0; i < 4; i++) h.box(rubber, 0, 0.574, -0.96 + 0.053 * i, 0.21, 0.028, 0.028, 0.01)
  h.box(white, 0, 0.438, 0.277, 0.54, 0.388, 1.666, 0.13)
  h.box(paint, 0, 0.476, 0.238, 0.535, 0.308, 1.7, 0.13)
  h.box(ink, 0, 0.612, 0.24, 0.504, 0.208, 1.57, 0.102)
  h.box(rubber, 0, 0.704, 0.744, 0.485, 0.113, 0.622, 0.055)
  h.box(sun, 0, 0.609, 0.995, 0.4, 0.064, 0.26, 0.027)
  h.rod(ink, [0, 0.395, -0.636], [0, 0.792, -0.344], 0.19, 0.087)
  for (const d of [-1, 1]) {
    h.box(ink, d * 0.419, 0.28, 0.393, 0.252, 0.072, 1.321, 0.019)
    h.box(white, d * 0.538, 0.335, 0.363, 0.046, 0.047, 1.31, 0.02)
    for (let i = 0; i < 8; i++)
      h.box(rubber, d * 0.403, 0.318, 0.119 + i * 0.104, 0.181, 0.025, 0.04, 0.009)
    h.box(ink, d * 0.44, 0.327, -0.587, 0.164, 0.244, 0.698, 0.074, 0.12, d * 0.057)
    for (let i = 0; i < 4; i++)
      h.box(sun, d * 0.524, 0.325, -0.781 + i * 0.091, 0.025, 0.161, 0.043, 0.008, 0.41, d * 0.057)
    h.box(ink, d * 0.321, 0.277, 1.309, 0.18, 0.07, 0.059)
    h.box(paint, d * 0.321, 0.281, 1.331, 0.12, 0.046, 0.04)
    h.rod(white, [d * 0.186, 0.296, 1.048], [d * 0.246, 0.362, 1.193], 0.028)
  }
  h.rod(white, [-0.246, 0.362, 1.193], [0.246, 0.362, 1.193], 0.028)
  const hull = h.finish()
  const bars = batch(hull, 'Handlebars')
  bars.group.position.set(0, 0.809, -0.33)
  bars.rod(rubber, [-0.435, 0, 0], [0.435, 0, 0], 0.033)
  for (const d of [-1, 1]) {
    bars.rod(ink, [d * 0.262, 0, 0], [d * 0.434, 0, 0], 0.043)
    bars.rod(paint, [d * 0.403, 0, 0], [d * 0.444, 0, 0], 0.046)
    bars.box(paint, d * 0.276, 0.017, -0.067, 0.239, 0.136, 0.064, 0.026, 0, -d * 0.244)
  }
  bars.box(ink, 0, 0.031, -0.076, 0.33, 0.175, 0.243, 0.047, 0.314)
  bars.box(ice, 0, 0.073, 0.039, 0.195, 0.076, 0.015, 0.008, 0.314)
  const handle = bars.finish()
  const seat = new T.Group(),
    nozzle = new T.Group()
  hull.add(seat, nozzle)
  seat.position.set(0, 0.711, 0.289)
  nozzle.position.set(0, -0.055, 1.59)

  const torso = batch(root, 'Pilot')
  torso.oval(black, 0, 0.205, 0, 0.26, 0.307, 0.197)
  torso.box(blue, 0, 0.226, 0.023, 0.479, 0.45, 0.366, 0.105)
  torso.box(sun, 0, 0.297, 0.057, 0.501, 0.28, 0.338, 0.065)
  torso.box(ink, 0, 0.21, 0.055, 0.504, 0.068, 0.35, 0.024)
  torso.box(white, 0, 0.296, 0.225, 0.255, 0.045, 0.015, 0.005)
  for (const d of [-1, 1]) torso.box(sun, d * 0.171, 0.357, -0.105, 0.096, 0.25, 0.192, 0.046)
  const rider = torso.finish()
  const head = batch(rider, 'Helmet')
  head.group.position.set(0, 0.636, -0.061)
  head.oval(fur, 0, 0, 0, 0.377, 0.314, 0.329)
  head.oval(cream, 0, -0.116, -0.205, 0.313, 0.15, 0.152)
  head.oval(black, 0, -0.12, -0.364, 0.055, 0.037, 0.025)
  for (const d of [-1, 1]) {
    head.oval(black, d * 0.254, 0.204, 0.027, 0.135, 0.163, 0.095, 0, 0, -d * 0.49)
    head.oval(cream, d * 0.253, 0.221, -0.014, 0.108, 0.114, 0.066, 0, 0, -d * 0.49)
    head.oval(fur, d * 0.259, 0.228, -0.049, 0.067, 0.082, 0.042, 0, 0, -d * 0.49)
    head.oval(cream, d * 0.263, -0.057, -0.153, 0.131, 0.113, 0.123)
    head.oval(black, d * 0.133, -0.038, -0.307, 0.048, 0.064, 0.024)
    head.oval(white, d * 0.12, -0.018, -0.33, 0.017, 0.021, 0.009)
    head.oval(cream, d * 0.141, 0.041, -0.296, 0.072, 0.024, 0.021, 0, 0, d * 0.28)
  }
  // Dive goggles pushed up above the eyes.
  head.oval(ink, 0, 0.131, 0, 0.357, 0.075, 0.308)
  for (const d of [-1, 1]) {
    head.oval(sun, d * 0.135, 0.154, -0.253, 0.154, 0.111, 0.066)
    head.oval(blue, d * 0.135, 0.157, -0.267, 0.131, 0.086, 0.057)
    head.oval(ice, d * 0.11, 0.18, -0.32, 0.067, 0.017, 0.006, 0, 0, d * 0.21)
  }
  const helmet = head.finish()
  const tail = batch(rider, 'Tail')
  tail.group.position.set(0, 0.02, 0.103)
  const tip = (i: number): Pt => [0.102 * Math.sin(0.48 * i), 0.047 * i + 0.022 * Math.sin(i), 0.086 * i]
  for (let i = 0; i < 7; i++) tail.rod(i % 2 ? cream : fur, tip(i), tip(i + 1), 0.091, 0.1)
  tail.oval(fur, ...tip(7), 0.1, 0.1, 0.1)
  const plume = tail.finish()
  const limbs = [-1, 1].map((d) => {
    const leg = batch(rider, 'Boot')
    leg.rod(black, [d * 0.175, 0.071, 0.01], [d * 0.313, -0.075, -0.238], 0.114, 0.087)
    leg.rod(black, [d * 0.313, -0.075, -0.238], [d * 0.377, -0.367, -0.201], 0.09, 0.062)
    leg.oval(black, d * 0.377, -0.377, -0.238, 0.092, 0.082, 0.14)
    const arm = batch(root, 'Paw')
    arm.rod(black, [0, 0, 0], [0, 1, 0], 0.094, 0.062)
    const paw = batch(root, 'Glove')
    paw.oval(black, 0, 0, 0, 0.086, 0.091, 0.094)
    return { d, leg: leg.finish(), arm: arm.finish(), paw: paw.finish() }
  })
  const up = new T.Vector3(0, 1, 0),
    delta = new T.Vector3()
  let disposed = false
  function update(s: Pose) {
    if (disposed) throw Error('Jet ski model disposed')
    hull.position.copy(s.position)
    hull.rotation.set(s.pitch, s.heading, s.roll, 'YXZ')
    handle.rotation.y = -s.steering * 0.41
    const swim = s.mode === 'swim'
    if (swim) {
      rider.position.copy(s.rider)
      rider.position.y -= 0.26
      rider.quaternion.setFromEuler(new T.Euler(-0.69, s.riderYaw, 0, 'YXZ'))
    } else {
      rider.position.copy(seat.position).applyQuaternion(hull.quaternion).add(hull.position)
      rider.rotation.set(-0.165 - Math.min(0.24, Math.abs(s.speed) * 0.014), 0, -s.steering * 0.135)
      rider.quaternion.premultiply(hull.quaternion)
    }
    helmet.rotation.set(swim ? 0.58 : 0.19, -s.steering * 0.27, s.roll * -0.29)
    plume.rotation.set(0.104 * Math.sin(s.time * 5), 0.224 * Math.sin(s.time * 3.8), 0)
    for (const { arm, paw, leg, d } of limbs) {
      const stroke = d * Math.sin(s.time * 6)
      leg.rotation.x = swim ? 1.13 + stroke * 0.36 : 0.2
      arm.position
        .set(d * 0.221, 0.333, -0.024)
        .applyQuaternion(rider.quaternion)
        .add(rider.position)
      if (swim)
        paw.position
          .set(d * (0.51 + stroke * 0.18), 0.132, -0.42 + stroke * 0.318)
          .applyQuaternion(rider.quaternion)
          .add(rider.position)
      else
        paw.position
          .set(d * 0.344, 0, 0)
          .applyQuaternion(handle.quaternion)
          .add(handle.position)
          .applyQuaternion(hull.quaternion)
          .add(hull.position)
      delta.subVectors(paw.position, arm.position)
      arm.scale.y = delta.length()
      arm.quaternion.setFromUnitVectors(up, delta.normalize())
    }
  }
  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    root.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose()
        o.material.dispose()
      }
    })
  }
  return { root, mounts: { hull, seat, handle, nozzle, rider, helmet }, update, dispose }
}
