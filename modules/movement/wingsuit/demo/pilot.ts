import * as T from 'three'

// Share the original sculpt only in the demo. A flight controller needs no rider assets.
import { portrait } from '../../../vehicles/skateboard/pandaFace'
import { makeInk, Part, type Ink, type Ring } from '../../../vehicles/skateboard/pandaGeometry'
import { createCanopy } from './canopy'

const shell = '#fff9e2',
  steel = '#425276',
  navy = '#132444',
  teal = '#00b9ad',
  ice = '#68f8e2',
  amber = '#ffa328',
  flame = '#ff6014',
  vermilion = '#fc3027',
  rubber = '#14192c'
// Character parts run lengthwise down the suit.
function panel(p: Part, color: string, rings: Ring[], outline = 0) {
  p.loft(color, rings, 0, 0, 0, 0, 0, Math.PI / 2, outline)
}

function helmet(p: Part) {
  // Low sides let the ears clear the shell. The crown wraps over the tuft.
  p.loft(navy, [
    [0.073, 0.328, 0.254],
    [0.091, 0.337, 0.27],
    [0.118, 0.326, 0.265],
  ])
  p.loft(shell, [
    [0.104, 0.336, 0.271],
    [0.153, 0.31, 0.267],
    [0.198, 0.239, 0.25],
    [0.25, 0.176, 0.203],
    [0.291, 0.115, 0.145],
    [0.309, 0.037, 0.073],
    [0.312, 0.001],
  ])
  for (const s of [-1, 1]) {
    p.line(
      teal,
      0.013,
      [s * 0.039, 0.121, -0.267],
      [s * 0.039, 0.197, -0.244],
      [s * 0.039, 0.256, -0.188],
      [s * 0.039, 0.301, -0.105],
      [s * 0.039, 0.309, 0],
      [s * 0.039, 0.301, 0.105],
      [s * 0.039, 0.256, 0.188],
      [s * 0.039, 0.197, 0.244],
      [s * 0.039, 0.121, 0.267],
    )
    p.oval(navy, s * 0.317, 0.001, 0, 0.044, 0.108, 0.091)
    p.oval(shell, s * 0.342, 0.002, 0, 0.03, 0.095, 0.079)
    p.oval(teal, s * 0.365, 0.01, 0, 0.015, 0.049, 0.049)
  }
}

function aviator(root: T.Group, ink: Ink, skydiver: boolean) {
  const head = new T.Group()
  root.add(head)
  head.scale.setScalar(0.94)
  const { eyes } = portrait(ink, head)
  const p = new Part(ink)
  if (skydiver) helmet(p)
  // Foam-backed racing strap just below the ears.
  p.loft(navy, [
    [-0.035, 0.317, 0.197, 0.068],
    [-0.029, 0.326, 0.207, 0.068],
    [0.021, 0.326, 0.207, 0.068],
    [0.03, 0.317, 0.196, 0.068],
  ])
  p.loft(
    teal,
    [
      [-0.01, 0.327, 0.208, 0.068],
      [0.012, 0.327, 0.208, 0.068],
    ],
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  )
  p.box(rubber, 0, 0, 0.27, 0.12, 0.076, 0.024, 0.011)
  p.box(ice, 0, 0, 0.284, 0.072, 0.022, 0.008, 0.004)
  for (const s of [-1, 1]) {
    p.box(teal, 0.303 * s, -0.003, -0.093, 0.048, 0.087, 0.091, 0.021, 0, -s * 0.51)
    p.box(shell, 0.322 * s, -0.002, -0.111, 0.014, 0.037, 0.041, 0.006, 0, -s * 0.51)
    p.line(navy, 0.029, [0.215 * s, 0, -0.211], [0.262 * s, 0.004, -0.181], [0.296 * s, 0.002, -0.098])
    // Clear, tilted lenses leave the eyes and their catchlights visible.
    const ring = (r: number, tube: number, color: string, z: number) => {
      p.add(
        new T.TorusGeometry(r, tube, 8, 28).scale(1, 0.88, 1),
        color,
        s * 0.121,
        -0.022,
        z,
        0,
        -s * 0.465,
        0,
        0,
      )
    }
    ring(0.113, 0.022, rubber, -0.26)
    ring(0.116, 0.013, teal, -0.274)
    ring(0.104, 0.005, ice, -0.277)
    p.line(
      shell,
      0.006,
      [s * 0.159, 0.059, -0.276],
      [s * 0.188, 0.043, -0.26],
      [s * 0.208, 0.016, -0.243],
    )
    const lens = new T.Mesh(
      new T.SphereGeometry(1, 20, 12).scale(0.111, 0.097, 0.043),
      new T.MeshBasicMaterial({ color: '#58e1ed', transparent: true, opacity: 0.17, depthWrite: false }),
    )
    lens.position.set(s * 0.121, -0.022, -0.272)
    lens.rotation.y = -s * 0.465
    head.add(lens)
  }
  p.box(navy, 0, 0.003, -0.316, 0.06, 0.042, 0.026, 0.012)
  p.finish(head, 'Glacier goggles', 0.3)
  return { head, eyes }
}

