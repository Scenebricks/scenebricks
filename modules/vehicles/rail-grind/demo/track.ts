import * as T from 'three'
import { scenery, seeded } from '../../../../apps/playground/art'
import type { createSkateboard } from '../../skateboard'
import type { GrindState, Rail } from '../index'

type Board = ReturnType<typeof createSkateboard>['state']

/** The park's straight flat bar. Its crown is the contact line, in metres. */
export function addTrack(scene: T.Scene, rail: Rail, takeoffZ: number) {
  const { add, box, bake } = scenery(scene)
  const { x, y: top, z: start } = rail.start
  const end = rail.end.z
  const length = start - end
  const steel = '#25435a',
    amber = '#ffad21',
    orange = '#f25722',
    cream = '#fff4cf'
  const radius = 0.038

  // Paint the sky reflection into longitudinal facets like the ink on the rider.
  // The bright stripe stays readable even with the mobile shadow map.
  for (const [from, to, tint] of [
    [0, 2, '#f6ffff'],
    [2, 4, '#85c9e8'],
    [4, 5, '#fffadd'],
    [5, 8, '#718fa9'],
    [8, 10, '#425970'],
    [10, 12, steel],
  ] as const) {
    for (const side of [-1, 1]) {
      const step = Math.PI / 12
      const span = to - from
      const face = new T.CylinderGeometry(
        radius,
        radius,
        length - 0.15,
        span,
        1,
        true,
        (side === 1 ? from : -to) * step,
        span * step,
      )
      add(face, tint, x, top - radius, (start + end) / 2, 1, 1, 1, -Math.PI / 2)
    }
  }
  box(steel, x, top - 0.089, (start + end) / 2, 0.051, 0.047, length - 0.13)
  box(orange, x, top - 0.088, (start + end) / 2, 0.054, 0.028, length - 0.14)
  for (const z of [start, end]) {
    add(
      new T.CylinderGeometry(radius, radius, 0.075, 24),
      amber,
      x,
      top - radius,
      z + (z === start ? -0.0375 : 0.0375),
      1,
      1,
      1,
      Math.PI / 2,
    )
  }
  const spans = Math.ceil(length / 2.6)
  for (let i = 0; i <= spans; i++) {
    const z = start - 0.27 - (i * (length - 0.54)) / spans
    box(steel, x, 0.019, z, 0.6, 0.038, 0.16)
    box(amber, x, 0.04, z, 0.46, 0.02, 0.16)
    box(orange, x, top / 2 - 0.02, z, 0.086, top - 0.096, 0.104)
    box(steel, x, 0.079, z, 0.105, 0.074, 0.123)
    box(steel, x, top - 0.118, z, 0.089, 0.064, 0.135)
    for (const s of [-1, 1]) {
      box(cream, x, 0.233 + s * 0.043, z, 0.09, 0.038, 0.108)
      box(orange, x, top - 0.18, z + s * 0.114, 0.051, 0.04, 0.208, -s * 0.8)
      add(new T.CylinderGeometry(0.025, 0.025, 0.016, 6), '#a1b6bf', x + s * 0.259, 0.046, z, 1, 1, 1)
      for (const offset of [0.088, 0.17])
        box(steel, x + s * offset, 0.05, z, 0.036, 0.005, 0.15, 0, -s * 0.43)
    }
  }
  bake()

  // Leave room for a full charge between either chevron and the release mark.
  box(steel, x, 0.003, takeoffZ, 2.44, 0.004, 0.27)
  box(amber, x, 0.006, takeoffZ, 2.32, 0.004, 0.17)
  for (const side of [-1, 1]) {
    for (const offset of [2.2, 2.75])
      box(cream, x + side * 0.25, 0.003, takeoffZ + offset, 0.655, 0.005, 0.12, 0, -side * 0.61)
    for (const z of [start, end]) {
      box(orange, x + side * 0.63, 0.003, z, 0.545, 0.005, 0.086)
      box(orange, x + side * 0.86, 0.003, z + (z === start ? -0.23 : 0.23), 0.085, 0.005, 0.39)
    }
  }
  bake(false)
  return sparks(scene, rail)
}

