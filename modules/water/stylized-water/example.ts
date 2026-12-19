import type { Scene } from 'three/webgpu'
import { createStylizedWater } from './index'
export function mount(scene: Scene) {
  const water = createStylizedWater({ height: 0.18 })
  scene.add(water.mesh)
  return {
    update(seconds: number) {
      water.update(seconds)
    },
    dispose: water.dispose,
  }
}
