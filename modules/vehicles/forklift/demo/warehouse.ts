import * as T from 'three'
import { seeded } from '../../../../apps/playground/art'

type Fixture = {
  kind: 'upright' | 'shelf' | 'wall' | 'bumper'
  center: T.Vector3
  size: T.Vector3
}
type Box = ReturnType<typeof panels>['box']

/** A single allocation per layer instead of a temporary geometry per beam.
 * All dimensions are in metres relative to the warehouse floor. */
function panels() {
  const xyz: number[] = [],
    rgb: number[] = []
  const tint = new T.Color(),
    point = new T.Vector3(),
    euler = new T.Euler(),
    rotation = new T.Quaternion()
  const cube = new T.BoxGeometry().toNonIndexed().getAttribute('position')
  function box(
    hex: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    tint.set(hex)
    rotation.setFromEuler(euler.set(rx, ry, rz))
    for (let i = 0; i < cube.count; i++) {
      point.set(cube.getX(i) * w, cube.getY(i) * h, cube.getZ(i) * d).applyQuaternion(rotation)
      xyz.push(x + point.x, y + point.y, z + point.z)
      rgb.push(tint.r, tint.g, tint.b)
    }
  }
  function bake(parent: T.Object3D, lit: boolean, shadows = false) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    if (lit) geo.computeVertexNormals()
    const paint = lit
      ? new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.91 })
      : new T.MeshBasicMaterial({ vertexColors: true })
    const mesh = new T.Mesh(geo, paint)
    mesh.castShadow = mesh.receiveShadow = shadows
    parent.add(mesh)
    xyz.length = rgb.length = 0
    return mesh
  }
  return { box, bake }
}

const { PI, sin, cos } = Math
const navy = '#16324c',
  steel = '#405974',
  blue = '#2863ac',
  orange = '#ff6928',
  gold = '#ffbe30'
const wall = '#dee8ef',
  light = '#d5e4ed',
  stripe = '#246581'
const bays = [-6.6, -3.3, 0, 3.3, 6.6]

/** One washable concrete surface, painted in world metres. The rack shadows on
 * the floor are contact shading. The sun casts the moving shadows. */
