import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { HelicopterState } from './index'

export type HelicopterPose = Pick<
  HelicopterState,
  'position' | 'rotation' | 'rotor' | 'tailRotor' | 'anchor' | 'hook' | 'attached'
>
const navy = '#18324a',
  black = '#11202c',
  ivory = '#fff5da',
  blue = '#307693',
  brass = '#ffbf37',
  silver = '#a8c4ca'
const pi = Math.PI
/** Procedural rescue ship with a panda crew. World coordinates assume an identity parent. */
export function createModel(scene: T.Object3D, options: { color?: string } = {}) {
  const red = options.color ?? '#ed482a'
  const root = new T.Group()
  root.name = 'Coast rescue'
  scene.add(root)
  function group(parent: T.Object3D, name: string, x = 0, y = 0, z = 0) {
    const g = new T.Group()
    parent.add(g)
    g.position.set(x, y, z)
    g.name = name
    return g
  }
  const hull = group(root, 'Skid origin')
  const mainRotor = group(hull, 'Main rotor', 0, 3.23, 0.1)
  const tailRotor = group(hull, 'Tail rotor', 0.23, 2.02, 5.67)
  const pilot = group(hull, 'Pilot', 0, 1.68, -1.12)
  const landingGear = group(hull, 'Landing gear')
  const winch = group(hull, 'Cable fairlead', 0, 0.54, 0)
  const mounts = { hull, mainRotor, tailRotor, pilot, landingGear, winch }
  const parts = new Map<T.Object3D, T.BufferGeometry[]>()
  const owned: T.BufferGeometry[] = []
  function part(
    parent: T.Object3D,
    color: string,
    geometry: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    scale: T.Vector3,
    rotation: T.Quaternion,
  ) {
    const shape = geometry.index ? geometry.toNonIndexed() : geometry
    if (shape !== geometry) geometry.dispose()
    shape.deleteAttribute('uv')
    shape.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), rotation, scale))
    const count = shape.getAttribute('position').count
    const rgb = new T.Color(color),
      array = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) rgb.toArray(array, 3 * i)
    shape.setAttribute('color', new T.BufferAttribute(array, 3))
    if (!parts.has(parent)) parts.set(parent, [])
    parts.get(parent)!.push(shape)
  }
  const one = new T.Vector3(1, 1, 1),
    vertical = new T.Vector3(0, 1, 0)
  const turn = (x = 0, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z))
  function box(
    p: T.Object3D,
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
    part(
      p,
      c,
      r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
      x,
      y,
      z,
      one,
      turn(rx, ry, rz),
    )
  }
  function oval(
    p: T.Object3D,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rz = 0,
  ) {
    part(p, c, new T.SphereGeometry(1, 20, 13), x, y, z, new T.Vector3(w, h, d), turn(0, 0, rz))
  }
  function tube(
    p: T.Object3D,
    c: string,
    x: number,
    y: number,
    z: number,
    X: number,
    Y: number,
    Z: number,
    r: number,
    R = r,
  ) {
    const v = new T.Vector3(X - x, Y - y, Z - z)
    const shape = new T.CylinderGeometry(R, r, v.length(), 12)
    part(
      p,
      c,
      shape,
      (x + X) / 2,
      (y + Y) / 2,
      (z + Z) / 2,
      one,
      new T.Quaternion().setFromUnitVectors(vertical, v.normalize()),
    )
  }
  // Lower half-shell, glazed nose and raised turbine nacelle.
  box(hull, red, 0, 1.55, 0.37, 2.24, 1.9, 2.72, 0.48)
  box(hull, ivory, 0, 1.29, 0.28, 2.267, 0.35, 2.28, 0.085)
  box(hull, red, 0, 2.27, -0.48, 2.08, 0.42, 2.22, 0.2)
  oval(hull, red, 0, 1.05, -0.85, 1.11, 0.515, 1.34)
  oval(hull, ivory, 0, 0.91, -0.76, 1.02, 0.39, 1.31)
  box(hull, navy, 0, 1.8, -0.81, 1.91, 1.21, 0.31, 0.14)
  box(hull, navy, 0, 1.41, -1.61, 1.31, 0.23, 0.4, 0.09)
  oval(hull, navy, 0, 1.23, -1.57, 0.79, 0.145, 0.48)
  box(hull, ivory, 0, 2.53, 0.44, 1.44, 0.42, 1.98, 0.195)
  box(hull, navy, 0, 2.68, 0.62, 1.12, 0.33, 1.65, 0.15)
  tube(mainRotor, navy, 0, -0.59, 0, 0, 0.13, 0, 0.117)
  tube(mainRotor, silver, 0, -0.24, 0, 0, -0.08, 0, 0.24)
  tube(mainRotor, red, 0, 0.04, 0, 0, 0.17, 0, 0.26, 0.14)
  for (let i = 0; i < 4; i++) {
    const a = (i * pi) / 2
    const X = Math.cos(a),
      Z = -Math.sin(a)
    function blade(c: string, x: number, w: number, d: number) {
      box(mainRotor, c, X * x, 0, Z * x, w, 0.057, d, 0.019, 0, a)
    }
    blade(silver, 0.39, 0.68, 0.118)
    blade(navy, 2.27, 3.3, 0.24)
    blade(ivory, 3.93, 0.16, 0.24)
    blade(navy, 4.13, 0.24, 0.24)
    blade(brass, 4.345, 0.19, 0.24)
    box(tailRotor, navy, 0, 0.395 * X, 0.395 * Z, 0.04, 0.88, 0.125, 0.014, -a)
    box(tailRotor, ivory, 0, 0.788 * X, 0.788 * Z, 0.046, 0.12, 0.128, 0.014, -a)
  }
  tube(tailRotor, brass, -0.37, 0, 0, 0.09, 0, 0, 0.11)
  // Tapered boom with white warning bands and twin stabilizers.
  tube(hull, red, 0, 1.57, 1.25, 0, 2, 5.8, 0.52, 0.13)
  for (const f of [0.55, 0.66, 0.77]) {
    const z = 1.25 + 4.55 * f,
      y = 1.57 + 0.43 * f,
      r = 0.53 - 0.39 * f
    tube(hull, ivory, 0, y, z, 0, y + 0.021, z + 0.216, r, r - 0.018)
  }
  box(hull, red, 0, 2.24, 5.65, 0.215, 2.04, 0.68, 0.089, 0.29)
  box(hull, brass, 0, 3.11, 5.9, 0.224, 0.25, 0.69, 0.057, 0.29)
  box(hull, navy, 0, 1.41, 5.41, 0.223, 0.32, 0.693, 0.042, 0.29)
  box(hull, red, 0, 1.85, 4.65, 2.46, 0.086, 0.66, 0.04)
  box(hull, navy, 0, 0.56, 0, 0.5, 0.18, 0.56, 0.06)
  tube(hull, navy, 0, 1, -1.76, 0, 0.55, -1.79, 0.13)
  tube(hull, brass, 0, 0.64, -1.73, 0, 0.64, -1.98, 0.145)
  tube(hull, ivory, 0, 0.64, -1.98, 0, 0.64, -2, 0.118)
  // Model the windshield separately so the pilot remains visible from the front.
  const visor = new T.Mesh(
    new T.SphereGeometry(1, 32, 16, pi, pi, 0.11, 1.94),
    new T.MeshStandardMaterial({
      color: '#98eefa',
      transparent: true,
      opacity: 0.24,
      roughness: 0.23,
      depthWrite: false,
    }),
  )
  visor.scale.set(1.045, 0.895, 1.24)
  visor.position.set(0, 1.64, -0.945)
  hull.add(visor)
  oval(pilot, navy, 0, -0.19, 0.06, 0.346, 0.39, 0.26)
  oval(pilot, ivory, 0, 0.225, -0.105, 0.45, 0.4, 0.383)
  oval(pilot, black, 0, 0.122, -0.485, 0.074, 0.045, 0.034)
  oval(pilot, brass, 0, 0.552, -0.091, 0.46, 0.212, 0.41)
  box(pilot, red, 0, 0.525, -0.365, 0.84, 0.068, 0.43, 0.032)
  for (const s of [-1, 1]) {
    tube(hull, navy, s * 1, 1.22, -0.95, s * 0.87, 2.318, -0.94, 0.054)
    tube(hull, navy, s * 0.77, 2.344, -1.28, s * 0.98, 1.17, -1.62, 0.036)
    box(hull, navy, s * 1.103, 1.88, -0.15, 0.096, 0.87, 1.01, 0.048)
    box(hull, blue, s * 1.132, 1.89, -0.15, 0.059, 0.731, 0.883, 0.03)
    box(hull, silver, s * 1.159, 2.142, -0.24, 0.016, 0.042, 0.57)
    box(hull, navy, s * 1.136, 1.419, 0.161, 0.055, 0.09, 0.27, 0.026)
    for (let i = 0; i < 6; i++)
      box(hull, navy, s * 1.114, 2.01, 0.584 + 0.094 * i, 0.037, 0.353, 0.052, 0.015, 0.24)
    box(hull, ivory, s * 1.103, 1.638, 0.851, 0.067, 0.404, 0.155)
    box(hull, ivory, s * 1.103, 1.638, 0.851, 0.069, 0.155, 0.404)
    box(hull, brass, s * 1.19, 1.85, 4.64, 0.099, 0.098, 0.682, 0.032)
    tube(hull, silver, s * 0.418, 2.604, 0.95, s * 0.418, 2.702, 1.75, 0.18, 0.218)
    tube(hull, black, s * 0.418, 2.702, 1.751, s * 0.418, 2.713, 1.82, 0.17)
    tube(landingGear, navy, s * 0.948, 0.075, -1.23, s * 0.948, 0.075, 1.35, 0.074)
    tube(landingGear, navy, s * 0.948, 0.075, -1.23, s * 0.948, 0.235, -1.584, 0.074)
    for (const z of [-0.73, 0.86]) {
      tube(landingGear, navy, s * 0.594, 0.754, z, s * 0.948, 0.076, z, 0.063)
      tube(landingGear, brass, s * 0.948, 0.076, z - 0.068, s * 0.948, 0.076, z + 0.068, 0.084)
    }
    oval(pilot, black, s * 0.171, 0.243, -0.435, 0.124, 0.134, 0.061, -s * 0.48)
    oval(pilot, ivory, s * 0.158, 0.26, -0.492, 0.033, 0.035, 0.019)
    oval(pilot, black, s * 0.383, 0.465, -0.066, 0.145, 0.154, 0.128)
    oval(pilot, red, s * 0.43, 0.193, -0.025, 0.072, 0.138, 0.131)
    tube(pilot, brass, s * 0.142, -0.422, -0.16, s * 0.115, -0.081, -0.239, 0.074)
    tube(pilot, black, s * 0.305, -0.145, -0.046, s * 0.311, -0.19, -0.381, 0.09)
    oval(pilot, black, s * 0.31, -0.182, -0.38, 0.093, 0.11, 0.093)
    // Flight stripes and locator lamps.
    box(hull, brass, s * 1.119, 1.15, 0.227, 0.038, 0.102, 1.843, 0.013)
    oval(hull, s === 1 ? '#58f4be' : '#ff553e', s * 1.138, 2.08, 1.08, 0.069, 0.063, 0.064)
  }
  const fast = new T.Mesh(
    new T.RingGeometry(0.68, 4.43, 64),
    new T.MeshBasicMaterial({
      color: navy,
      opacity: 0.061,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  fast.rotation.x = -pi / 2
  mainRotor.add(fast)
  const hook = group(root, 'Hoist hook')
  tube(hook, brass, 0, -0.03, 0, 0, 0.23, 0, 0.118, 0.064)
  tube(hook, black, 0, 0.061, 0, 0, 0.132, 0, 0.103, 0.089)
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.63 })
  for (const [parent, shapes] of parts) {
    const m = new T.Mesh(mergeGeometries(shapes), material)
    owned.push(m.geometry)
    parent.add(m)
    m.castShadow = m.receiveShadow = true
    shapes.forEach((g) => g.dispose())
  }
  parts.clear()
  const line = new T.Mesh(
    new T.CylinderGeometry(0.023, 0.023, 1, 8),
    new T.MeshStandardMaterial({ color: black }),
  )
  root.add(line)
  const delta = new T.Vector3()
  function update(state: HelicopterPose) {
    hull.position.copy(state.position)
    hull.quaternion.copy(state.rotation)
    mainRotor.rotation.y = state.rotor
    tailRotor.rotation.x = -state.tailRotor
    hook.position.copy(state.hook)
    delta.subVectors(state.anchor, state.hook)
    const length = delta.length()
    line.visible = hook.visible = length > 0.22
    line.scale.y = length
    line.position.lerpVectors(state.anchor, state.hook, 0.5)
    if (line.visible) line.quaternion.setFromUnitVectors(vertical, delta.normalize())
  }
  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    for (const shape of owned) shape.dispose()
    material.dispose()
    for (const m of [line, visor, fast]) {
      m.geometry.dispose()
      m.material.dispose()
    }
  }
  return { root, mounts, update, dispose }
}
