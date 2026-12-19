import * as T from 'three'
import type { State } from '../../packages/core'
import { seeded } from './art'

/** Two trails of foam shed at the shoulders, with small droplets on each stroke. */
export function createWake(scene: T.Scene, surface: number) {
  const random = seeded(7)
  const particles = Array.from({ length: 96 }, () => ({
    born: -10,
    x: 0,
    z: 0,
    dx: 0,
    dz: 0,
    yaw: 0,
    radius: 0,
    hop: 0,
  }))
  const wake = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ color: '#edfffa' }),
    particles.length,
  )
  wake.instanceMatrix.setUsage(T.DynamicDrawUsage)
  wake.count = 0
  wake.frustumCulled = false
  scene.add(wake)
  const transform = new T.Object3D()
  let cursor = 0,
    emitted = -1
  return {
    reset() {
      for (const particle of particles) particle.born = -10
      emitted = -1
      wake.count = 0
    },
    step({ time, position, mode, velocity, facing }: Readonly<State>) {
      if (mode !== 'swim' || time - emitted < 0.03 || Math.hypot(velocity.x, velocity.z) < 0.25) return
      const s = Math.sin(facing),
        c = Math.cos(facing)
      emitted = time
      for (const side of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const particle = particles[cursor++ % particles.length]
          const spread = side * (0.2 + random() * 0.2)
          const rate = side * (0.5 + random() * 0.95)
          const offset = 0.24 + random() * 0.39
          particle.x = position.x + c * spread - s * offset
          particle.z = position.z - s * spread - c * offset
          particle.dx = c * rate
          particle.dz = -s * rate
          particle.yaw = facing - side * 0.35
          particle.born = time
          particle.radius = 0.027 + 0.062 * random()
          particle.hop = i === 0 ? 0 : 0.075 + random() * 0.19
        }
      }
    },
    draw(time: number) {
      wake.count = 0
      for (const p of particles) {
        const age = time - p.born
        if (age < 0 || age > 0.77) continue
        const t = Math.min(1, age / 0.28)
        const hop = p.hop * 4 * t * (1 - t)
        const size = p.radius * (1 - age / 0.77)
        transform.position.set(p.x + p.dx * age, surface + 0.023 + hop, p.z + p.dz * age)
        transform.rotation.y = p.yaw
        if (hop > 0) transform.scale.setScalar(size * 0.76)
        else transform.scale.set(size, 0.017, size * 2.7)
        transform.updateMatrix()
        wake.setMatrixAt(wake.count++, transform.matrix)
      }
      wake.instanceMatrix.needsUpdate = true
    },
  }
}