const handle = new T.Vector3(0.22, 0.221, 0.082)
function harness(root: T.Group, ink: Ink, skydiver: boolean) {
  const p = new Part(ink)
  panel(
    p,
    skydiver ? vermilion : navy,
    [
      [-0.445, 0.02],
      [-0.36, 0.19, 0.134],
      [-0.283, 0.254, 0.164],
      [-0.183, 0.253, 0.169],
      [-0.02, 0.211, 0.14],
      [0.079, 0.2, 0.135],
      [0.178, 0.219, 0.162],
      [0.24, 0.04],
    ],
    0.004,
  )
  p.oval(skydiver ? steel : teal, 0, 0.052, -0.322, 0.278, 0.188, 0.139, 0, 0, 0.25, 20, 0.006)
  p.oval(skydiver ? navy : ice, 0, 0.095, -0.348, 0.262, 0.16, 0.11, 0, 0, 0.27, 20)
  for (const s of [-1, 1]) {
    p.line(
      rubber,
      0.033,
      [s * 0.13, -0.124, 0.085],
      [s * 0.147, -0.135, -0.167],
      [s * 0.153, -0.085, -0.337],
      [s * 0.135, 0.084, -0.328],
      [s * 0.139, 0.138, -0.141],
      [s * 0.11, 0.12, 0.077],
    )
    p.box(steel, s * 0.145, -0.158, -0.124, 0.085, 0.038, 0.086, 0.01)
    p.box(rubber, s * 0.145, -0.179, -0.124, 0.052, 0.01, 0.059, 0.004)
    p.box(amber, s * 0.147, -0.17, -0.024, 0.038, 0.026, 0.061, 0.009)
  }
  p.box(teal, 0, -0.171, -0.168, 0.254, 0.027, 0.041, 0.012)
  if (skydiver) {
    p.box(steel, 0, -0.189, -0.168, 0.061, 0.015, 0.052, 0.004)
    panel(p, navy, [
      [0.055, 0.219, 0.16],
      [0.127, 0.224, 0.164],
    ])
    p.box(steel, 0, -0.166, 0.093, 0.119, 0.03, 0.084, 0.01)
    p.box(ice, 0, -0.185, 0.093, 0.051, 0.012, 0.033, 0.005)
    p.line(rubber, 0.014, [0.133, 0.21, 0.061], [0.181, 0.22, 0.082], [handle.x, handle.y, handle.z])
    p.box(amber, handle.x, handle.y, handle.z, 0.061, 0.061, 0.123, 0.023, 0, 0, 0.12, 0.004)
  }
  p.box(rubber, 0, 0.146, -0.092, 0.343, 0.156, 0.451, 0.06, 0, 0, 0.12, 0.006)
  p.box(steel, 0, 0.184, -0.1, 0.326, 0.108, 0.422, 0.047, 0, 0, 0.12)
  p.box(skydiver ? shell : amber, 0, 0.202, -0.123, 0.29, 0.108, 0.344, 0.039, 0, 0, 0.12)
  p.box(skydiver ? teal : flame, 0, 0.207, -0.089, 0.291, 0.104, 0.261, 0.044, 0, 0, 0.12)
  p.box(navy, 0, 0.242, -0.119, 0.197, 0.052, 0.166, 0.023, 0, 0, 0.12)
  for (const s of [-1, 1]) {
    p.box(shell, 0.035 * s, 0.271, -0.132, 0.092, 0.012, 0.023, 0.006, 0, -s * 0.51, 0.12)
    p.box(ice, 0.022 * s, 0.267, -0.091, 0.062, 0.012, 0.016, 0.005, 0, -s * 0.51, 0.12)
    p.box(teal, 0.132 * s, 0.213, 0.081, 0.043, 0.044, 0.058, 0.009)
  }
  p.finish(root, 'Harness and reserve', 0.44)
}

