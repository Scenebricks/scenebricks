import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { createSkateboard } from '../index'

type State = ReturnType<typeof createSkateboard>['state']
const orange = '#ff5309',
  cream = '#fff7df',
  navy = '#15213a',
  rubber = '#101624'
const indigo = '#354570',
  visor = '#133557',
  cyan = '#48ffef'

/** All joints are local to the board. The feet stay planted while the knees bend. */
export function createRider() {
  const root = new T.Group(),
    deck = new T.Group(),
    hips = new T.Group(),
    head = new T.Group()
  root.add(deck)
  deck.add(hips)
  hips.add(head)

  function mesh(
    parent: T.Object3D,
    geometry: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
  ) {
    const m = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({
        color,
        roughness: color === visor ? 0.16 : 0.6,
        metalness: color === visor ? 0.4 : 0.04,
        emissive: color === cyan ? cyan : 0,
        emissiveIntensity: 0.8,
      }),
    )
    m.castShadow = m.receiveShadow = true
    parent.add(m)
    m.position.set(x, y, z)
    return m
  }
  const box = (
    p: T.Object3D,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.04,
  ) => mesh(p, new RoundedBoxGeometry(w, h, d, 2, r), c, x, y, z)

  // Maple ply, raised tips and twin trucks.
  box(deck, orange, 0, 0.087, 0, 0.223, 0.034, 0.68, 0.014)
  box(deck, navy, 0, 0.106, 0, 0.22, 0.011, 0.68)
  for (const s of [-1, 1]) {
    box(deck, rubber, 0, 0.063, s * 0.238, 0.18, 0.051, 0.039)
    box(deck, orange, 0, 0.112, s * 0.398, 0.218, 0.036, 0.15).rotation.x = -s * 0.37
    box(deck, navy, 0, 0.13, s * 0.392, 0.214, 0.01, 0.148).rotation.x = -s * 0.37
    for (const x of [-0.099, 0.099]) {
      mesh(
        deck,
        new T.CylinderGeometry(0.038, 0.038, 0.036, 14),
        cream,
        x,
        0.038,
        s * 0.238,
      ).rotation.z = Math.PI / 2
    }
  }
  // Helmet, smoked visor and light bar. The visor faces along the course.
  box(hips, navy, 0, 0, 0, 0.366, 0.206, 0.298, 0.08)
  box(hips, orange, 0, 0.244, 0, 0.448, 0.51, 0.344, 0.11)
  box(hips, '#ff9825', 0, 0.078, 0, 0.446, 0.074, 0.344)
  box(hips, cream, 0, 0.36, 0, 0.451, 0.086, 0.351)
  box(hips, navy, 0, 0.46, 0.049, 0.416, 0.179, 0.39, 0.09)
  box(hips, orange, 0, 0.465, 0.092, 0.409, 0.171, 0.339, 0.085)
  box(hips, cream, 0, 0.225, 0.174, 0.115, 0.136, 0.018, 0.013).rotation.z = -0.26
  box(hips, orange, 0, 0.225, 0.186, 0.053, 0.069, 0.013, 0.009).rotation.z = -0.26
  head.position.set(0, 0.637, -0.033)
  box(head, cream, 0, 0, 0, 0.395, 0.377, 0.411, 0.136)
  box(head, visor, 0, -0.025, -0.079, 0.407, 0.245, 0.333, 0.104)
  box(head, '#427a99', 0, 0.041, -0.223, 0.222, 0.04, 0.049, 0.02)
  box(head, navy, 0, -0.062, 0.194, 0.227, 0.094, 0.035)
  box(head, cyan, 0, -0.062, 0.214, 0.157, 0.024, 0.009)
  box(head, orange, 0, 0.109, 0.058, 0.079, 0.166, 0.307)
  const up = new T.Vector3(0, 1, 0),
    dir = new T.Vector3()
  // Extend rounded pieces between posed joints without a skeleton asset.
  function segment(color: string, width: number, depth: number) {
    const piece = box(deck, color, 0, 0, 0, width, 0.34, depth, 0.069)
    return (from: T.Vector3, to: T.Vector3) => {
      dir.subVectors(to, from)
      piece.position.lerpVectors(from, to, 0.5)
      piece.scale.y = (dir.length() + 0.066) / 0.34
      piece.quaternion.setFromUnitVectors(up, dir.normalize())
    }
  }
  const limbs = [-1, 1].map((s) => {
    box(head, orange, s * 0.19, -0.03, 0, 0.059, 0.146, 0.137)
    const foot = new T.Group()
    deck.add(foot)
    box(foot, cream, 0, -0.029, 0, 0.151, 0.079, 0.307)
    box(foot, rubber, 0, -0.061, 0, 0.155, 0.027, 0.315)
    box(foot, navy, 0, 0.014, 0.037, 0.145, 0.086, 0.187)
    box(foot, orange, 0, 0.022, -0.018, 0.151, 0.027, 0.066)
    const glove = box(deck, navy, 0, 0, 0, 0.139, 0.147, 0.133)
    const thigh = segment(indigo, 0.196, 0.209),
      shin = segment(navy, 0.171, 0.181)
    const upper = segment(orange, 0.171, 0.177),
      lower = segment(cream, 0.134, 0.148)
    const kneePad = box(deck, rubber, 0, 0, 0, 0.141, 0.149, 0.147)
    const hip = new T.Vector3(),
      knee = new T.Vector3(),
      shoulder = new T.Vector3(),
      elbow = new T.Vector3()
    return (lean: number, bend: number, kick: number, phase: number, air: number) => {
      const plant = s === 1 ? kick : 0
      foot.position.set(
        -0.018 - 0.247 * plant,
        0.191 - 0.103 * plant,
        s * 0.223 - plant * Math.cos(phase) * 0.32,
      )
      foot.rotation.y = (s === 1 ? 1.38 : 1.12) - plant
      hip
        .set(-s * 0.131, 0, 0)
        .applyQuaternion(hips.quaternion)
        .add(hips.position)
      knee.lerpVectors(hip, foot.position, 0.47)
      knee.x -= 0.154 + bend * 0.128
      knee.z += s * (0.046 + bend * 0.06)
      kneePad.position.copy(knee)
      kneePad.position.x -= 0.062
      thigh(hip, knee)
      shin(knee, foot.position)
      shoulder
        .set(-s * 0.221, 0.373, 0)
        .applyQuaternion(hips.quaternion)
        .add(hips.position)
      elbow.copy(shoulder)
      elbow.x -= 0.081 * s + 0.06
      elbow.y -= 0.29 - 0.146 * air - 0.076 * Math.abs(lean)
      elbow.z += s * (0.21 + 0.091 * air)
      glove.position.copy(elbow)
      glove.position.y -= 0.209 - air * 0.22 + lean * 0.082 * s
      glove.position.z += s * (0.108 + 0.109 * air)
      glove.position.x -= 0.187 + plant * 0.072
      upper(shoulder, elbow)
      lower(elbow, glove.position)
    }
  })
  const pitch = new T.Quaternion(),
    spin = new T.Quaternion()
  function pose(state: State) {
    root.position.copy(state.position)
    root.quaternion
      .copy(pitch.setFromUnitVectors(up, state.normal))
      .multiply(spin.setFromAxisAngle(up, -state.heading))
    const air = Math.min(1, state.airTime * 8)
    const phase = state.pushPhase * 2 * Math.PI
    const kick = Math.sin(phase / 2) ** 2
    const bend = Math.min(1, state.crouch + air * 0.21 + kick * 0.21)
    // The nose rises on takeoff. Keep the board level across the landing.
    deck.rotation.x = state.grounded ? 0 : T.MathUtils.clamp(state.velocity.y * 0.065, -0.13, 0.31)
    deck.rotation.z = -0.042 * state.lean
    hips.position.set(0.073 + state.lean * 0.25 - 0.09 * kick, 0.956 - bend * 0.293, 0.012)
    hips.rotation.set(
      -0.094 - bend * 0.233 - kick * 0.12,
      1.22 - 0.263 * bend,
      -state.lean * 0.285 + 0.21 * bend,
      'ZXY',
    )
    head.rotation.set(0.094 + bend * 0.25, -0.934 + state.lean * 0.18, state.lean * 0.088)
    limbs.forEach((move) => move(state.lean, bend, kick, phase, air))
  }
  return { root, pose }
}
