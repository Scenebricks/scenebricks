import RAPIER from '@dimforge/rapier3d-compat'
import { Scene } from 'three'
import { createSkatePark } from './index'

await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
const scene = new Scene()
const park = createSkatePark(world, { difficulty: 'Easy' })
scene.add(park.root)
park.reset('Twin curves')
for (let tick = 0; tick < 480; tick++) {
  park.advance(1 / 120, {
    push: tick < 120 ? 1 : 0,
    ollie: tick >= 120 && tick < 176,
    transfer: tick === 330 ? 1 : undefined,
    flip: tick === 330 ? 'Kickflip' : undefined,
    spin: tick === 330 ? 180 : undefined,
  })
}
console.log(park.state.railId, park.state.transfers)
park.dispose()
world.free()
