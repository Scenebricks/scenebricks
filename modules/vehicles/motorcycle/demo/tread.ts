import * as T from 'three'
import type { Motorcycle } from '../index'

/** Ring buffers keep long drift sessions bounded. */
export function createTread(scene: T.Scene) {
  const tyre = new T.InstancedMesh(
    new T.PlaneGeometry(0.155, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x171926, transparent: true, opacity: 0.59, depthWrite: false }),
    520,
  )
  const smoke = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ color: 0xffedcf, transparent: true, opacity: 0.22, depthWrite: false }),
    38,
  )
  const clouds = Array.from({ length: 38 }, () => ({ age: 3, p: new T.Vector3() }))
  const obj = new T.Object3D(),
    last = new T.Vector3()
  let slot = 0,
    cloud = 0,
    streak = false
  for (const m of [tyre, smoke]) {
    m.frustumCulled = false
    m.count = 0
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(m)
  }
  function clear() {
    streak = false
    tyre.count = slot = cloud = smoke.count = 0
    for (const c of clouds) c.age = 3
  }
  function paint(s: Motorcycle['state'], dt: number) {
    const active = s.mode === 'drift' || (s.mode === 'stoppie' && s.speed > 1)
    const p = s.mode === 'drift' ? s.rear : s.front
    if (active && streak) {
      const d = p.distanceTo(last)
      if (d > 0.079) {
        obj.position.lerpVectors(last, p, 0.5)
        obj.position.y = 0.035
        obj.rotation.set(0, Math.atan2(p.x - last.x, p.z - last.z), 0)
        obj.scale.set(1, 1, d + 0.034)
        obj.updateMatrix()
        tyre.setMatrixAt(slot, obj.matrix)
        tyre.count = Math.max(slot + 1, tyre.count)
        slot = (slot + 1) % tyre.instanceMatrix.count
        tyre.instanceMatrix.needsUpdate = true
        const c = clouds[cloud++ % clouds.length]
        c.p.copy(p)
        c.age = 0
        last.copy(p)
      }
    } else last.copy(p)
    streak = active
    smoke.count = 0
    clouds.forEach(({ age, p }, i) => {
      if (age > 0.74) return
      clouds[i].age += dt
      obj.position.set(p.x + Math.sin(i * 7) * age * 0.36, 0.13 + age * 0.64, p.z)
      obj.scale.setScalar(0.048 + 0.24 * Math.sin(age * 4.1))
      obj.updateMatrix()
      smoke.setMatrixAt(smoke.count++, obj.matrix)
    })
    if (smoke.count) smoke.instanceMatrix.needsUpdate = true
  }
  return { clear, paint }
}
