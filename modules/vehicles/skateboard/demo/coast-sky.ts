import * as T from 'three'
import { seeded } from '../../../../apps/playground/art'

/** Paint in degrees of azimuth and elevation, keeping details crisp near the horizon. */
export function paintSky(scene: T.Scene, capture: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = capture ? 4608 : 3600
  canvas.height = canvas.width / 4
  const brush = canvas.getContext('2d', { alpha: false })!
  const pixels = canvas.width / 360
  brush.setTransform(pixels, 0, 0, -pixels, canvas.width / 2, 72 * pixels)
  const air = brush.createLinearGradient(0, -3, 0, 63)
  for (const [t, c] of [
    [0, '#fff5d7'],
    [0.096, '#abe9fa'],
    [0.24, '#59c4f6'],
    [0.48, '#228bef'],
    [0.82, '#1362c3'],
    [1, '#1652a6'],
  ] as const) {
    air.addColorStop(t, c)
  }
  brush.fillStyle = air
  brush.fillRect(-180, -18, 360, 90)
  const halo = brush.createRadialGradient(-51, 30, 0, -51, 30, 54)
  halo.addColorStop(0, '#ffffeb')
  halo.addColorStop(0.036, '#fffef8')
  halo.addColorStop(0.045, '#ffffeea1')
  halo.addColorStop(0.17, '#fffedd50')
  halo.addColorStop(0.62, '#fff6cc24')
  halo.addColorStop(1, '#fffae000')
  brush.fillStyle = halo
  brush.fillRect(-115, -18, 130, 90)

  // A long tapering stroke with an asymmetric edge.
  function stroke(x: number, y: number, length: number, h: number, bend: number, color: string) {
    brush.fillStyle = color
    brush.beginPath()
    brush.moveTo(x, y)
    brush.quadraticCurveTo(x + 0.45 * length, y + bend + h, x + length, y + bend)
    brush.bezierCurveTo(
      x + 0.72 * length,
      y + 0.96 * bend - h,
      x + 0.32 * length,
      y + 0.64 * bend - 0.32 * h,
      x,
      y,
    )
    brush.fill()
  }
  function bank(x: number, y: number, w: number, h: number, seed: number) {
    const rnd = seeded(seed)
    brush.save()
    brush.translate(x, y)
    const silhouette = new Path2D()
    function lobe(px: number, py: number, rx: number, ry: number) {
      silhouette.moveTo(px + rx, py)
      silhouette.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2)
    }
    lobe(0, 0, w * 0.51, h * 0.105)
    const center = (rnd() - 0.5) * 0.35
    const billows: [number, number, number, number][] = []
    for (let i = 0; i < 27; i++) {
      const p = (i + rnd()) / 27 - 0.5
      const power = Math.exp(-17 * (p - center) ** 2)
      const peak = (0.07 + power * 0.78) * h * (0.7 + rnd() * 0.4)
      const size = (0.025 + 0.056 * power) * w * (0.83 + rnd() * 0.46)
      const x = p * w
      lobe(x, peak * 0.38, size, peak * 0.58)
      billows.push([x, peak * 0.61, size, peak * 0.46])
      for (let n = 0; n < 4; n++) {
        const a = rnd() * Math.PI
        const r = 0.15 + rnd() * 0.26
        lobe(
          x + size * 0.77 * Math.cos(a),
          peak * (0.58 + 0.29 * Math.sin(a)),
          size * r,
          peak * 0.32 * r,
        )
      }
    }
    const body = brush.createLinearGradient(0, -h * 0.13, 0, h * 0.83)
    body.addColorStop(0, '#93c2e6')
    body.addColorStop(0.29, '#c1e0f5')
    body.addColorStop(0.48, '#e3f5fc')
    body.addColorStop(0.85, '#fffef0')
    body.addColorStop(1, '#fffcec')
    brush.fillStyle = body
    brush.fill(silhouette)
    brush.save()
    brush.clip(silhouette)
    // Keep tiered white crowns and cool, broken blue undersides.
    for (const [px, py, rx, ry] of billows.sort((a, b) => b[1] - a[1])) {
      const light = brush.createLinearGradient(
        px - rx * 0.24,
        py + ry * 0.72,
        px + rx * 0.22,
        py - ry * 0.66,
      )
      light.addColorStop(0, '#fffdf1')
      light.addColorStop(0.5, '#f5feff')
      light.addColorStop(0.59, '#e5f6fc')
      light.addColorStop(1, '#c2e5f600')
      brush.fillStyle = light
      brush.beginPath()
      brush.ellipse(px, py, rx * 1.1, ry * 1.23, 0, 0, Math.PI * 2)
      brush.fill()
    }
    for (let i = 0; i < 21; i++) {
      stroke(
        (rnd() - 0.57) * w,
        h * (rnd() * 0.21 - 0.05),
        w * (0.07 + rnd() * 0.27),
        h * (0.028 + rnd() * 0.074),
        h * (rnd() - 0.5) * 0.047,
        i % 3 ? '#b2daf493' : '#f0fdffdb',
      )
    }
    brush.restore()
    for (let i = 0; i < 14; i++) {
      stroke(
        w * (rnd() - 0.73),
        h * (rnd() * 0.27 - 0.11),
        w * (0.26 + rnd() * 0.45),
        h * (0.009 + rnd() * 0.025),
        0.14,
        i % 3 ? '#e0f7fadc' : '#f8ffffed',
      )
    }
    brush.restore()
  }

  for (const shift of [-360, 0, 360]) {
    const rnd = seeded(4319)
    brush.save()
    brush.translate(shift, 0)
    for (let i = 0; i < 18; i++) {
      const x = rnd() * 360 - 180,
        y = rnd() * 22 + 18,
        length = 20 + rnd() * 44
      for (let j = 0; j < 8; j++)
        stroke(
          x + rnd() * 12,
          y + rnd() * 2,
          length * rnd() * 0.75 + 12,
          0.1 + rnd() * 0.34,
          1.5 + rnd() * 4.5,
          '#ecfffe48',
        )
    }
    for (let i = 0; i < 24; i++) {
      bank(i * 15 - 180, 1 + rnd() * 4, 16 + rnd() * 16, 1.8 + rnd() * 4.2, i + 500)
    }
    const banks = [
      [-172, 8, 44, 21],
      [-133, 10, 20, 6],
      [-109, 7, 51, 22],
      [-75, 8, 27, 9],
      [-46, 6, 33, 9],
      [-25, 10, 19, 3],
      [12, 6, 42, 20],
      [57, 7, 29, 12],
      [80, 8, 28, 5],
      [122, 11, 19, 3],
      [151, 6, 51, 23],
    ]
    for (const [i, [x, y, w, h]] of banks.entries()) bank(x, y, w, h, 1000 + i)
    brush.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = T.RepeatWrapping
  const shell = new T.SphereGeometry(195, 96, 48)
  // U = .5 faces -Z, the bright windward channel. Extend pole colors into the caps.
  for (let i = 0; i < shell.attributes.uv.count; i++) {
    const u = shell.attributes.uv.getX(i),
      v = shell.attributes.uv.getY(i)
    shell.attributes.uv.setXY(i, u, 2 * v - 0.8)
  }
  shell.scale(-1, 1, 1).rotateY(-Math.PI / 2)
  const backdrop = new T.Mesh(
    shell,
    new T.MeshBasicMaterial({ map: texture, depthWrite: false, fog: false, toneMapped: false }),
  )
  backdrop.renderOrder = -1
  scene.add(backdrop)
}
