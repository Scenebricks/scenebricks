import { expect, it, vi } from 'vitest'
import { PerspectiveCamera, Plane, Scene, WebGLRenderTarget, type WebGLRenderer } from 'three'
import { createRealisticWater } from './index'
import manifest from './manifest.json'
it('applies declared defaults and updates a surface independent of the DOM', () => {
  const surface = createRealisticWater()
  expect(surface.settings).toEqual(
    Object.fromEntries(Object.entries(manifest.parameters).map(([k, p]) => [k, p.default])),
  )
  expect(() => surface.update(-1)).toThrow()
  expect(() => surface.configure({ height: 3 })).toThrow()
  expect(() => surface.configure({ deep: 'red' })).toThrow()
  surface.update(1)
  surface.configure({ height: 0.33 })
  expect(surface.settings.height).toBe(0.33)
  expect(surface.mesh.material.uniforms.clock.value).toBeCloseTo(0.8)
  expect(surface.mesh.material.uniforms.height.value).toBe(0.33)
  surface.configure({ speed: 2 })
  surface.update(2)
  expect(surface.mesh.material.uniforms.clock.value).toBeCloseTo(2.8)
  surface.update(0)
  expect(surface.mesh.material.uniforms.clock.value).toBe(0)
  const spy = vi.spyOn(surface.mesh.geometry, 'dispose')
  surface.dispose()
  surface.dispose()
  expect(spy).toHaveBeenCalledTimes(1)
  expect(() => surface.update(0)).toThrow()
})

it('restores the host renderer after interrupted capture and frees both pass targets', () => {
  const water = createRealisticWater()
  const camera = new PerspectiveCamera()
  camera.position.set(0, 2, 4)
  const scene = new Scene()
  scene.add(water.mesh)
  const initial = new WebGLRenderTarget(4, 4)
  const planes = [new Plane()]
  const passes = new Set<WebGLRenderTarget>()
  let current = initial
  const renderer = {
    clippingPlanes: planes,
    getRenderTarget: () => current,
    setRenderTarget: (target: WebGLRenderTarget) => {
      current = target
    },
    render(_scene: Scene, cam: PerspectiveCamera) {
      expect(water.mesh.visible).toBe(false)
      passes.add(current)
      if (cam === camera) throw Error('Interrupted second pass')
      expect(cam.position.y).toBe(-2)
    },
  }
  expect(() => water.capture(renderer as unknown as WebGLRenderer, scene, camera)).toThrow(
    'Interrupted second pass',
  )
  expect(current).toBe(initial)
  expect(renderer.clippingPlanes).toBe(planes)
  expect(water.mesh.visible).toBe(true)
  expect(passes.size).toBe(2)
  const cleanups = Array.from(passes, (t) => vi.spyOn(t, 'dispose'))
  water.dispose()
  expect(scene.children).toHaveLength(0)
  for (const dispose of cleanups) expect(dispose).toHaveBeenCalledOnce()
  initial.dispose()
})
