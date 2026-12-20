import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { createSkateboard } from './index'
import { createPanda } from './panda'

type State = ReturnType<typeof createSkateboard>['state']
const orange = '#ff5309',
  cream = '#fff7df',
  navy = '#15213a',
  rubber = '#101624'
const indigo = '#354570',
  visor = '#133557',
  cyan = '#48ffef'

/** Optional procedural avatar. All transforms are derived from a single board sample. */
export function createRider(profile: 'simple' | 'stylized' = 'simple') {
  const root = new T.Group(),
    deck = new T.Group(),
    hips = new T.Group(),
    head = new T.Group()
  root.name = 'Skater'
  deck.name = 'Board'
  hips.name = 'Hips'
  head.name = 'Helmet'
  root.add(deck, hips)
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

  const panda = profile === 'stylized' ? createPanda(root, hips, head, deck) : undefined
  if (!panda) {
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
  }
  const up = new T.Vector3(0, 1, 0),
    dir = new T.Vector3()
  // Extend rounded pieces between posed joints without a skeleton asset.
  function segment(color: string, width: number, depth: number, model?: T.Group) {
    const piece = model ?? box(root, color, 0, 0, 0, width, 0.34, depth, 0.069)
    return (from: T.Vector3, to: T.Vector3) => {
      dir.subVectors(to, from)
      piece.position.lerpVectors(from, to, 0.5)
      piece.scale.y = model ? dir.length() / 0.34 : (dir.length() + 0.066) / 0.34
      piece.quaternion.setFromUnitVectors(up, dir.normalize())
    }
  }
  const limbs = [-1, 1].map((s) => {
    const foot = new T.Group()
    deck.add(foot)
    const parts = panda?.limb(foot, s)
    if (!parts) {
      box(head, orange, s * 0.19, -0.03, 0, 0.059, 0.146, 0.137)
      box(foot, cream, 0, -0.029, 0, 0.151, 0.079, 0.307)
      box(foot, rubber, 0, -0.061, 0, 0.155, 0.027, 0.315)
      box(foot, navy, 0, 0.014, 0.037, 0.145, 0.086, 0.187)
      box(foot, orange, 0, 0.022, -0.018, 0.151, 0.027, 0.066)
    }
    const glove = parts?.glove ?? box(root, navy, 0, 0, 0, 0.139, 0.147, 0.133)
    const thigh = segment(indigo, 0.196, 0.209, parts?.thigh),
      shin = segment(navy, 0.171, 0.181, parts?.shin)
    const upper = segment(orange, 0.171, 0.177, parts?.upper),
      lower = segment(cream, 0.134, 0.148, parts?.lower)
    const kneePad = parts?.kneePad ?? box(root, rubber, 0, 0, 0, 0.141, 0.149, 0.147)
    const label = s < 0 ? 'Front' : 'Rear'
    foot.name = label + ' foot'
    glove.name = label + ' hand'
    kneePad.name = label + ' knee'
    const hip = new T.Vector3(),
      ankle = new T.Vector3(),
      knee = new T.Vector3(),
      shoulder = new T.Vector3(),
      elbow = new T.Vector3(),
      pole = new T.Vector3()

    // Determine both foot targets before setting hip height. Neither leg can stretch
    // to compensate for the other when the deck rotates under the rider.
    const bone = 0.416
    function plant(state: State) {
      const { motion: m } = state
      const rear = s === 1
      const reach = rear ? m.reach : 0
      const heel = rear ? m.heel : 0
      const slide = rear ? m.sweep : -0.052 * m.nose
      foot.position.set(-0.014 - 0.236 * reach, 0.186 - 0.1115 * reach + heel, s * 0.223 + slide)
      foot.rotation.set(0, rear ? 1.38 - 1.34 * reach : 1.09 - 0.52 * m.weight, 0)
      if (rear && m.planted) {
        // The planted shoe stays flat on the riding surface even during a carve.
        foot.position.applyQuaternion(dirRotation.copy(deck.quaternion).invert())
        foot.quaternion.premultiply(dirRotation)
      } else if (rear) foot.rotateX(-1.36 * heel)
      ankle.copy(foot.position).applyQuaternion(deck.quaternion)
      hip.set(-s * 0.125, 0, 0).applyQuaternion(hips.quaternion)
      hip.x += hips.position.x
      hip.z += hips.position.z
      const horizontalSq = (hip.x - ankle.x) ** 2 + (hip.z - ankle.z) ** 2
      const maxHeight = Math.sqrt(Math.max(0, (2 * bone - 0.006) ** 2 - horizontalSq))
      hips.position.y = Math.min(hips.position.y, ankle.y + maxHeight - hip.y)
    }

    function bend(state: State, low: number) {
      const { motion: m, lean } = state
      hip.y += hips.position.y
      // Two equal links. Project the preferred knee direction onto the plane
      // normal to the hip-ankle line to solve the bend without a rig dependency.
      dir.subVectors(ankle, hip)
      const radius = Math.sqrt(Math.max(0, bone * bone - dir.lengthSq() * 0.25))
      dir.normalize()
      pole.set(-1, 0, s * 0.47 - m.weight * 0.82)
      pole.addScaledVector(dir, -pole.dot(dir)).normalize()
      knee.lerpVectors(hip, ankle, 0.5).addScaledVector(pole, radius)
      kneePad.position.copy(knee)
      kneePad.position.x -= 0.062
      thigh(hip, knee)
      shin(knee, ankle)

      shoulder
        .set(-s * 0.226, 0.383, 0)
        .applyQuaternion(hips.quaternion)
        .add(hips.position)
      // The arms oppose the travelling leg, open on takeoff and settle after impact.
      const counter = m.weight * 0.19 + m.sweep * 0.78
      const wing = m.spread * (1.18 - s * (0.11 + m.nose * 0.31)) + Math.abs(lean) * 0.39 + low * 0.17
      const angle = 0.26 + wing + s * lean * 0.22
      dir.set(-0.18 - 0.44 * s * counter, -Math.cos(angle), s * Math.sin(angle) - s * counter)
      elbow.copy(shoulder).addScaledVector(dir.normalize(), 0.285)
      dir.set(
        -0.48 - 0.75 * low,
        -Math.cos(angle - 0.17 - m.spread * (0.34 + s * 0.25)) + (s === 1 ? counter * 1.6 : 0),
        s * Math.sin(angle - 0.13) - s * counter * 1.9,
      )
      glove.position.copy(elbow).addScaledVector(dir.normalize(), 0.27)
      upper(shoulder, elbow)
      lower(elbow, glove.position)
    }
    return { plant, bend }
  })
  const pitch = new T.Quaternion(),
    spin = new T.Quaternion(),
    dirRotation = new T.Quaternion()
  let disposed = false
  function pose(state: State) {
    if (disposed) throw new Error('Rider disposed')
    const { motion: m, lean } = state
    root.position.copy(state.position)
    root.quaternion
      .copy(pitch.setFromUnitVectors(up, state.normal))
      .multiply(spin.setFromAxisAngle(up, -state.heading))
    deck.rotation.set(m.nose, 0, -0.042 * lean)
    // Allow the legs to extend at pop and on descent. The torso remains
    // independent of the deck, with the gaze directed along the course.
    const low = m.bend
    hips.position.set(
      0.042 + lean * 0.214 + 0.063 * low - 0.09 * m.weight,
      0.964 - low * 0.344,
      -0.144 * m.weight - m.nose * 0.172,
    )
    hips.rotation.set(
      -0.08 - low * 0.12 - 0.31 * m.weight,
      1.22 - 0.22 * low - 0.35 * m.weight,
      -lean * 0.32 + 0.38 * low + 0.025,
      'ZXY',
    )
    head.rotation.set(
      0.025 - low * 0.22 + 0.21 * m.weight,
      -1.04 + 0.39 * low + m.weight * 0.31,
      lean * 0.1,
    )
    for (const leg of limbs) leg.plant(state)
    for (const leg of limbs) leg.bend(state, low)
    panda?.pose(state)
  }

  function dispose() {
    if (disposed) return
    disposed = true
    root.removeFromParent()
    root.traverse((node) => {
      if (node instanceof T.Mesh) {
        node.geometry.dispose()
        if (!panda) node.material.dispose()
      }
    })
    panda?.dispose()
  }
  return { root, pose, dispose }
}