function floor(scene: T.Scene) {
  let map: T.CanvasTexture | null = null
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    const pixels = 1536
    canvas.width = canvas.height = pixels
    const c = canvas.getContext('2d')!
    const random = seeded(19)
    c.scale(pixels / 24, pixels / 24)
    c.translate(12, 12)
    for (let x = -12; x < 12; x += 3)
      for (let z = -12; z < 12; z += 3) {
        c.fillStyle = ['#a4b6c6', '#a9baca', '#a6b8c7', '#a7bac7'][Math.floor(random() * 4)]
        c.fillRect(x, z, 3, 3)
        c.strokeStyle = '#34475d44'
        c.lineWidth = 0.018
        c.strokeRect(x, z, 3, 3)
      }
    for (let i = 0; i < 4700; i++) {
      c.fillStyle = random() < 0.6 ? '#2f3c4a0f' : '#ffffff20'
      c.fillRect(random() * 24 - 12, random() * 24 - 12, 0.01 + random() * 0.038, 0.015)
    }
    for (let i = 0; i < 8; i++) {
      const x = random() * 12 - 6,
        z = random() * 8 - 1,
        r = random() * 2 + 1.5
      c.strokeStyle = '#3a50680f'
      c.lineWidth = 0.19
      for (const d of [-0.58, 0.58]) {
        c.beginPath()
        c.arc(x, z, r + d, 0, 0.75 * PI)
        c.stroke()
      }
    }
    // Perimeter walkways and high-visibility crosswalks.
    c.fillStyle = '#4b7891'
    for (const s of [-1, 1]) c.fillRect(s * 10.35, -12, s * 1.65, 24)
    c.fillStyle = '#ffcc4d'
    for (const s of [-1, 1]) {
      c.fillRect(s * 10.25, -12, s * 0.115, 24)
      c.fillRect(-10.25, s * 10.6, 20.5, s * 0.115)
    }
    for (const z of [8.6, -10.9]) {
      c.fillStyle = '#fff7dc'
      for (let i = 0; i < 36; i++) c.fillRect(-9.77 + i * 0.55, z, 0.24, 1.15)
    }
    for (let i = 0; i < bays.length; i++) {
      const x = bays[i]
      c.fillStyle = '#ffce49'
      for (const s of [-1, 1]) {
        for (const t of [-1, 1]) {
          c.fillRect(x + s * 0.99, 0.35 + t * 0.86, -s * 0.5, -t * 0.077)
          c.fillRect(x + s * 0.99, 0.35 + t * 0.86, -s * 0.077, -t * 0.38)
        }
      }
      c.fillStyle = '#fff9ec'
      c.textAlign = 'center'
      c.font = '900 .49px Arial, sans-serif'
      c.fillText('A' + (i + 1), x, 1.83)
    }
    for (let x = -8.25; x < 9; x += 3.3) {
      c.fillStyle = '#ffcc49'
      for (const z of [-6.75, -5.35, -3.95, -2.55, -1.15, 0.25, 1.65, 3.05, 4.45, 5.85])
        c.fillRect(x - 0.034, z, 0.068, 0.73)
      c.fillStyle = '#283d50'
      c.fillRect(x - 0.27, -7.86, 0.54, 0.86)
      c.fillStyle = '#ffce4f'
      for (const z of [-7.48, -7.19]) {
        c.beginPath()
        c.moveTo(x - 0.27, z - 0.18)
        c.lineTo(x + 0.27, z + 0.04)
        c.lineTo(x + 0.27, z + 0.19)
        c.lineTo(x - 0.27, z - 0.03)
        c.fill()
      }
    }
    // Skylight pools. Keep the middle slightly cooler to outline the tines.
    c.save()
    c.transform(1, 0, 0.37, 1, 0, 0)
    for (let i = -2; i <= 2; i++) {
      const x = i * 6.2 + 1.55
      const beam = c.createLinearGradient(x - 1.6, 0, x + 1.6, 0)
      beam.addColorStop(0, '#fff3cf00')
      beam.addColorStop(0.2, '#ffecca55')
      beam.addColorStop(0.8, '#fff6df55')
      beam.addColorStop(1, '#fff3cf00')
      c.fillStyle = beam
      for (let n = -12; n < 12; n += 3) c.fillRect(x - 1.6, n, 3.2, 2.75)
    }
    c.restore()
    const shade = (x: number, z: number, w: number, d: number) => {
      c.save()
      c.translate(x, z)
      c.scale(w, d)
      const pool = c.createRadialGradient(0, 0, 0.01, 0, 0, 1)
      pool.addColorStop(0, '#15273cbb')
      pool.addColorStop(1, '#15273c00')
      c.fillStyle = pool
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    for (const x of bays) shade(x, -8.5, 3, 1.65)
    for (let i = 0; i < 6; i++) {
      for (const z of [-7.77, -9.23]) shade(-8.25 + i * 3.3, z, 0.65, 0.56)
    }
    for (let i = 0; i < 4; i++) {
      c.rotate(PI / 2)
      const edge = c.createLinearGradient(0, -12, 0, -10.8)
      edge.addColorStop(0, '#152b42a8')
      edge.addColorStop(1, '#152b4200')
      c.fillStyle = edge
      c.fillRect(-12, -12, 24, 1.2)
    }
    map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
  }
  const plane = new T.Mesh(
    new T.PlaneGeometry(24, 24),
    new T.MeshStandardMaterial({
      color: map ? '#ffffff' : '#abb9c6',
      map,
      roughness: 0.77,
    }),
  )
  plane.rotation.x = -PI / 2
  plane.receiveShadow = true
  scene.add(plane)
}

