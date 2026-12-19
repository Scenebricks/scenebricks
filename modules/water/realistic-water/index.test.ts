import { expect, it, vi } from 'vitest'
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
  const spy = vi.spyOn(surface.mesh.geometry, 'dispose')
  surface.dispose()
  surface.dispose()
  expect(spy).toHaveBeenCalledTimes(1)
  expect(() => surface.update(0)).toThrow()
})