// Each segment has +Z pointing away from the shoulder or hip. The same
// transform drives its sleeve and the edge of the adjacent air cell.
function limbs(root: T.Group, ink: Ink, side: number, skydiver: boolean) {
  const p = new Part(ink)
  function joint(parent: T.Group, name: string, offset: number) {
    const pivot = new T.Group()
    pivot.name = name
    pivot.position.z = offset
    parent.add(pivot)
    return pivot
  }
  panel(
    p,
    skydiver ? vermilion : amber,
    [
      [-0.056, 0.014],
      [0, 0.12, 0.109],
      [0.129, 0.116, 0.102, 0, 0.006],
      [0.252, 0.107, 0.093],
      [0.304, 0.1, 0.086, 0, -0.005],
      [0.344, 0.103, 0.09],
      [0.391, 0.029, 0.027],
    ],
    0.004,
  )
  panel(
    p,
    shell,
    [
      [0.112, 0.125, 0.112],
      [0.19, 0.119, 0.107],
    ],
    0,
  )
  p.oval(skydiver ? vermilion : amber, 0, 0, 0.321, 0.102, 0.089, 0.097)
  const arm = p.finish(root, 'Flight sleeve', 0.49)
  arm.position.set(side * 0.202, 0, -0.293)
  const elbow = joint(arm, 'Elbow', 0.32)
  panel(
    p,
    skydiver ? vermilion : flame,
    [
      [0.32, 0.11, 0.098],
      [0.446, 0.1, 0.091],
      [0.595, 0.083, 0.076],
    ],
    0,
  )
  panel(
    p,
    navy,
    [
      [0.48, 0.102, 0.092],
      [0.601, 0.091, 0.081],
      [0.63, 0.064],
    ],
    0.004,
  )
  panel(
    p,
    teal,
    [
      [0.511, 0.103, 0.093],
      [0.551, 0.1, 0.091],
    ],
    0,
  )
  p.oval(rubber, 0, 0, 0.665, 0.091, 0.064, 0.111, 0, 0, 0, 16, 0.004)
  p.oval(navy, side * 0.064, -0.028, 0.646, 0.052, 0.049, 0.063, 0, 0, 0, 12, 0.004)
  p.box(steel, 0, 0.054, 0.677, 0.107, 0.032, 0.08, 0.015)
  p.box(ice, 0, 0.072, 0.67, 0.077, 0.009, 0.019, 0.004)
  p.finish(elbow, 'Glove and forearm', 0.49).position.z = -elbow.position.z
  panel(
    p,
    navy,
    [
      [-0.074, 0.04],
      [0.012, 0.123, 0.128],
      [0.184, 0.115, 0.118],
      [0.337, 0.098, 0.107, 0, 0.007],
      [0.397, 0.076, 0.086],
    ],
    0.004,
  )
  panel(
    p,
    skydiver ? vermilion : flame,
    [
      [0.158, 0.122, 0.123],
      [0.295, 0.113, 0.114],
      [0.373, 0.109, 0.111],
    ],
    0,
  )
  panel(
    p,
    shell,
    [
      [0.29, 0.117, 0.116],
      [0.365, 0.114, 0.115],
    ],
    0,
  )
  p.oval(navy, 0, 0, 0.343, 0.104, 0.106, 0.102)
  const leg = p.finish(root, 'Thigh', 0.38)
  leg.position.set(side * 0.102, 0, 0.131)
  const knee = joint(leg, 'Knee', 0.34)
  panel(
    p,
    navy,
    [
      [0.347, 0.096, 0.105],
      [0.404, 0.105, 0.102],
      [0.579, 0.094, 0.091],
      [0.688, 0.078, 0.081],
    ],
    0.004,
  )
  panel(
    p,
    teal,
    [
      [0.524, 0.101, 0.1],
      [0.593, 0.1, 0.097],
    ],
    0,
  )
  p.finish(knee, 'Shin', 0.38).position.z = -knee.position.z
  const ankle = joint(knee, 'Ankle', 0.3)
  p.box(rubber, 0, -0.028, 0.718, 0.181, 0.245, 0.21, 0.061, 0, 0, 0.32, 0.005)
  p.box(steel, 0, -0.039, 0.772, 0.189, 0.265, 0.136, 0.05, 0, 0, 0.32)
  p.box(amber, 0, -0.053, 0.804, 0.184, 0.263, 0.095, 0.042, 0, 0, 0.32)
  p.box(rubber, 0, -0.067, 0.847, 0.177, 0.261, 0.055, 0.028, 0, 0, 0.32)
  for (let i = -1; i <= 1; i++)
    p.box(steel, 0, -0.073 + i * 0.06, 0.873 + i * 0.02, 0.118, 0.02, 0.012, 0.006, 0, 0, 0.32)
  const boot = p.finish(ankle, 'Boot', 0.38)
  boot.position.z = -0.64
  const shoe = boot.children
    .filter((o): o is T.Mesh => o instanceof T.Mesh)
    .map((o) => o.geometry.getAttribute('position'))
  const chain = [leg, knee, ankle, boot]
  const local = new T.Matrix4()
  // Project the boot onto local +Z. Whether the heel or toe touches first
  // depends on the stride and knee bend. Root placement stays with the demo.
  function depth() {
    local.identity()
    for (const joint of chain) {
      joint.updateMatrix()
      local.multiply(joint.matrix)
    }
    const m = local.elements
    let lowest = 0
    for (const v of shoe)
      for (let i = 0; i < v.count; i++)
        lowest = Math.max(lowest, m[2] * v.getX(i) + m[6] * v.getY(i) + m[10] * v.getZ(i) + m[14])
    return lowest
  }
  return { arm, elbow, leg, knee, ankle, boot, depth, side }
}