/** All signage shares a single procedurally printed atlas and material. */
function signs(scene: T.Scene) {
  if (typeof document === 'undefined') return
  const labels = ['A1', 'A2', 'A3', 'A4', 'A5', '01', '02', '03', 'OUT', 'IN', 'LIFT', 'BAY A']
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 768
  const c = canvas.getContext('2d')!
  labels.forEach((text, i) => {
    const x = (i % 4) * 256,
      y = Math.floor(i / 4) * 256
    c.fillStyle = i < 5 ? navy : stripe
    c.fillRect(x, y, 256, 256)
    c.fillStyle = '#f5fcff'
    c.font = '900 172px Arial, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, x + 128, y + 140, 204)
    c.fillStyle = gold
    c.fillRect(x, y + 227, 256, 29)
  })
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const uv: number[] = [],
    points: number[] = []
  function sign(label: string, x: number, y: number, z: number, w: number, h: number, angle = 0) {
    const index = labels.indexOf(label)
    for (const [s, t] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [1, 1],
      [0, 1],
      [0, 0],
    ]) {
      points.push(x + (s - 0.5) * w * cos(angle), y + (t - 0.5) * h, z - (s - 0.5) * w * sin(angle))
      uv.push(((index % 4) + 0.01 + 0.98 * s) / 4, 1 - (Math.floor(index / 4) + 0.99 - 0.98 * t) / 3)
    }
  }
  for (const [i, x] of bays.entries()) {
    sign('A' + (i + 1), x, 6.18, -7.634, 1.1, 0.695)
    for (const y of [1.4, 2.95, 4.5]) sign('A' + (i + 1), x, y, -7.695, 0.192, 0.125)
  }
  for (const [i, x] of [-7.5, 0, 7.5].entries()) sign('0' + (i + 1), -x, 5.11, 11.8, 1.35, 1.03, PI)
  sign('IN', -11.8, 4.95, 4, 1.56, 1.08, PI / 2)
  sign('OUT', 11.8, 4.95, 4, 1.94, 1.08, -PI / 2)
  sign('BAY A', 10, 4.07, -11.78, 3.1, 1.08)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  scene.add(new T.Mesh(geometry, new T.MeshBasicMaterial({ map: tex })))
}

function racks(fixtures: readonly Fixture[], box: Box) {
  for (const { kind, center, size } of fixtures) {
    const { x, y, z } = center
    const { x: w, y: h, z: d } = size
    if (kind === 'upright') {
      box(blue, x, y, z, w, h, d)
      box('#143e78', x, y, z + d * 0.5, 0.45 * w, h, 0.014)
      for (let n = 0; n < 8; n++) box('#102f51', x, 0.64 + n * 0.58, z + d * 0.5 + 0.01, 0.03, 0.1, 0.01)
      box(gold, x, 0.22, z, w + 0.13, 0.44, d + 0.13)
      box(navy, x, 0.24, z, w + 0.14, 0.089, d + 0.14)
      box('#152638', x, 0.042, z, w + 0.19, 0.084, d + 0.19)
      if (z > -8.5) {
        for (let i = 0; i < 4; i++) {
          box(blue, x, 0.87 + i * 1.15, -8.5, 0.066, 0.073, 1.82, i % 2 ? 0.67 : -0.67)
        }
      }
    } else if (kind === 'shelf') {
      // The usable top is exactly at the edge of the matching platform.
      box('#d9b17d', x, y + 0.025, z, w, h - 0.05, d - 0.085)
      box('#75483b', x, y - 0.02, z, w - 0.15, 0.06, d - 0.065)
      for (const side of [-1, 1]) {
        const edge = z + side * (d / 2 - 0.024)
        box(orange, x, y, edge, w, h, 0.048)
        box('#bd4121', x, y - 0.033, edge + side * 0.024, w, 0.012, 0.012)
        for (const end of [-1, 1]) {
          const u = x + (w / 2 - 0.062) * end
          box(orange, u, y, edge, 0.13, h + 0.075, 0.094)
          box('#ffcf77', u, y, edge + side * 0.05, 0.034, 0.034, 0.012)
        }
        box('#fff4dc', x + 0.59, y, edge + side * 0.028, 0.25, 0.089, 0.011)
        box(navy, x + 0.622, y, edge + side * 0.035, 0.108, 0.053, 0.008)
      }
      for (let n = -2; n <= 2; n++) box('#a97a50', x + n * 0.52, y + h / 2, z, 0.013, 0.003, d - 0.095)
    } else if (kind === 'bumper') {
      box(steel, x, y, z, w, h, d)
    }
  }
  for (const x of bays) {
    box(navy, x, 6.18, -7.67, 1.12, 0.72, 0.065)
    for (const s of [-1, 1]) box(steel, x + s * 0.4, 7.56, -7.67, 0.035, 2.09, 0.035)
  }
}

