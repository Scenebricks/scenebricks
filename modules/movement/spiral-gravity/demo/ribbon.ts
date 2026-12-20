import * as T from 'three'
import { scenery } from '../../../../apps/playground/art'
import type { SpiralTrack } from '../index'

/** Extrude the walking strip, side bumpers and panel markings in the same
 * rolled coordinate system used by the collision and contact solver. */
export function ribbon(scene: T.Scene, track: SpiralTrack) {
  const surface = track.sample(0)
  const half = track.width * 0.5
  const cyan = '#6cfff7',
    shell = '#dceef4',
    ruby = '#ff6935',
    navy = '#283a5b'
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const lit: number[] = [],
    accents: number[] = [],
    lights: number[] = []
  const tint = new T.Color()
  const p = new T.Vector3()
  function strip(
    color: string,
    l: number,
    r: number,
    a: number,
    b: number,
    glow = false,
    start = 0,
    end = track.length,
  ) {
    const verts = glow ? lit : positions
    const meshColors = glow ? accents : colors
    const tris = glow ? lights : indices
    const count = Math.ceil((end - start) * 3)
    tint.set(color)
    for (let i = 0; i <= count; i++) {
      const distance = start + ((end - start) * i) / count
      const index = verts.length / 3
      for (let side = 0; side < 2; side++) {
        track.sample(distance, side ? r : l, surface)
        p.copy(surface.position).addScaledVector(surface.up, side ? b : a)
        verts.push(p.x, p.y, p.z)
        meshColors.push(tint.r, tint.g, tint.b)
      }
      if (i < count) tris.push(index, index + 1, index + 3, index, index + 3, index + 2)
    }
  }
  strip('#2b4362', -half, half, 0, 0)
  strip(navy, half, -half, -0.36, -0.36)
  for (const s of [-1, 1]) {
    strip('#172944', s * half, s * half, 0, -0.36)
    strip(shell, s * (half - 0.36), s * (half - 0.01), 0.012, 0.012)
    strip('#115778', s * (half - 0.41), s * (half - 0.36), 0.014, 0.014)
    strip(cyan, s * (half - 0.47), s * (half - 0.41), 0.016, 0.016, true)
    strip('#6a91ac', s * 0.9, s * 0.92, 0.012, 0.012)
    strip('#5496c5', s * (half - 0.96), s * (half - 0.94), 0.012, 0.012)
    strip(cyan, s * (half + 0.01), s * (half + 0.01), -0.17, -0.08, true)
    strip('#6ad0da', s * (half - 0.44), s * (half - 0.4), -0.375, -0.375, true)
  }
  const props = scenery(scene)
  const euler = new T.Euler(),
    q = new T.Quaternion()
  const y = new T.Vector3(0, 1, 0)
  function box(c: string, d: number, l: number, h: number, w: number, t: number, f: number, yaw = 0) {
    track.sample(d, l, surface)
    p.copy(surface.position).addScaledVector(surface.up, h)
    euler.setFromQuaternion(q.setFromAxisAngle(y, yaw).premultiply(surface.rotation))
    props.box(c, p.x, p.y, p.z, w, t, f, euler.x, euler.y, euler.z)
  }
  for (let i = 0; i < track.length - 1; i += 1.25) {
    for (const sign of [-1, 1]) {
      box('#7397b8', i, sign * (half - 0.64), 0.015, 0.15, 0.012, 0.045)
      if (i % 5 !== 0) continue
      box('#35466c', i, sign * half, -0.19, 0.12, 0.42, 0.34)
      box('#b3cddf', i, sign * half, 0.05, 0.11, 0.07, 0.3)
      box('#1c314c', i, sign * (half + 0.13), -0.16, 0.2, 0.26, 0.32)
      box(cyan, i, sign * (half + 0.235), -0.16, 0.02, 0.14, 0.2)
    }
    if (i % 5 === 0) {
      box('#182e4d', i, 0, -0.475, track.width - 0.18, 0.26, 0.28)
      for (const s of [-1, 1]) box('#2c4266', i, s * 1.37, -0.65, 0.45, 0.22, 0.6)
    }
  }
  for (let i = 3; i < track.length - 1; i += 8) {
    for (let j = 0; j < 2; j++) {
      for (const s of [-1, 1])
        box(j ? cyan : '#57a5c2', i + j * 0.45, s * 0.26, 0.018, 0.61, 0.016, 0.105, -s * 0.52)
    }
  }
  const gates = [1, track.length - 1]
  for (let i = 0; i <= track.turns * 4; i++) gates.push(track.lead + (track.perTurn * i) / 4)
  for (const d of gates) {
    strip('#acd2dd', -half + 0.4, half - 0.4, 0.02, 0.02, false, d - 0.05, d + 0.05)
    for (const sign of [-1, 1]) {
      const x = sign * (half + 0.21)
      // Keep markers on the spectator side below the runner's feet.
      if (sign < 0) {
        box(navy, d, x, 0.48, 0.37, 1.95, 0.42)
        box(ruby, d, x, 1.2, 0.43, 0.68, 0.49)
        box(shell, d, x, 1.56, 0.44, 0.09, 0.5)
        box(cyan, d, x, 0.55, 0.38, 0.62, 0.44)
      } else {
        box(navy, d, x, -0.18, 0.37, 0.5, 0.54)
        box(ruby, d, x, 0.11, 0.43, 0.14, 0.56)
        box(shell, d, x, 0.2, 0.44, 0.04, 0.57)
      }
      strip(ruby, sign * (half - 0.36), sign * (half - 0.01), 0.02, 0.02, false, d - 0.88, d + 0.88)
      for (let n = 0; n < 3; n++)
        box(ruby, d - 0.22 * n - 0.28, sign * (half - 0.82), 0.015, 0.54, 0.016, 0.13, -sign * 0.35)
    }
  }
  props.bake(false)
  function add(pos: number[], col: number[], idx: number[], bright = false) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    const mat = bright
      ? new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
      : new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.68 })
    scene.add(new T.Mesh(g, mat))
  }
  add(positions, colors, indices)
  add(lit, accents, lights, true)
}
