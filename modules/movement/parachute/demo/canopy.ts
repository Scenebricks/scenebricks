import * as T from 'three'

// Coordinates in the inflated canopy frame. Y is up and -Z the leading edge.
const cells = 13
const teal = '#0fcbbc',
  gold = '#ffb118',
  orange = '#ff5713',
  cream = '#fff7dd',
  navy = '#122b4a'
const colors = [navy, teal, cream, orange, gold, orange, navy, orange, gold, orange, cream, teal, navy]
const { smoothstep } = T.MathUtils
function surface(u: number, t: number, top: boolean) {
  const a = u * 0.78
  const x = (4 * Math.sin(a)) / Math.sin(0.78)
  const arch = 4.6 * (Math.cos(a) - 1)
  const z = (t - 0.52) * (2.55 - 0.45 * u * u) + 0.34 * u * u
  const curve = 0.13 * Math.sin(Math.PI * t) - 0.12 * t
  const bulge = Math.abs(Math.sin(((u + 1) * cells * Math.PI) / 2))
  const thickness = (0.19 + 0.125 * bulge) * Math.sqrt(1 - t) * (0.6 + 0.4 * Math.sin(Math.PI * t))
  return new T.Vector3(x, arch + curve + (top ? thickness : -thickness * 0.7), z)
}

// The nylon cells bunch around the centre line before the vents fill.
// Reuse the same fold for the fabric and each line attachment.
function bunched({ x, y, z }: T.Vector3) {
  return new T.Vector3(
    0.043 * x,
    0.21 * y + 0.19 * Math.cos(3.9 * x) + 0.54 * z,
    0.19 * z + 0.034 * Math.sin(7 * x),
  )
}

function foil() {
  const coords: number[] = [],
    tints: number[] = [],
    folded: number[] = [],
    triangles: number[] = []
  function add(point: T.Vector3, color: string, light: number) {
    const { x, y, z } = point
    coords.push(x, y, z)
    bunched(point).toArray(folded, folded.length)
    new T.Color(color).multiplyScalar(light).toArray(tints, tints.length)
  }
  function quad(a: number, b: number, c: number, d: number) {
    triangles.push(a, b, c, a, c, d)
  }
  const depth = [0, 0.058, 0.062, 0.28, 0.5, 0.72, 0.9, 0.94, 0.95, 1]
  const steps = 6,
    n = steps + 1
  for (let cell = 0; cell < cells; cell++) {
    const edge = (i: number) => -1 + (2 * (cell + i / steps)) / cells
    for (const top of [true, false]) {
      const first = coords.length / 3
      for (let j = 0; j < depth.length; j++) {
        const t = depth[j]
        for (let i = 0; i <= steps; i++) {
          const color = t < 0.06 || t > 0.94 ? navy : colors[cell]
          const seam = i === 0 || i === steps
          // Sun filters through the lower skin. Keep the ribs in shade.
          add(surface(edge(i), t, top), color, (seam ? 0.72 : 1) * (top ? 1 : 2.1))
          const k = first + j * n + i
          if (i && j) {
            if (top) quad(k - n - 1, k - 1, k, k - n)
            else quad(k - n - 1, k - n, k, k - 1)
          }
        }
      }
    }
    // Dark cell mouths, side ribs and the closed trailing seam.
    for (let i = 0; i <= steps; i++) {
      const rim = i === 0 || i === steps
      add(surface(edge(i), 0, true), rim ? colors[cell] : navy, rim ? 1 : 0.35)
      add(surface(edge(i), 0, false), rim ? colors[cell] : navy, rim ? 0.8 : 0.3)
      const k = coords.length / 3
      if (i) quad(k - 4, k - 2, k - 1, k - 3)
    }
    for (const i of cell === 0 ? [0, steps] : [steps]) {
      for (const t of depth) {
        add(surface(edge(i), t, true), navy, 0.8)
        add(surface(edge(i), t, false), navy, 0.8)
        const k = coords.length / 3
        if (t) quad(k - 4, k - 2, k - 1, k - 3)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
  g.morphAttributes.position = [new T.Float32BufferAttribute(folded, 3)]
  g.setIndex(triangles)
  g.computeVertexNormals()
  return new T.Mesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.76 }),
  )
}

export function createCanopy(parent: T.Group) {
  const root = new T.Group()
  root.name = 'Parachute'
  parent.add(root)
  const canopy = foil()
  root.add(canopy)
  const attachments: { side: number; brake: boolean; point: T.Vector3; folded: T.Vector3 }[] = []
  function attach(side: number, u: number, t: number, brake: boolean) {
    const point = surface(side * u, t, false)
    attachments.push({ side, brake, point, folded: bunched(point) })
  }
  for (const side of [-1, 1]) {
    for (let i = 1; i <= cells; i += 3) {
      for (const t of [0.062, 0.72]) attach(side, i / cells, t, false)
    }
    for (const u of [0.68, 0.94]) attach(side, u, 1, true)
  }
  const lines = new T.BufferGeometry()
  const vertices = new T.BufferAttribute(new Float32Array(attachments.length * 6), 3).setUsage(
    T.DynamicDrawUsage,
  )
  lines.setAttribute('position', vertices)
  lines.boundingSphere = new T.Sphere(new T.Vector3(), 8)
  const cords = new T.LineSegments(
    lines,
    new T.LineBasicMaterial({ color: '#e6feff', transparent: true, opacity: 0.79 }),
  )
  root.add(cords)
  const anchor = new T.Vector3()
  function pose(time: number, amount: number, upright: number, roll: number, hands: T.Vector3[]) {
    cords.visible = canopy.visible = amount > 0.001
    if (!canopy.visible) return
    const extension = smoothstep(amount, 0, 0.75),
      inflation = smoothstep(amount, 0.24, 1)
    const fold = 1 - inflation
    // Pull out of the reserve pack, stretch the lines first, then inflate.
    const height = 4.66 * extension
    const aft = extension * (0.28 + 1.1 * fold + 0.053 * Math.sin(2.3 * time))
    const angle = (upright * Math.PI) / 2
    canopy.position.set(
      -roll * 0.24 * extension,
      0.24 + height * Math.cos(angle) + aft * Math.sin(angle),
      -0.07 - height * Math.sin(angle) + aft * Math.cos(angle),
    )
    canopy.rotation.set(
      -angle + 0.1 * inflation,
      0.025 * Math.sin(2 * time) * inflation,
      -roll * 0.12 * inflation,
    )
    canopy.scale.setScalar(0.008 + 0.992 * smoothstep(amount, 0, 0.38))
    canopy.morphTargetInfluences![0] = fold
    canopy.updateMatrix()
    for (const [i, { side, brake, point, folded }] of attachments.entries()) {
      const hand = hands[side < 0 ? 0 : 1]
      anchor.lerpVectors(point, folded, fold).applyMatrix4(canopy.matrix)
      if (brake) vertices.setXYZ(i * 2, hand.x, hand.y, hand.z)
      else vertices.setXYZ(i * 2, side * 0.231, 0.044, -0.269)
      vertices.setXYZ(i * 2 + 1, anchor.x, anchor.y, anchor.z)
    }
    vertices.needsUpdate = true
  }
  return { root, pose }
}