/** Build a loading portal in a local wall frame. Local Z points into the hall. */
function portal(x: number, box: Box, glow: Box) {
  box(navy, x, 2.04, 0.018, 4.85, 4.08, 0.17)
  box('#7898ac', x, 1.99, 0.11, 4.37, 3.98, 0.042)
  for (let n = 1; n < 9; n++) box('#597287', x, n * 0.44, 0.14, 4.37, 0.029, 0.02)
  for (let i = -1; i < 2; i++) {
    box(navy, x + i * 1.23, 2.38, 0.155, 1.12, 0.4, 0.044)
    glow('#b3d9ee', x + i * 1.23, 2.38, 0.18, 1, 0.292, 0.016)
  }
  box('#b1cddd', x, 4.22, 0.052, 5.05, 0.28, 0.33)
  box(gold, x, 0.11, 0.138, 4.4, 0.095, 0.03)
  for (const s of [-1, 1]) {
    box(steel, x + s * 2.34, 2.01, 0.106, 0.22, 4.02, 0.18)
    box(gold, x + s * 2.34, 0.73, 0.23, 0.18, 1.46, 0.17)
    for (let i = 0; i < 3; i++) box(navy, x + s * 2.34, 0.21 + i * 0.45, 0.23, 0.19, 0.18, 0.19)
  }
  glow('#39fcd4', x + 2.54, 1.66, 0.115, 0.14, 0.14, 0.12)
}

