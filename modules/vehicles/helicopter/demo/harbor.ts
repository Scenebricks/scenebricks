import * as T from 'three'
import { scenery, seeded, sky } from '../../../../apps/playground/art'
import { pads } from './run'
const cream = '#ffeed3',
  blue = '#215171',
  red = '#f34f37',
  teal = '#218f99',
  stone = '#9b9288',
  gold = '#ffbe41',
  night = '#223951',
  white = '#fff7df'

export function harbor(scene: T.Scene) {
  const sunVector = new T.Vector3(-31, 55, 18)
  sky(scene, '#459eec', '#ffe2ba', sunVector)
  scene.fog = new T.FogExp2('#ffead7', 0.0105)
  const sun = new T.DirectionalLight('#ffe0b2', 2.35)
  sun.position.copy(sunVector)
  sun.target.position.z = -16
  scene.add(sun, sun.target, new T.HemisphereLight('#fffbf8', '#cce9ff', 1.6))
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -41, right: 41, top: 44, bottom: -44, near: 0.25, far: 174 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.028
  sun.shadow.bias = -0.00025
  sun.shadow.radius = 2
  sun.shadow.camera.updateProjectionMatrix()
  const { box, add, rock, bake, cone } = scenery(scene)
  const random = seeded(938)
  const pi = Math.PI
  function drum(color: string, x: number, y: number, z: number, r: number, h: number, top = 1) {
    add(new T.CylinderGeometry(top, 1, 1, 24), color, x, y, z, r, h, r)
  }
  function paintRing(c: string, x: number, y: number, z: number, r: number, width: number) {
    add(new T.RingGeometry(r - width, r, 72), c, x, y, z, 1, 1, 1, -pi / 2)
  }
  box('#208eac', 0, -1.3, 0, 370, 0.5, 370)
  for (let i = 0; i < 500; i++) {
    const x = random() * 140 - 70,
      z = random() * 140 - 90
    box(i % 2 ? '#49c6ca' : '#73d2d0', x, -1.04, z, random() * 2.6 + 0.3, 0.02, 0.05 + random() * 0.2)
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 2 * pi
    const r = 89 + random() * 18,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r - 20
    rock('#4e8199', x, -3, z, 24, 9 + random() * 33, 17, a, 0.35)
    rock('#49878a', x * 0.91, -3, z * 0.91, 18, 5 + random() * 11, 18, a, 0.2)
  }
  bake(false)
  for (const side of [-1, 1]) {
    box('#54c5c3', side * 47, -1.033, -20, 47, 0.045, 113)
    box('#95dbd2', side * 47, -1.001, -20, 37, 0.051, 101)
    box(stone, side * 47, -0.25, -20, 32, 2.5, 99)
    box('#5b7481', side * 36, 1.02, -20, 4, 0.06, 99)
    for (let i = 0; i < 20; i++) box(cream, side * 36, 1.07, 28 - 5 * i, 0.12, 0.025, 2.4)
    for (let i = 0; i < 13; i++) {
      const z = 26 - i * 8
      const x = side * 32.1
      if ((i + (side > 0 ? 0 : 1)) % 3 === 0) {
        drum('#88614b', x, 2.61, z, 0.17, 3.5)
        for (let k = 0; k < 5; k++) {
          const a = (k * 2 * pi) / 5
          rock('#2f9560', x + Math.cos(a), 4.57, z + Math.sin(a), 1.6, 0.41, 0.67, -a, 0.12)
        }
      } else {
        box(night, x, 0.37, z, 2, 3, 2)
        box(white, x, 2, z, 2, 0.4, 2)
      }
      for (let row = 0; row < 2; row++) {
        const h = 3 + random() * (row ? 23 : 10),
          w = 5.2 + random() * 2
        const cx = side * (44 + row * 12)
        const c = [cream, '#83c7ca', '#df7360', '#ffd782', '#6298bb'][Math.floor(random() * 5)]
        box(c, cx, h / 2 + 1, z, w, h, 6.9)
        box(cream, cx, h + 1.1, z, w + 0.3, 0.28, 7.25)
        box('#6e869a', cx, h + 1.6, z, 2, 1.2, 1.8)
        for (let floor = 0; floor < Math.floor(h / 2); floor++) {
          box(blue, cx - (side * w) / 2, 2.11 + 2 * floor, z, 0.11, 0.94, 5.5)
          box(blue, cx, 2.11 + 2 * floor, z + 3.46, w * 0.72, 0.94, 0.1)
        }
      }
    }
    for (let i = 0; i < 4; i++) {
      const x = side * (20 + 3 * i),
        z = 9 - i * 15
      box('#665e56', x, -0.4, z, 21, 0.97, 3)
      box('#b58662', x, 0.092, z, 21, 0.093, 3.1)
      for (let j = 0; j < 3; j++) {
        const x1 = x + (j - 1) * 6
        drum(night, x1, 0.22, z + 1.4, 0.227, 0.87)
        drum(white, x1, 0.64, z + 1.4, 0.237, 0.2)
      }
      const bargeX = x - side * 6,
        bargeZ = z - 3.21
      box(night, bargeX, -0.42, bargeZ, 7, 0.92, 2.7)
      box(i % 2 ? red : teal, bargeX, 0.09, bargeZ, 7, 0.38, 2.75)
      box(cream, bargeX, 0.47, bargeZ, 6.93, 0.39, 2.69)
      box(blue, bargeX + 1.53, 1.38, bargeZ, 2.5, 1.47, 2.32)
      box(white, bargeX + 1.53, 2.12, bargeZ, 2.73, 0.16, 2.5)
      box(cream, bargeX + 1.53, 0.93, bargeZ, 2.56, 0.46, 2.41)
      drum(white, bargeX + 1.53, 2.97, bargeZ, 0.065, 1.8)
    }
  }
  for (const side of [-1, 1]) {
    const z = side === 1 ? 25 : -65
    box(night, 0, 4, z, 82, 1.45, 6)
    box(white, 0, 4.87, z, 82, 0.16, 6.1)
    for (const s of [-1, 1]) {
      const x = s * 17
      box(cream, x, -0.29, z, 5, 1.5, 8)
      for (const f of [-1, 1]) {
        const Z = z + f * 2.84
        box(red, x, 10, Z, 1.59, 23, 0.99)
        box(cream, x, 20.8, Z, 1.64, 0.47, 1.04)
        for (let j = 0; j < 7; j++) {
          const len = (j + 1) * 1.93,
            height = 15 - j * 0.89,
            span = Math.hypot(len, height)
          for (const k of [-1, 1])
            box(
              cream,
              x + (k * len) / 2,
              4.92 + height / 2,
              Z,
              0.095,
              span,
              0.097,
              0,
              0,
              k * Math.atan2(len, height),
            )
        }
      }
      box(red, x, 18, z, 1.57, 1.18, 5.82)
    }
  }
  bake()
  for (const [i, p] of pads.entries()) {
    const { x, y, z, w, d } = p
    if (i) {
      box(i === 2 ? cream : '#ed8456', x, (y - 1.1) / 2, z, w - 0.94, y + 0.42, d - 0.84)
      for (let j = 1; j < y; j += 2) box(blue, x, j - 0.44, z, w - 0.75, 0.95, d - 0.72)
    }
    box(night, x, y - 0.42, z, w, 0.8, d)
    box(i ? blue : '#727c81', x, y - 0.025, z, w, 0.05, d)
    for (const f of [-1, 1]) {
      box(cream, x + f * (w / 2 - 0.42), y + 0.016, z, 0.11, 0.025, d - 0.76)
      box(cream, x, y + 0.016, z + f * (d / 2 - 0.42), w - 0.76, 0.025, 0.11)
      for (const k of [-1, 1]) {
        drum(night, x + f * (w / 2 - 0.3), y + 0.128, z + k * (d / 2 - 0.34), 0.135, 0.36)
        drum(gold, x + f * (w / 2 - 0.3), y + 0.37, z + k * (d / 2 - 0.34), 0.135, 0.14)
      }
      for (let k = 0; k < 12; k++)
        box(
          k % 2 ? gold : night,
          x + (f * w) / 2,
          y - 0.33,
          z + ((k - 5.5) * d) / 12,
          0.09,
          0.63,
          d / 12,
        )
    }
    paintRing(cream, x, y + 0.046, z, i ? 4.2 : 2.6, 0.13)
    paintRing(i === 1 ? gold : '#55dac3', x, y + 0.052, z, i ? 3.8 : 2.24, 0.27)
    if (i === 2) {
      for (const f of [-1, 1]) box(white, x + 1.1 * f, y + 0.05, z, 0.65, 0.045, 3.92)
      box(white, x, y + 0.05, z, 2.3, 0.045, 0.59)
    }
    if (i === 1)
      for (const s of [-1, 1])
        for (const f of [-1, 1]) {
          box(gold, x + 2.12 * s, y + 0.046, z + 2.12 * f, 0.17, 0.04, 1.18)
          box(gold, x + 2.12 * s, y + 0.046, z + 2.12 * f, 1.18, 0.04, 0.17)
        }
  }
  for (const x of [-8.25, 8.25]) {
    for (let i = 0; i < 6; i++) {
      const z = -8.5 - i * 2.75
      drum(white, x, -0.56, z, 0.26, 0.92)
      drum(gold, x, -0.18, z, 0.265, 0.375)
    }
  }
  for (let i = 0; i < 4; i++) {
    const x = -14.1,
      z = -48 + i * 1.5
    rock('#546472', x, -1.51, z, 4, 2.5, 3.3)
  }
  drum(cream, -14, 4, -46, 2.1, 7.8, 0.72)
  drum(red, -14, 4, -46, 1.92, 2, 0.9)
  drum(night, -14, 8, -46, 2.04, 0.53)
  drum('#ffda76', -14, 9.3, -46, 1.17, 2)
  cone(red, -14, 10.85, -46, 1.94, 1.5)
  bake()
  const marker = new T.Mesh(
    new T.RingGeometry(4.32, 4.56, 72),
    new T.MeshBasicMaterial({ color: '#80ffda', transparent: true }),
  )
  marker.rotation.x = -pi / 2
  scene.add(marker)
  const wash = new T.Mesh(
    new T.RingGeometry(2.5, 2.61, 48),
    new T.MeshBasicMaterial({ color: '#d0ffff', transparent: true }),
  )
  wash.rotation.x = -pi / 2
  scene.add(wash)
  return function animate(time: number, position: T.Vector3, index: number, complete: boolean) {
    const p = pads[index]
    marker.visible = !complete
    marker.position.set(p.x, p.y + 0.081, p.z)
    marker.material.opacity = 0.58 + 0.28 * Math.cos(5 * time)
    marker.scale.setScalar(index === 0 ? 0.64 : 1)
    wash.visible = Math.abs(position.z + 13.4) < 5.9 && Math.abs(position.x) < 5
    wash.position.set(position.x, -0.988, position.z)
    wash.scale.setScalar(1.18 + (time % 1))
    wash.material.opacity = 0.48 * (1 - (time % 1))
  }
}
