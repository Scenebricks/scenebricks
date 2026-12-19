import { WebGPURenderer } from 'three/webgpu'
import { coast } from '../../../apps/playground/coast'
import type { Mount } from '../../../apps/playground/types'
import { createStylizedWater } from './index'
const mount: Mount = async (ctx) => {
  const renderer = new WebGPURenderer({
    canvas: ctx.canvas,
    antialias: true,
    forceWebGL: ctx.capture || new URLSearchParams(location.search).has('gl'),
  })
  await renderer.init()
  const water = createStylizedWater(ctx.config['stylized-water'])
  water.setShore(0, 0, 2.94)
  return coast(ctx, 'stylized-water', renderer, water)
}
export default mount