function hall(scene: T.Scene) {
  const shell = panels()
  const fixtures = panels()
  function wallFrame(angle: number, build: Box): Box {
    return (c, u, y, depth, w, h, d, rx = 0, ry = 0, rz = 0) => {
      const z = depth - 12
      build(
        c,
        cos(angle) * u + sin(angle) * z,
        y,
        -sin(angle) * u + cos(angle) * z,
        w,
        h,
        d,
        rx,
        angle + ry,
        rz,
      )
    }
  }
  for (let side = 0; side < 4; side++) {
    const angle = (PI * side) / 2
    const box = wallFrame(angle, shell.box),
      glow = wallFrame(angle, fixtures.box)
    box(wall, 0, 6.94, -0.16, 24.25, 3.52, 0.3)
    box(navy, 0, 5.42, 0.06, 24.2, 0.24, 0.19)
    for (let i = -2; i <= 2; i++) {
      const x = i * 4.8
      box(steel, x, 6.95, 0.015, 4.67, 1.94, 0.14)
      glow('#a5dff9', x, 7.33, 0.095, 4.51, 1.02, 0.04)
      glow('#daeff5', x, 6.44, 0.095, 4.51, 0.8, 0.04)
      for (let n = -2; n <= 2; n++) box(steel, x + n * 0.89, 6.95, 0.12, 0.056, 1.88, 0.038)
      box(steel, x, 6.85, 0.12, 4.55, 0.06, 0.04)
      box(light, x, 6.03, 0.19, 4.69, 0.105, 0.38)
    }
    for (let i = -12; i <= 12; i += 6) {
      if (side === 2 && i === 0) continue
      box(steel, i, 4.25, 0.15, 0.23, 8.5, 0.38)
      box('#93b2c4', i, 4.25, 0.35, 0.29, 8.5, 0.048)
      box(stripe, i, 0.7, 0.25, 0.39, 1.4, 0.42)
      box(gold, i, 1.34, 0.25, 0.4, 0.14, 0.43)
    }
    if (side === 0 || side === 2) {
      box(wall, 0, 2.68, -0.17, 24.02, 5.36, 0.3)
      box(stripe, 0, 0.94, -0.002, 24, 1.88, 0.024)
      box(orange, 0, 1.97, -0.002, 24, 0.12, 0.024)
      for (let i = -23; i <= 23; i++) box('#c6d7dd', i * 0.5, 3.63, 0.004, 0.033, 3.16, 0.026)
      if (side === 0) {
        for (const x of [-10, 10]) {
          box(navy, x, 1.33, 0.045, 1.67, 2.66, 0.088)
          box('#248d86', x, 1.27, 0.1, 1.48, 2.54, 0.02)
          box(navy, x, 1.81, 0.13, 0.86, 0.59, 0.025)
          glow('#cff5ff', x, 1.81, 0.15, 0.77, 0.5, 0.025)
          box(gold, x, 1.1, 0.14, 1.22, 0.097, 0.04)
          glow('#38f5bd', x, 2.92, 0.06, 0.74, 0.28, 0.16)
        }
        box(stripe, 10, 4.07, 0.17, 3.17, 1.17, 0.07)
      } else for (const x of [-7.5, 0, 7.5]) portal(x, box, glow)
    } else {
      // Storage beyond the play area, recessed into the two side walls.
      const facing = side === 1 ? -1 : 1
      box(wall, facing * 6, 2.68, -0.16, 12, 5.36, 0.3)
      box(stripe, facing * 6, 0.88, 0, 12, 1.76, 0.014)
      box(orange, facing * 6, 1.84, 0, 12, 0.08, 0.014)
      portal(facing * 4, box, glow)
      box('#6d8495', -facing * 6, 2.68, -2, 12, 5.36, 0.25)
      for (let j = 0; j < 4; j++) {
        const x = -facing * (1.5 + j * 3)
        for (let k = 0; k < 3; k++) {
          const y = 0.16 + k * 1.55
          box(orange, x, y, -0.69, 2.87, 0.135, 1.35)
          for (const s of [-1, 1]) {
            const u = x + s * 0.67
            box('#ba7c45', u, y + 0.124, -0.76, 1.26, 0.11, 1.18)
            const height = 0.72 + ((j * 5 + k * 3 + s + side) % 4) * 0.14
            const color = ['#dda663', '#a1b8c2', '#d8b88b', '#babbb7'][(j + 2 * k + s + side) % 4]
            box(color, u, y + 0.18 + height / 2, -0.76, 1.18, height, 1.1)
            box('#f3f0d6', u - 0.23, y + 0.18 + height * 0.65, -0.2, 0.38, 0.17, 0.03)
            for (const a of [-1, 1])
              box('#526a7b', u + a * 0.5, y + 0.18 + height / 2, -0.76, 0.035, height + 0.012, 1.12)
          }
        }
        for (const t of [-1, 1]) box(blue, x + t * 1.42, 2.47, -0.08, 0.11, 4.94, 0.13)
      }
      box(navy, -facing * 6, 0.14, 0.068, 12, 0.28, 0.18)
      box(gold, -facing * 6, 0.26, 0.079, 12, 0.09, 0.19)
    }
  }
  // Clerestory and trusses are not shadow casters. Keep the directional key
  // unobstructed where the player needs to judge the gap under the pallet.
  shell.box('#bccbda', 0, 8.69, 0, 24.3, 0.18, 24.3)
  for (const x of [-9, -3, 3, 9]) {
    fixtures.box('#c7edff', x, 8.55, 0, 2.7, 0.05, 24)
    for (let z = -11; z <= 11; z += 2) shell.box(steel, x, 8.47, z, 2.76, 0.12, 0.062)
  }
  for (const z of [-9, -3, 3, 9]) {
    for (const y of [7.49, 8.33]) shell.box(steel, 0, y, z, 24, 0.167, 0.17)
    for (let i = 0; i < 16; i++)
      shell.box('#657f91', -11.25 + i * 1.5, 7.91, z, 1.72, 0.08, 0.08, 0, 0, i % 2 ? 0.52 : -0.52)
    for (const x of [-9, -3, 3, 9]) {
      shell.box(navy, x, 7.25, z, 2.4, 0.16, 0.64)
      fixtures.box('#fffde9', x, 7.15, z, 2.2, 0.06, 0.49)
    }
  }
  shell.bake(scene, true)
  fixtures.bake(scene, false)
  signs(scene)
}

