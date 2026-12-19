import { expect, it } from 'vitest'
import { Object3D } from 'three'
import { advance } from './index'

it('integrates over elapsed time and accepts a live speed change', () => {
  const object = new Object3D()
  for (let frame = 0; frame < 60; frame++) advance(object, 1 / 60)
  advance(object, 0.5, -2)
  expect(object.rotation.y).toBeCloseTo(0)
  expect(() => advance(object, -1)).toThrow(RangeError)
})
