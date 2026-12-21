import * as T from 'three'
import { gates, type Run } from './run'
import type { Wingsuit } from '../index'

export function hoops(scene: T.Scene) {
  const rings = gates.map(({ center, radius }, i) => {
    const group = new T.Group()
    group.position.copy(center)
    const hoop = new T.TorusGeometry(radius + 0.48, 0.48, 10, 96)
    const paint = new T.MeshBasicMaterial()
    group.add(new T.Mesh(hoop, paint))
    const trim = new T.MeshBasicMaterial({ color: 0xfffbee })
    const edges = new T.TorusGeometry(radius + 0.48, 0.51, 10, 6, Math.PI / 9)
    for (let j = 0; j < 4; j++) {
      const edge = new T.Mesh(edges, trim)
      edge.rotation.z = (j * Math.PI) / 2 - Math.PI / 18
      group.add(edge)
    }
    const inner = new T.Mesh(new T.TorusGeometry(radius - 0.09, 0.075, 5, 96), trim)
    group.add(inner)
    const halo = new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.13,
      side: T.DoubleSide,
      depthWrite: false,
    })
    group.add(new T.Mesh(new T.RingGeometry(radius - 0.8, radius + 1.8, 96), halo))
    scene.add(group)
    return (run: Run) => {
      const delta = i - run.result.next
      group.visible = !run.result.practice && delta >= 0 && delta < 4
      const last = i === gates.length - 1
      paint.color.set(delta === 0 ? (last ? 0x19ffbb : 0xff7625) : 0x0fbcbd)
      halo.color.set(delta === 0 ? 0xffcc35 : 0x67ffff)
      inner.visible = delta === 0
    }
  })
  return (run: Run) => rings.forEach((draw) => draw(run))
}

/** Two short ribbons sampled in world space. Width and opacity taper
 * by elapsed time, so a slow device never leaves a longer trail. */
export function slipstream(scene: T.Scene) {
  const count = 48
  const trails = [-1, 1].map(() => {
    const history = Array.from({ length: count }, () => ({ point: new T.Vector3(), time: -1 }))
    const g = new T.BufferGeometry()
    const coords = new T.BufferAttribute(new Float32Array(6 * count), 3).setUsage(T.DynamicDrawUsage)
    const colors = new T.BufferAttribute(new Float32Array(8 * count), 4).setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', coords)
    g.setAttribute('color', colors)
    const faces = []
    for (let n = 0; n < 2 * (count - 1); n += 2) faces.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
    g.setIndex(faces)
    const strip = new T.Mesh(
      g,
      new T.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
      }),
    )
    strip.frustumCulled = false
    scene.add(strip)
    let cursor = 0
    return {
      history,
      coords,
      colors,
      strip,
      push(point: T.Vector3, time: number) {
        cursor = (cursor + 1) % count
        history[cursor].point.copy(point)
        history[cursor].time = time
      },
      at(i: number) {
        return history[(cursor + count - i) % count]
      },
    }
  })
  const point = new T.Vector3(),
    dir = new T.Vector3(),
    across = new T.Vector3()
  let last = -1
  function reset() {
    last = -1
    for (const t of trails) {
      for (const p of t.history) p.time = -1
      t.strip.visible = false
    }
  }
  function update(camera: T.Camera, state: Wingsuit['state'], hands: T.Vector3[]) {
    const { time, rotation, position, speed } = state
    const write = time - last >= 1 / 90
    if (write) last = time
    for (const [index, t] of trails.entries()) {
      point.copy(hands[index]).applyQuaternion(rotation).add(position)
      if (write) t.push(point, time)
      let n = 0
      for (; n < count; n++) {
        const sample = t.at(n),
          age = time - sample.time
        if (sample.time < 0 || age > 0.42) break
        const weight = 1 - age / 0.42
        const p = n === 0 ? point : sample.point
        const other = t.at(n + 1)
        dir.copy(other.time >= 0 ? other.point : p).sub(n > 0 ? t.at(n - 1).point : point)
        across
          .copy(camera.position)
          .sub(p)
          .cross(dir)
          .normalize()
          .multiplyScalar(0.008 + 0.014 * weight)
        for (const i of [0, 1]) {
          const side = i === 0 ? 1 : -1
          t.coords.setXYZ(2 * n + i, p.x + side * across.x, p.y + side * across.y, p.z + side * across.z)
          t.colors.setXYZW(2 * n + i, 0.82, 0.98, 1, Math.min(1, speed / 42) * weight * weight * 0.8)
        }
      }
      t.coords.needsUpdate = t.colors.needsUpdate = true
      t.strip.geometry.setDrawRange(0, Math.max(0, n - 1) * 6)
      t.strip.visible = n > 1
    }
  }
  return { reset, update }
}

/** Small local effects keep the touchdown readable without global shadow maps. */
export function contactEffects(scene: T.Scene) {
  const disc = new T.CircleGeometry(1, 32)
  const colors = new Float32Array(disc.attributes.position.count * 4)
  colors[3] = 1
  disc.setAttribute('color', new T.BufferAttribute(colors, 4))
  const shadow = new T.Mesh(
    disc,
    new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  const ripples = [0, 0.18, 0.44].map((delay) => {
    const ring = new T.Mesh(
      new T.RingGeometry(0.94, 1, 64),
      new T.MeshBasicMaterial({ color: '#daffff', transparent: true, depthWrite: false }),
    )
    ring.rotation.x = -Math.PI / 2
    scene.add(ring)
    return { ring, delay }
  })
  const spray = new T.InstancedMesh(
    new T.IcosahedronGeometry(1),
    new T.MeshBasicMaterial({ color: '#d4fcff' }),
    52,
  )
  spray.frustumCulled = false
  const drop = new T.Object3D()
  scene.add(shadow, spray)
  const { clamp } = T.MathUtils
  return (p: T.Vector3, ground: number, impact: T.Vector3, age: number) => {
    const clearance = Math.max(0, p.y - ground - 1)
    shadow.visible = (ground === 2 || ground === 303) && clearance < 23
    if (shadow.visible) {
      shadow.position.set(p.x, ground + 0.035, p.z)
      shadow.scale.set(1.03 + 0.07 * clearance, 0.65 + 0.06 * clearance, 1)
      shadow.material.opacity = 0.58 * (1 - clearance / 23)
    }
    for (const { ring, delay } of ripples) {
      const t = age - delay
      ring.visible = t > 0 && t < 2.5
      if (!ring.visible) continue
      ring.position.set(impact.x, 0.035, impact.z)
      ring.scale.setScalar(0.22 + 2.12 * t)
      ring.material.opacity = 0.78 * (1 - t / 2.5) ** 2
    }
    spray.visible = age > 0 && age < 1.28
    if (!spray.visible) return
    spray.position.set(impact.x, 0, impact.z)
    for (let i = 0; i < spray.count; i++) {
      const angle = i * 2.39996 + 0.33 * Math.cos(i * 8)
      const r = (2.1 + Math.cos(i * 3.68)) * age
      const y = (4.1 + 1.9 * Math.sin(i * 11.3)) * age - 4.905 * age ** 2
      const size = (0.032 + 0.013 * Math.cos(i * 9.45)) * clamp(y * 5, 0, 1)
      drop.position.set(Math.sin(angle) * r, y, Math.cos(angle) * r)
      drop.scale.set(size, size * 1.85, size)
      drop.updateMatrix()
      spray.setMatrixAt(i, drop.matrix)
    }
    spray.instanceMatrix.needsUpdate = true
  }
}