/** A single draw for the hot flecks thrown from both truck hangers. */
function sparks(scene: T.Scene, rail: Rail) {
  const random = seeded(506)
  const particles = Array.from({ length: 52 }, (_, i) => ({
    side: i & 1 ? 1 : -1,
    truck: i & 2 ? -0.248 : 0.248,
    offset: random(),
    life: 0.09 + random() * 0.18,
    lateral: 0.48 + random() * 1.68,
    lift: -1.65 + random() * 3.2,
    drag: 0.48 + random() * 0.72,
    width: 0.009 + random() * 0.013,
    streak: 0.036 + random() ** 1.5 * 0.29,
  }))
  const shape = new T.OctahedronGeometry()
  const colors: number[] = []
  const pos = shape.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i)
    const tint = new T.Color(z < 0 ? '#ff3d05' : z > 0 ? '#ffffce' : '#ffa52a')
    colors.push(tint.r, tint.g, tint.b)
    pos.setZ(i, z < 0 ? -0.75 : z * 0.25)
  }
  shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const mesh = new T.InstancedMesh(
    shape,
    new T.MeshBasicMaterial({ vertexColors: true }),
    particles.length + 8,
  )
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const glow = new T.Color(1, 3, 10)
  for (let i = particles.length; i < mesh.count; i++) mesh.setColorAt(i, glow)
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)

  const transform = new T.Object3D()
  const axis = new T.Vector3(0, 0, 1)
  const velocity = new T.Vector3()
  return (dt: number, state: GrindState, board: Board) => {
    // Only metal-on-metal contact sheds sparks. Single truck grinds
    // use the rail origin, already positioned under the loaded hanger.
    const twin = state.trick === '50-50'
    mesh.visible =
      state.phase === 'grind' &&
      (twin || state.trick === '5-0' || state.trick === 'Nosegrind') &&
      state.railId === rail.id
    if (!mesh.visible) return
    mesh.position.set(board.position.x, rail.start.y, board.position.z)
    mesh.rotation.y = -board.heading
    const cos = Math.cos(board.heading)
    // Distance drives the trail so it follows slow motion, including still captures.
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i]
      const age = (p.offset + state.distance / (4 * p.life)) % 1
      const t = age * p.life
      // Only shed a spark if this truck was above metal at emission.
      const truck = twin ? p.truck : 0
      const z = board.position.z + (truck + board.speed * t) * cos
      const contact = z <= rail.start.z && z >= rail.end.z && (!dt || board.speed * t < state.distance)
      const fade = contact ? (1 - age * age) * Math.min(1, board.speed / 3) : 0
      const drag = board.speed * p.drag
      velocity.set(p.lateral * p.side, p.lift - 12 * t, drag)
      transform.position.set(p.side * (0.021 + p.lateral * t), (p.lift - 6 * t) * t, truck + drag * t)
      transform.quaternion.setFromUnitVectors(axis, velocity.normalize())
      transform.scale.set(p.width * fade, p.width * fade, p.streak * fade)
      transform.updateMatrix()
      mesh.setMatrixAt(i, transform.matrix)
    }
    // Short, rapidly flaring points at the two metal contact patches.
    for (let i = 0; i < 8; i++) {
      const s = i & 1 ? 1 : -1
      const f = 0.75 + 0.25 * Math.sin(state.distance * 28 + i * 3)
      const down = i & 4 ? 1 : 0
      const truck = twin ? (i & 2 ? -0.248 : 0.248) : 0
      const z = board.position.z + truck * cos
      velocity.set(s, -down * 1.1, down ? 0.52 : 1.87)
      transform.position.set(s * 0.05, -down * 0.025, truck + 0.028)
      transform.quaternion.setFromUnitVectors(axis, velocity.normalize().negate())
      if (z >= rail.end.z && z <= rail.start.z) transform.scale.set(0.022, 0.019, f * 0.22)
      else transform.scale.setScalar(0)
      transform.updateMatrix()
      mesh.setMatrixAt(particles.length + i, transform.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}
