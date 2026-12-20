import RAPIER from '@dimforge/rapier3d-compat'
import { Scene, Vector3 } from 'three'
import { createSkateboard } from './index'
import { createRider } from './rider'

await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
world.createCollider(RAPIER.ColliderDesc.cuboid(40, 1, 40).setTranslation(0, -1, 0))
world.step() // Update Rapier's scene queries after changing the park.
const board = createSkateboard(world, { grip: 11 })
const scene = new Scene() // Or use your existing lit scene.
const rider = createRider('stylized')
scene.add(rider.root)
// Optional reach target in metres relative to rider.root. Omit it to resume arm swing.
const reach = { frontHand: new Vector3(-0.35, 1.29, -0.42) }
for (let frame = 0; frame < 160; frame++) {
  const state = board.advance(1 / 60, {
    push: frame < 80 ? 1 : 0,
    ollie: frame >= 80 && frame < 110,
    spin: frame === 94 ? -180 : undefined,
    flip: frame === 100 ? 'Kickflip' : undefined,
  })
  rider.pose(state, frame < 18 ? reach : undefined) // Render after posing.
  if (frame === 159) console.log(state.position, state.spin.landed, state.air.landed)
}
rider.dispose()
board.dispose()
world.free()
