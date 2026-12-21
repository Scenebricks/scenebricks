import * as T from 'three'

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
    shadow.visible = (ground === 2 || ground === 3 || ground === 303) && clearance < 23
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
