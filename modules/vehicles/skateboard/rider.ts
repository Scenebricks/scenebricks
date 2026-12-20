import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { createSkateboard } from './index'
import { createPanda } from './panda'
import { createTwoBoneIK } from './twoBone'
import { bindPanda } from './pandaRig'
import { restMotion } from './motion'

type State = ReturnType<typeof createSkateboard>['state']
type Controls = Pick<State, 'lean' | 'motion' | 'speed' | 'airTime'>
/** Optional reach points in metres, relative to the skater root, before heading and bank. */
export interface RiderTargets {
  frontHand?: T.Vector3
  rearHand?: T.Vector3
}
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
    stance = new T.Group(),
    hips = new T.Group(),
    head = new T.Group()
  root.name = 'Skater'
  deck.name = 'Board'
  stance.name = 'Stance'
  hips.name = 'Hips'
  head.name = 'Helmet'
  root.add(deck, stance, hips)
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
  const down = new T.Vector3(0, -1, 0)
  const flip = new T.Quaternion(1, 0, 0, 0)
  // The deck, boots, pelvis and arms all use the same support point. A yaw
  // alone doesn't distinguish balancing on a kick from sliding on the middle.
  const support = { z: 0, weight: 0, kick: 0, truck: 0, center: 0 }
  function supportAt(m: Controls['motion']) {
    const z = m.railPivot ?? -0.4
    const weight = m.railWeight ?? Math.abs(m.noseSlide)
    if (!Number.isFinite(z) || !Number.isFinite(weight) || weight < 0 || weight > 1)
      throw RangeError('Expected a finite deck pivot and a support weight from 0 to 1')
    support.z = z
    support.weight = weight
    support.kick = Math.abs(z) > 0.327 ? weight : 0
    support.truck = z !== 0 && !support.kick ? weight : 0
    support.center = z === 0 && m.noseSlide ? weight : 0
  }
  // The soles follow the unspun ollie frame. Only the deck rotates around
  // its center, leaving a short window on either end to pop and catch it.
  const { smoothstep } = T.MathUtils
  let switchWeight = 0,
    switched = false,
    twist = 0,
    lift = 0,
    flick = 0
  function poseDeck(m: Controls['motion'], lean: number) {
    const t = m.aerial ? (m.aerialProgress ?? 0) : 0
    if (!Number.isFinite(t) || t < 0 || t > 1) throw RangeError('Expected aerial progress from 0 to 1')
    lift = smoothstep(t, 0, 0.26) * (1 - smoothstep(t, 0.73, 0.96))
    flick = smoothstep(t, 0, 0.23) * (1 - smoothstep(t, 0.23, 0.73))
    stance.rotation.set(m.nose * (1 - 0.62 * lift), 0, -0.042 * lean)
    deck.quaternion.copy(stance.quaternion)
    deck.position.set(0, 0, 0)
    const turn = Math.PI * smoothstep(t, 0.12, 0.88)
    if (m.aerial === 'Shove-it') deck.rotateY(turn)
    else if (m.aerial) {
      deck.rotateZ(m.aerial === 'Kickflip' ? 2 * turn : -2 * turn)
      // Roll around the maple, 85 mm above the wheel contact plane.
      deck.position
        .copy(up)
        .applyQuaternion(stance.quaternion)
        .sub(dir.copy(up).applyQuaternion(deck.quaternion))
        .multiplyScalar(0.085)
    }
    // Keep the same end leading on the next frame, including custom decks
    // with asymmetric graphics. Flick direction stays relative to the feet.
    if (m.deckReversed) deck.rotateY(Math.PI)
  }
  // The groups are construction frames for the panda and rigid pieces for Simple.
  function segment(color: string, width: number, depth: number, model?: T.Group) {
    const piece = model ?? box(root, color, 0, 0, 0, width, 0.34, depth, 0.069)
    return (from: T.Vector3, to: T.Vector3) => {
      dir.subVectors(to, from)
      piece.position.lerpVectors(from, to, 0.5)
      piece.scale.y = model ? dir.length() / 0.34 : (dir.length() + 0.066) / 0.34
      // Neutral limbs hang down. Keep the swing singularity above the shoulder.
      piece.quaternion.setFromUnitVectors(down, dir.normalize()).multiply(flip)
    }
  }
  const limbs = [-1, 1].map((s) => {
    const foot = new T.Group()
    stance.add(foot)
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
    const legIK = createTwoBoneIK(bone, bone)
    const armIK = createTwoBoneIK(0.285, 0.27)
    const end = new T.Vector3()
    function plant(state: Controls) {
      const { motion: m } = state
      const rear = switched ? s === -1 : s === 1
      const reach = rear ? m.reach : 0
      const heel = rear ? m.heel : 0
      const { z, kick, truck, center } = support
      const onKick = s * z > 0 ? kick : 0
      const slide = rear ? s * m.sweep : -0.052 * m.nose * (1 - kick - truck - center)
      // Load the foot over the curved kick. Keep the other near its truck.
      // On the flat middle, widen the stance and turn the shoes outward.
      const widen = 0.021 * kick + 0.119 * onKick + 0.025 * truck + 0.042 * center
      foot.position.set(
        -0.014 - 0.236 * reach,
        0.186 - 0.1115 * reach + heel + 0.021 * onKick,
        s * (0.223 + widen) + slide,
      )
      const yaw = rear ? 1.38 - 1.34 * reach : 1.09 - 0.52 * m.weight
      const footYaw = switched ? Math.PI - yaw : yaw
      foot.rotation.set(-s * 0.26 * onKick, footYaw + (rear ? 0.34 : 0.14) * center, 0)
      if (rear) {
        // Cancel deck roll during contact and fade it back in over the first
        // 65 mm of lift. Even a slight carve can sink the toe at this point.
        const level = m.planted ? 1 : reach * (1 - T.MathUtils.smoothstep(heel, 0, 0.065))
        if (level > 0 && state.lean !== 0) {
          dirRotation.setFromAxisAngle(forward, stance.rotation.z * level)
          foot.position.applyQuaternion(dirRotation)
          foot.quaternion.premultiply(dirRotation)
        }
        // At speed the trailing boot needs more toe-down rotation to keep
        // the ankle entering the collar as the heel swings behind the knee.
        const trailing =
          T.MathUtils.smoothstep(state.speed, 4.6, 8) * T.MathUtils.smoothstep(m.sweep, 0.025, 0.3)
        if (!m.planted) foot.rotateX(-(1.36 + 1.3 * trailing) * heel)
      }
      if (m.aerial) {
        // Front toe or heel flicks off the edge. For a shove, scoop the tail
        // sideways with the rear foot while the leading boot lifts clear.
        const shove = m.aerial === 'Shove-it'
        foot.position.y += (rear ? 0.235 : 0.25) * lift
        foot.position.z += s * (rear ? 0.03 : 0.12) * flick
        if (rear) {
          foot.position.x += (shove ? 0.18 : 0.025) * flick
          foot.rotateX((shove ? -0.31 : -0.08) * flick)
        } else {
          const side = m.aerial === 'Heelflip' ? 1 : -1
          foot.position.x += (shove ? -0.05 : 0.18 * side) * flick
          foot.rotateX((shove ? 0.05 : 0.28 * side) * flick)
        }
      }
      ankle.copy(foot.position).applyQuaternion(stance.quaternion)
      hip.set(-s * 0.125, 0, 0).applyQuaternion(hips.quaternion)
      // At the fastest push settings the returning leg can out-reach a
      // stationary pelvis, even at ankle height. Follow it in the surface plane
      // before solving both vertical limits. Keep the shoe's path untouched.
      const dx = ankle.x - hip.x - hips.position.x
      const dz = ankle.z - hip.z - hips.position.z
      const horizontal = Math.hypot(dx, dz)
      const dy = Math.max(0, Math.min(hips.position.y, 0.52) + hip.y - ankle.y)
      const limit = Math.sqrt(Math.max(0, (2 * bone - 0.006) ** 2 - dy * dy))
      if (horizontal > limit) {
        hips.position.x += dx * (1 - limit / horizontal)
        hips.position.z += dz * (1 - limit / horizontal)
      }
    }
    function lowerPelvis() {
      hip.x += hips.position.x
      hip.z += hips.position.z
      const horizontalSq = (hip.x - ankle.x) ** 2 + (hip.z - ankle.z) ** 2
      const maxHeight = Math.sqrt(Math.max(0, (2 * bone - 0.006) ** 2 - horizontalSq))
      hips.position.y = Math.min(hips.position.y, ankle.y + maxHeight - hip.y)
    }

    function bend(state: Controls, low: number, targets?: RiderTargets) {
      const { motion: m, lean } = state
      hip.y += hips.position.y
      pole.set(-1, 0, s * 0.47 - (1 - 2 * switchWeight) * m.weight * 0.82)
      legIK(hip, ankle, pole, knee, end)
      kneePad.position.copy(knee)
      kneePad.position.x -= 0.062
      thigh(hip, knee)
      shin(knee, end)

      shoulder
        .set(-s * 0.226, 0.383, 0)
        .applyQuaternion(hips.quaternion)
        .add(hips.position)
      // The arms oppose the travelling leg, open on takeoff and settle after impact.
      const counter = m.weight * 0.19 + m.sweep * 0.78
      const wing = m.spread * (1.18 - s * (0.11 + m.nose * 0.31)) + Math.abs(lean) * 0.39 + low * 0.17
      const { z, kick, truck, center } = support
      const tilt = (kick + truck) * (m.nose - Math.sign(z) * 0.206) + center * m.nose
      const angle = 0.26 + wing + s * lean * 0.22 - s * tilt
      dir.set(-0.18 - 0.44 * s * counter, -Math.cos(angle), s * Math.sin(angle) - s * counter)
      elbow.copy(shoulder).addScaledVector(dir.normalize(), 0.285)
      dir.set(
        -0.48 - 0.75 * low,
        -Math.cos(angle - 0.17 - m.spread * (0.34 + s * 0.25)) + (s === 1 ? counter * 1.6 : 0),
        s * Math.sin(angle - 0.13) - s * counter * 1.9,
      )
      glove.position.copy(elbow).addScaledVector(dir.normalize(), 0.27)
      const target = s < 0 ? targets?.frontHand : targets?.rearHand
      if (target) {
        pole.set(0.36, -1, s * 0.72)
        armIK(shoulder, target, pole, elbow, glove.position)
      }
      upper(shoulder, elbow)
      lower(elbow, glove.position)
    }
    return { plant, lowerPelvis, bend, parts, foot, hip, knee, shoulder, elbow }
  })
  const pitch = new T.Quaternion(),
    spin = new T.Quaternion(),
    forward = new T.Vector3(0, 0, -1),
    dirRotation = new T.Quaternion()
  let disposed = false
  function controls(state: Controls, targets?: RiderTargets) {
    const { motion: m, lean } = state
    supportAt(m)
    poseDeck(m, lean)
    // Settle over the loaded end. On a boardslide, stay low with weight
    // between the trucks and open the shoulders toward the line of travel.
    const low = m.bend
    const { z, kick, truck, center } = support
    const side = Math.sign(z)
    const free = 1 - kick - truck - center
    hips.position.set(
      0.042 + lean * 0.214 + 0.063 * low - 0.09 * m.weight,
      0.964 - low * 0.344 - 0.045 * center + 0.13 * lift,
      free * (-0.144 * (1 - 2 * switchWeight) * m.weight - m.nose * 0.172) +
        kick * (side * 0.277 + m.nose * 0.32) +
        truck * (side * 0.17 + m.nose * 0.22) +
        center * m.nose * 0.18,
    )
    hips.rotation.set(
      free * (-0.08 - low * 0.12 - 0.31 * m.weight) +
        kick * (side * 0.12 + m.nose * 0.56) +
        truck * (side * 0.053 + m.nose * 0.44) +
        center * m.nose * 0.37,
      T.MathUtils.lerp(
        1.22 - 0.22 * low - 0.35 * m.weight,
        Math.PI - 1.22 + 0.22 * low + 0.35 * m.weight,
        switchWeight,
      ) -
        0.29 * twist +
        0.13 * center * m.noseSlide -
        (m.aerial === 'Shove-it' ? 0.16 * flick : 0),
      -lean * 0.32 + 0.38 * low + 0.025,
      'ZXY',
    )
    head.rotation.set(
      0.025 - low * 0.22 + 0.21 * m.weight - 0.22 * lift,
      (1 - 2 * switchWeight) * (-1.04 + 0.39 * low + m.weight * 0.31) +
        0.47 * m.noseSlide -
        0.36 * twist,
      lean * 0.1,
    )
    for (const leg of limbs) leg.plant(state)
    for (const leg of limbs) leg.lowerPelvis()
    for (const leg of limbs) leg.bend(state, low, targets)
    panda?.pose(state)
  }

  // Always bind in the same local rest stance, even when switching looks in midair.
  const rest = { lean: 0, speed: 0, airTime: 0, motion: restMotion() }
  controls(rest)
  const rig = panda ? bindPanda(root, hips, head, stance, panda, limbs) : undefined
  const contact = new T.Vector3()
  function pose(state: State, targets?: RiderTargets) {
    if (disposed) throw new Error('Rider disposed')
    // The board and the whole rig spin inside the travel frame. After a
    // half-turn, lead with the other shoulder and push with the opposite foot.
    const air = state.spin
    switched = air.switched
    const half = Math.abs(air.active ?? 0) === 180
    const change = half ? smoothstep(air.progress, 0.3, 0.92) : 0
    switchWeight = switched ? 1 - change : change
    twist = Math.sign(air.active ?? 0) * Math.sin(air.progress * Math.PI * 2)
    const turn = state.motion.noseSlide
    root.position.copy(state.position)
    root.quaternion
      .copy(pitch.setFromUnitVectors(up, state.normal))
      .multiply(
        spin.setFromAxisAngle(up, state.motion.revert - state.heading - air.yaw - turn * Math.PI * 0.5),
      )
    // The host names contact points relative to travel. Mirror the deck-local
    // pivot and pitch together so a switch noseslide still rests on its nose.
    if (switchWeight) {
      const m = state.motion
      state = {
        ...state,
        lean: state.lean * (1 - 2 * switchWeight),
        motion: {
          ...m,
          nose: m.nose * (1 - 2 * switchWeight),
          railPivot: m.railPivot === undefined || switchWeight < 0.5 ? m.railPivot : -m.railPivot,
        },
      }
    }
    controls(state, targets)
    if (support.weight) {
      // Local underside of each deck feature. Keep that point on the bar
      // while the board tilts. The simulation origin follows the hanger plane.
      const height = support.kick ? 0.1 : support.center ? 0.075 : 0.0335
      contact.set(0, height, support.z).applyQuaternion(stance.quaternion)
      contact.y -= 0.0335
      root.position.addScaledVector(contact.applyQuaternion(root.quaternion), -support.weight)
    }
    rig?.update(state)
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
    rig?.skeleton.dispose()
    panda?.dispose()
  }
  return { root, pose, dispose, skeleton: rig?.skeleton }
}
