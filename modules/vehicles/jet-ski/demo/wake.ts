import * as T from 'three'
import type { JetSki } from '../index'

/** World-space spray follows ballistic paths and settles into spreading wake flecks. */
export function createWake(scene: T.Scene, ski: JetSki) {
  const count = 338
  const material = new T.MeshBasicMaterial({
    color: '#effffd',
    transparent: true,
    opacity: 0.79,
    depthWrite: false,
  })
  const foam = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), material, count)
  foam.frustumCulled = false
  foam.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(foam)
  const particles = Array.from({ length: count }, () => ({
    x: 0,
    y: 0,
    z: 0,
    dx: 0,
    dz: 0,
    vy: 0,
    time: 2,
    size: 1,
    angle: 0,
  }))
  let head = 0,
    age = 0,
    landings = 0
  const frame = new T.Object3D()
  function emit(side: number, impact: boolean) {
    const s = ski.state,
      a = s.heading,
      speed = impact ? 14 : Math.abs(s.speed)
    const seed = head * 53.3
    const drop = particles[head]
    head = (head + 1) % count
    const f = 0.31 + 0.164 * Math.sin(seed)
    const z = impact ? Math.sin(seed) * 1.2 : 0.88 + 0.43 * Math.cos(2 * seed)
    const x = side * (0.49 + 0.063 * Math.sin(4.08 * seed))
    drop.x = s.position.x + Math.cos(a) * x + Math.sin(a) * z
    drop.z = s.position.z - Math.sin(a) * x + Math.cos(a) * z
    drop.y = ski.surface(drop.x, drop.z) + 0.044
    drop.time = 0
    drop.angle = a + side * 0.3
    const spray = impact ? 5.5 : speed * f * 0.41
    drop.dx = side * Math.cos(a) * spray + Math.sin(a) * speed * f
    drop.dz = -side * Math.sin(a) * spray + Math.cos(a) * speed * f
    drop.vy = impact ? 8 * f + 1.55 : speed * f * (0.34 + 0.195 * Math.sin(seed * 4.74))
    drop.size = 0.053 + 0.129 * f
  }
  function update(dt: number) {
    const s = ski.state
    if (s.landings !== landings) {
      for (let i = 0; i < 60; i++) emit(i % 2 ? 1 : -1, true)
      landings = s.landings
    }
    if (s.mode !== 'air' && Math.abs(s.speed) > 1) {
      age += dt * Math.min(130, Math.abs(s.speed) * 11)
      while (age >= 1) {
        emit(-1, false)
        emit(1, false)
        age -= 1
      }
    }
    let visible = 0
    for (const d of particles) {
      d.time += dt
      if (d.time > 1.33) continue
      const u = d.time
      const flow = (1 - Math.exp(-u * 1.94)) * 0.514
      const x = d.x + d.dx * flow,
        z = d.z + d.dz * flow
      const sea = ski.surface(x, z) + 0.025
      const y = d.y + d.vy * u - 4.91 * u * u
      const r = d.size * (1 - 0.52 * u)
      frame.position.set(x, Math.max(sea, y), z)
      if (y > sea) frame.scale.set(r, r * 0.81, r)
      else frame.scale.set(r * 1.68, r * 0.55, r * 3.55)
      frame.rotation.y = d.angle
      frame.updateMatrix()
      foam.setMatrixAt(visible++, frame.matrix)
    }
    foam.count = visible
    foam.instanceMatrix.needsUpdate = true
  }
  function reset() {
    age = head = landings = 0
    for (const d of particles) d.time = 2
    foam.count = 0
  }
  return { update, reset }
}