function plume(root: T.Group, ink: Ink) {
  const p = new Part(ink)
  const stripes = [
    '#8d281c',
    '#ff8f30',
    '#5c2422',
    '#ff8f30',
    '#8d281c',
    '#fa6629',
    '#672021',
    '#fff0bf',
  ]
  const radius = [0.058, 0.072, 0.091, 0.102, 0.107, 0.108, 0.099, 0.077, 0.002]
  const bow = (i: number) => -0.075 * (i / stripes.length) ** 2
  for (let j = 0; j < stripes.length; j++) {
    const end = j === stripes.length - 1
    panel(
      p,
      stripes[j],
      [
        [j * 0.076, radius[j], radius[j], bow(j)],
        [
          (j + 0.65) * 0.076,
          end ? 0.057 : T.MathUtils.lerp(radius[j], radius[j + 1], 0.65),
          undefined,
          bow(j + 0.65),
        ],
        [(j + 1) * 0.076, radius[j + 1], radius[j + 1], bow(j + 1)],
      ],
      0.003,
    )
  }
  const tail = p.finish(root, 'Ringed tail', 0.43)
  tail.position.set(0, 0.118, 0.155)
  return tail
}

/** Inflate each fabric cell between its two moving edges. Use a shared
 * vertex grid and short transition strips to keep the paint crisp. */
