import { expect, it, vi } from 'vitest'
import { createStylizedWater } from './index'
import manifest from './manifest.json'
it('applies declared defaults and updates a surface independent of the DOM', () => {
  const surface = createStylizedWater()
  expect(surface.settings).toEqual(
    Object.fromEntries(Object.entries(manifest.parameters).map(([k, p]) => [k, p.default])),
  )
  expect(() => surface.update(-1)).toThrow()
  expect(() => surface.configure({ height: 3 })).toThrow()
  expect(() => surface.configure({ deep: 'red' })).toThrow()
  surface.update(1)
  surface.configure({ height: 0.33 })
  expect(surface.settings.height).toBe(0.33)
  const n = surface.mesh.geometry.attributes.position.count
  surface.configure({ lightweight: true })
  expect(surface.mesh.geometry.attributes.position.count).toBeLessThan(n)
  expect(() => surface.setShore(0, 0, -2)).toThrow()
  const spy = vi.spyOn(surface.mesh.geometry, 'dispose')
  surface.dispose()
  surface.dispose()
  expect(spy).toHaveBeenCalledTimes(1)
  expect(() => surface.update(0)).toThrow()
})
