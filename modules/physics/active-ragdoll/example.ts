import RAPIER from '@dimforge/rapier3d-compat'
import { Scene } from 'three'
import { createSkateboard } from '../../vehicles/skateboard'
import { createRider } from '../../vehicles/skateboard/rider'
import { createActiveRagdoll } from './index'

await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
world.createCollider(RAPIER.ColliderDesc.cuboid(40, 1, 40).setTranslation(0, -1, 0))
world.step()
const board = createSkateboard(world)
const rider = createRider('stylized')
const scene = new Scene() // In a game, use your lit scene.
scene.add(rider.root)
const fall = createActiveRagdoll(world, board, rider, { balance: 0.75 })
for (let frame = 0; frame < 300; frame++) {
  const state = fall.advance(1 / 60, { push: frame < 60 ? 1 : 0, fall: frame === 60 })
  if (frame % 30 === 0) console.log(state.phase, state.handContact)
  // Render here. The fall controller already posed the rider.
}
fall.dispose()
rider.dispose()
board.dispose()
world.free()