function sail(root: T.Group, side: number) {
  const palette = [flame, amber, amber, amber, amber, amber, shell, navy, navy, teal, navy]
  const stripes = [0, 0.12, 0.24, 0.36, 0.48, 0.6, 0.71, 0.788, 0.86, 0.91, 0.956, 1]
  const grid = [0]
  for (const t of stripes.slice(1, -1)) grid.push(t - 0.003, t + 0.003)
  grid.push(1)
  const even = Array.from({ length: 13 }, (_, i) => i / 12)
  const span = side ? grid : even
  const chord = side ? even : grid
  const rows = chord.length - 1,
    cols = span.length
  const position = new T.BufferAttribute(new Float32Array((rows + 1) * cols * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  const colors: number[] = [],
    indices: number[] = []
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i
      const paint = side ? span[i] : chord[j]
      const band = stripes.findLastIndex((t) => t <= paint)
      new T.Color(palette[Math.min(palette.length - 1, band)])
        .multiplyScalar((i % 2 ? 0.85 : 1) * (j === rows ? 0.72 : 1))
        .toArray(colors, 3 * k)
      if (i && j) indices.push(k - cols - 1, k - 1, k, k - cols - 1, k, k - cols)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', position)
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.boundingSphere = new T.Sphere(new T.Vector3(), 1.25)
  const cloth = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.77 }),
  )
  cloth.castShadow = true
  root.add(cloth)
  const start = new T.Vector3(),
    end = new T.Vector3(),
    v = new T.Vector3()
  function edge(out: T.Vector3, limb: T.Group, length: number) {
    out.set(0, 0, length).applyQuaternion(limb.quaternion).add(limb.position)
  }
  function inflate(time: number, pressure: number, a: T.Group, b: T.Group) {
    for (let i = 0; i < cols; i++) {
      const u = span[i]
      const puff = Math.sin(Math.PI * u)
      const seam = Math.cos(Math.PI * 2 * u * 8)
      const flutter = 0.008 * Math.sin(18 * time - 6 * u)
      if (side) {
        edge(start, a, 0.565 * u)
        start.x -= side * 0.13 * (1 - u) ** 3
        edge(end, b, 0.53)
        end.x -= side * 0.053 * (1 - u) ** 3
        end.lerp(start, u)
        end.z += 0.19 * u + 0.058 * puff
      } else {
        edge(start, a, 0)
        edge(end, b, 0)
        start.lerp(end, u)
        edge(end, a, 0.747)
        edge(v, b, 0.747)
        end.lerp(v, u)
        end.z -= 0.038 * puff
      }
      for (let j = 0; j <= rows; j++) {
        const t = chord[j]
        v.lerpVectors(start, end, t)
        const camber = Math.sin(Math.PI * t)
        v.y += pressure * (camber * (0.066 + 0.036 * puff - 0.008 * seam) + t * t * flutter)
        position.setXYZ(j * cols + i, v.x, v.y, v.z)
      }
    }
    position.needsUpdate = true
    g.computeVertexNormals()
  }
  return { cloth, inflate }
}

export interface PilotPose {
  spread?: number
  upright?: number
  canopy?: number
  crouch?: number
  stride?: number
  /** Skydiver only, progress from the aircraft step to the freefall arch. */
  exit?: number
  /** Skydiver only, 0 → 1 → 0 as the glove reaches the deployment handle and returns. */
  pull?: number
}

// Compute a two-link reach in shoulder space once. Flare the elbow outward
// so the glove passes around the torso on the way to the pack.
function deploymentReach(arm: T.Group, elbow: T.Group) {
  const toward = handle.clone().sub(arm.position)
  const length = toward.length()
  const along = toward.normalize()
  const upper = elbow.position.z
  const forearm = 0.711 - upper
  const d = (length ** 2 + upper ** 2 - forearm ** 2) / (2 * length)
  const joint = new T.Vector3(1, 0, 0)
    .addScaledVector(along, -along.x)
    .normalize()
    .multiplyScalar(Math.sqrt(upper ** 2 - d ** 2))
    .addScaledVector(along, d)
  const axis = new T.Vector3(0, 0, 1)
  const aim = new T.Quaternion().setFromUnitVectors(axis, joint.clone().normalize())
  const local = along.multiplyScalar(length).sub(joint).normalize().applyQuaternion(aim.clone().invert())
  const bend = new T.Quaternion().setFromUnitVectors(axis, local)
  return (amount: number) => {
    arm.quaternion.slerp(aim, amount)
    elbow.quaternion.slerp(bend, amount)
  }
}

