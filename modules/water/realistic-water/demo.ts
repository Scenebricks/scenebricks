import { WebGLRenderer } from 'three'
import { coast } from '../../../apps/playground/coast'
import type { Mount } from '../../../apps/playground/types'
import { createRealisticWater } from './index'
const mount: Mount = (ctx) => {
  const renderer = new WebGLRenderer({
    canvas: ctx.canvas,
    antialias: true,
    preserveDrawingBuffer: ctx.capture,
  })
  const water = createRealisticWater(ctx.config['realistic-water'])
  return coast(ctx, 'realistic-water', renderer, water, (scene, camera) =>
    water.capture(renderer, scene, camera),
  )
}
export default mount