function targetMarker(scene: T.Scene) {
  const group = new T.Group()
  scene.add(group)
  const solid = '#31ffe0'
  const outline = '#02605b'
  const flash = '#e3fff6'
  // Bake the footprint separately from the moving arrow.
  const { box, bake } = panels()
  for (const s of [-1, 1]) {
    const x = s * 0.775
    box(solid, x, 0.02, 0, 0.05, 0.027, 1.32)
    box(solid, 0, 0.02, s * 0.66, 1.55, 0.027, 0.05)
    for (const z of [-0.66, 0.66]) {
      box(outline, x, 0.205, z, 0.069, 0.39, 0.069)
      box(solid, x, 0.285, z, 0.074, 0.26, 0.074)
      box(flash, x, 0.443, z, 0.074, 0.057, 0.074)
    }
  }
  bake(group, false)
  for (const s of [-1, 1]) {
    box(outline, s * 0.14, 0, 0, 0.458, 0.185, 0.085, 0, 0, s * 0.6)
    box(solid, s * 0.14, 0.014, 0, 0.387, 0.101, 0.092, 0, 0, s * 0.6)
    box(flash, s * 0.102, 0.2, 0, 0.294, 0.052, 0.055, 0, 0, s * 0.6)
  }
  const arrow = bake(group, false)
  return (time: number, goal: { x: number; y: number; z: number } | null) => {
    group.visible = !!goal
    if (!goal) return
    group.position.set(goal.x, goal.y, goal.z)
    arrow.position.set(0, 0.84 + 0.085 * sin(time * 4), 0.72)
  }
}

export function createWarehouse(scene: T.Scene, fixtures: ReadonlyArray<Fixture>) {
  scene.background = new T.Color('#b2dcfa')
  scene.fog = new T.Fog('#dcebf5', 8, 52)
  const sun = new T.DirectionalLight('#fff1ce', 2.07)
  sun.position.set(7, 13, 6)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.016
  sun.shadow.bias = -0.00024
  sun.shadow.radius = 2.1
  Object.assign(sun.shadow.camera, {
    left: -17.3,
    right: 17.3,
    bottom: -17,
    top: 17,
    near: 0.3,
    far: 39,
  })
  sun.shadow.camera.updateProjectionMatrix()
  const bounce = new T.DirectionalLight('#d3e5ff', 0.88)
  bounce.position.set(-5, 7, -7)
  scene.add(sun, bounce, new T.HemisphereLight('#edf6ff', '#a7b6cb', 1.98))
  floor(scene)
  hall(scene)
  const structure = panels()
  racks(fixtures, structure.box)
  structure.bake(scene, true, true)
  return { update: targetMarker(scene) }
}