/** Local -Z is the nose. The flight controller owns root orientation. */
export function createPilot(suit: 'wingsuit' | 'skydiver' = 'wingsuit') {
  const skydiver = suit === 'skydiver'
  const root = new T.Group(),
    ink = makeInk()
  const { head, eyes } = aviator(root, ink, skydiver)
  harness(root, ink, skydiver)
  const tail = plume(root, ink)
  // Local wake anchors, left then right. Their vectors are reused on each update.
  const hands: [T.Vector3, T.Vector3] = [new T.Vector3(), new T.Vector3()]
  const sides = [-1, 1].map((s, i) => ({
    ...limbs(root, ink, s, skydiver),
    fabric: skydiver ? undefined : sail(root, s),
    hand: hands[i],
  }))
  const web = skydiver ? undefined : sail(root, 0)
  const pullHandle = skydiver ? deploymentReach(sides[1].arm, sides[1].elbow) : undefined
  const parachute = createCanopy(root)
  const rig = {
    head,
    tail,
    arms: [sides[0].arm, sides[1].arm] as [T.Group, T.Group],
    legs: [sides[0].leg, sides[1].leg] as [T.Group, T.Group],
  }
  let crashed = false,
    opened = true
  const { lerp, clamp, smoothstep } = T.MathUtils
  function crashMode(active: boolean) {
    crashed = active
    for (const { fabric } of sides) if (fabric) fabric.cloth.visible = opened && !active
    if (web) web.cloth.visible = opened && !active
    parachute.root.visible = !active
  }
  function pose(elapsed: number, bank: number, dive: number, speed: number, params: PilotPose = {}) {
    const upright = clamp(params.upright ?? 0, 0, 1)
    const canopy = clamp(params.canopy ?? 0, 0, 1)
    const exit = clamp(params.exit ?? 1 - upright, 0, 1)
    const spread = skydiver
      ? smoothstep(exit, 0, 0.82) * (1 - upright)
      : clamp(params.spread ?? 1, 0, 1) * (1 - smoothstep(canopy, 0, 0.45)) * (1 - upright)
    const squat = clamp(params.crouch ?? 0, 0, 1)
    const stride = clamp(params.stride ?? 0, -1, 1)
    const reach = smoothstep(canopy, 0.14, 0.86)
    opened = spread > 0.12
    crashMode(crashed)
    const tuck = T.MathUtils.clamp(dive, -1, 1)
    const flow = T.MathUtils.smoothstep(speed, 3, 39)
    const roll = Math.sin(bank)
    const breathe = Math.sin(elapsed * 2.9)
    head.position.set(
      0,
      lerp(0.186 - 0.036 * tuck, -0.045 - 0.06 * squat, upright) + 0.004 * breathe,
      -0.529 - 0.042 * upright,
    )
    head.rotation.set(
      lerp(-0.028 - 0.087 * tuck, -Math.PI / 2 - 0.16 * squat, upright),
      -0.29 * roll,
      0.23 * roll,
    )
    eyes.scale.y = 1 - 0.94 * Math.max(0, 1 - Math.abs((elapsed % 3.71) - 3.4) * 13)
    tail.rotation.set(
      -0.072 + 0.044 * tuck + 0.06 * Math.sin(elapsed * 5.4) - upright * (1.04 + 0.34 * squat),
      -0.31 * roll + 0.24 * Math.sin(4.1 * elapsed),
      0,
    )
    const pressure = (0.56 + 0.44 * flow) * (1 - 0.38 * Math.max(tuck, 0))
    const track = Math.max(0, tuck)
    const brake = Math.max(0, -tuck)
    if (skydiver) {
      head.rotation.x -= (0.27 + 0.044 * breathe) * spread
      tail.rotation.x -= (0.5 + 0.12 * Math.sin(elapsed * 8.4)) * spread
    }
    for (const { arm, elbow, leg, knee, ankle, boot, side, fabric, hand } of sides) {
      const turn = side * roll
      const swing = side * stride
      const bent = (1 - spread) * (1 - reach)
      arm.rotation.set(
        lerp(
          -0.1 - 0.45 * squat - 0.54 * swing,
          0.145 + 0.13 * tuck + 0.18 * turn + 0.019 * breathe,
          spread,
        ) *
          (1 - reach),
        side *
          lerp(
            lerp(0.21 + 0.19 * squat, 1.115 - 0.34 * tuck - 0.1 * turn, spread),
            1.91 - 0.28 * turn,
            reach,
          ),
        0,
        'YXZ',
      )
      elbow.rotation.set(
        (0.3 + 0.48 * Math.abs(stride)) * bent + 0.39 * reach,
        side * reach * (0.93 - 0.13 * turn),
        0,
        'YXZ',
      )
      const bend = 0.055 + 0.78 * squat
      leg.rotation.set(
        lerp(bend + 0.53 * swing + 0.47 * reach, -0.035 + 0.064 * tuck + 0.03 * turn, spread),
        lerp(side * (0.093 + 0.065 * reach), side * (0.308 - 0.171 * tuck) + 0.055 * roll, spread),
        0,
        'YXZ',
      )
      knee.rotation.x = -(1 - spread) * (2 * bend + 0.54 * Math.max(0, -swing) + 0.37 * reach)
      ankle.rotation.x = (1 - spread) * (bend - 0.32 - 0.21 * swing)
      if (skydiver) {
        // Air catches the forearms and shins. Sweep the arms back and
        // straighten the legs for a dive. Steer by lowering one elbow.
        const flutter = flow * Math.sin(elapsed * 9.4 + side * 1.3)
        const free = spread * (1 - reach)
        arm.rotation.x = lerp(arm.rotation.x, -0.16 + 0.35 * turn + 0.035 * flutter, free)
        arm.rotation.y = lerp(
          arm.rotation.y,
          side * (1.54 - 1.11 * track + 0.17 * brake - 0.22 * turn),
          free,
        )
        elbow.rotation.x = lerp(elbow.rotation.x, -0.17 + 0.06 * flutter, free)
        elbow.rotation.y = lerp(elbow.rotation.y, side * (1.18 - 1.29 * track + 0.11 * turn), free)
        leg.rotation.x -= (0.11 - 0.06 * track) * free
        leg.rotation.y += side * (0.12 + 0.09 * brake - 0.14 * track) * free
        knee.rotation.x -= (1.03 - 0.98 * track + 0.1 * turn + 0.04 * flutter) * free
        ankle.rotation.x += 0.12 * free
        // Under canopy both hands brake together. Turns pull just the inside toggle.
        const tug = reach * clamp(brake + 1.9 * turn, 0, 1)
        arm.rotation.y -= side * 0.61 * tug
        elbow.rotation.x += 0.58 * tug
        if (side > 0) pullHandle?.(clamp(params.pull ?? 0, 0, 1))
      }
      boot.position.set(0, -0.06 * upright, -0.64 - 0.043 * upright)
      hand
        .set(0, 0, 0.711 - elbow.position.z)
        .applyQuaternion(elbow.quaternion)
        .add(elbow.position)
        .applyQuaternion(arm.quaternion)
        .add(arm.position)
      if (opened) fabric?.inflate(elapsed, pressure * spread, arm, leg)
    }
    if (opened) web?.inflate(elapsed, pressure * spread, sides[0].leg, sides[1].leg)
    parachute.pose(elapsed, canopy, upright, roll, hands)
  }
  pose(0, 0, 0, 0)
  return {
    root,
    hands,
    rig,
    crashMode,
    get bootHeight() {
      return Math.max(sides[0].depth(), sides[1].depth())
    },
    pose,
    dispose() {
      root.removeFromParent()
      root.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.LineSegments) {
          o.geometry.dispose()
          if (o.material !== ink.pigment && o.material !== ink.border) o.material.dispose()
        }
      })
      ink.dispose()
    },
  }
}
