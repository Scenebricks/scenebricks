import type { Scene, PerspectiveCamera, WebGLRenderer } from 'three'
import { createRealisticWater } from './index'
export function mount(scene: Scene, camera: PerspectiveCamera, renderer: WebGLRenderer) {
  const water = createRealisticWater({ height: 0.18 })
  scene.add(water.mesh)
  return {
    update(seconds: number) {
      water.update(seconds)
      water.capture(renderer, scene, camera)
    },
    dispose: water.dispose,
  }
}
