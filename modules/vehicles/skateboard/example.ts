import RAPIER from '@dimforge/rapier3d-compat'
import { createSkateboard } from './index'

await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
world.createCollider(RAPIER.ColliderDesc.cuboid(40, 1, 40).setTranslation(0, -1, 0))
world.step() // Update Rapier's scene queries after changing the park.
const board = createSkateboard(world, { grip: 11 })
for (let frame = 0; frame < 120; frame++) {
  const state = board.advance(1 / 60, { push: frame < 80 ? 1 : 0, ollie: frame >= 80 && frame < 110 })
  // In your animation loop, copy state.position to the board root.
  // Yaw is -state.heading about world Y. Align its up axis to state.normal.
  if (frame === 119) console.log(state.position)
}
board.dispose()
world.free()
