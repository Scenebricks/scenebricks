import * as T from 'three'
import { seeded } from '../../../../apps/playground/art'

/** Paint once, in park coordinates. The court repeats the rider's sunset patch. */
export function court(scene: T.Scene) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 2048
  const c = canvas.getContext('2d')!
  const random = seeded(240)
  const chalk = '#fffae7',
    sea = '#168690',
    ink = '#225268',
    orange = '#fa7139'
  c.scale(canvas.width / 36, canvas.height / 48)
  c.translate(18, 24)
  const light = c.createLinearGradient(-18, -24, 18, 24)
  light.addColorStop(0, '#e3d7cc')
  light.addColorStop(0.55, '#e8cfb6')
  light.addColorStop(1, '#debc9e')
  c.fillStyle = light
  c.fillRect(-18, -24, 36, 48)
  function disk(x: number, z: number, r: number, paint: string) {
    c.fillStyle = paint
    c.beginPath()
    c.arc(x, z, r, 0, 2 * Math.PI)
    c.fill()
  }
  // Painted swells wrap around either end of the course.
  for (const side of [1, -1]) {
    c.save()
    c.scale(side, side)
    for (const [offset, paint] of [
      [-1.05, chalk],
      [-0.96, orange],
      [-0.71, '#f8b652'],
      [-0.55, chalk],
      [-0.43, sea],
      [0, '#52bcb1'],
      [0.8, '#8ed8bb'],
    ] as const) {
      c.save()
      c.translate(offset, 0)
      c.fillStyle = paint
      c.beginPath()
      c.moveTo(18, -22)
      c.bezierCurveTo(8, -18, 17, -5, 11.5, 3)
      c.bezierCurveTo(6.9, 10, 5, 10.7, 8, 15)
      c.bezierCurveTo(10.4, 18.5, 17, 16, 20, 21)
      c.lineTo(20, -22)
      c.fill()
      c.restore()
    }
    for (let i = 0; i < 34; i++) {
      const z = random() * 23 - 11
      disk(14.5 + random() * 3, z, 0.035 + random() ** 3 * 0.16, '#fffbe977')
    }
    // Broken lines keep the central approach visible along the long axis.
    c.fillStyle = chalk
    for (let i = 0; i < 15; i++) c.fillRect(1.69, 2.3 + i, 0.105, 0.51)
    for (let i = 0; i < 4; i++) c.fillRect(-1.79, 2.3 + i, 0.105, 0.51)
    c.restore()
  }
  // Center badge, clipped stripes and foam.
  disk(0, 0, 1.79, chalk)
  disk(0, 0, 1.71, ink)
  disk(0, 0, 1.56, chalk)
  disk(0, 0, 1.46, '#ffb535')
  c.save()
  c.clip()
  disk(0, 0.3, 1.44, orange)
  c.fillStyle = chalk
  c.fillRect(-2, -0.31, 4, 0.068)
  for (const [z, paint] of [
    [-0.08, chalk],
    [0, ink],
    [0.29, sea],
    [0.53, '#4bb6ae'],
    [0.75, ink],
  ] as const) {
    c.fillStyle = paint
    c.beginPath()
    c.moveTo(-1.6, z + 0.12)
    c.bezierCurveTo(-0.4, z + 0.78, -0.13, z - 0.66, 1.6, z - 0.37)
    c.lineTo(1.6, 2)
    c.lineTo(-1.6, 2)
    c.fill()
  }
  c.restore()
  // Expansion joints, fasteners and a little scuffing through the paint.
  for (let x = -18; x < 18; x += 4) {
    for (let z = -24; z < 24; z += 4) {
      c.fillStyle = random() < 0.5 ? '#b37a4510' : '#fffeea0c'
      c.fillRect(x, z, 4, 4)
      c.lineWidth = 0.025
      c.strokeStyle = '#765d514d'
      c.strokeRect(x, z, 4, 4)
      c.strokeStyle = '#fff7e490'
      c.strokeRect(x + 0.03, z + 0.03, 3.94, 3.94)
      for (const i of [0.14, 3.86]) for (const j of [0.14, 3.86]) disk(x + i, z + j, 0.032, '#5e4d425c')
    }
  }
  for (let i = 0; i < 19000; i++) {
    c.fillStyle = i % 3 ? '#85563516' : '#fff9dd55'
    c.fillRect(
      random() * 36 - 18,
      random() * 48 - 24,
      0.024 + random() * 0.038,
      0.04 + random() ** 6 * 0.19,
    )
  }
  // Bake contact shadows into the perimeter, below the solid lips.
  for (const a of [0, 1, 2, 3]) {
    c.save()
    c.rotate((a * Math.PI) / 2)
    const edge = a % 2 ? -18 : -24
    const falloff = c.createLinearGradient(0, edge, 0, edge + 1.45)
    falloff.addColorStop(0, '#352a3d99')
    falloff.addColorStop(0.38, '#40274525')
    falloff.addColorStop(1, '#40274500')
    c.fillStyle = falloff
    c.fillRect(-24, edge, 48, 1.45)
    c.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const floor = new T.Mesh(
    new T.PlaneGeometry(36, 48).rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({ map, roughness: 0.88 }),
  )
  floor.receiveShadow = true
  scene.add(floor)
}
