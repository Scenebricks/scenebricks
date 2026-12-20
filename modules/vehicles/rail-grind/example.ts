import RAPIER from '@dimforge/rapier3d-compat'
import { Scene, Vector3 } from 'three'
import { createActiveRagdoll } from '../../physics/active-ragdoll'
import { createSkateboard } from '../skateboard'
import { createRider } from '../skateboard/rider'
import { createRailGrind } from './index'

await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
world.createCollider(RAPIER.ColliderDesc.cuboid(40, 1, 40).setTranslation(0, -1, 0))
world.step()
const scene = new Scene() // Substitute your own lit scene and visible bar.
const board = createSkateboard(world)
const rider = createRider('stylized')
scene.add(rider.root)
const fall = createActiveRagdoll(world, board, rider)
const bar = { id: 'flat', start: new Vector3(0, 0.57, 11), end: new Vector3(0, 0.57, 1) }
const grind = createRailGrind(board, fall, rider, [bar], {
  trick: 'Noseslide',
  noseSide: 'Right',
  difficulty: 'Normal',
})
grind.reset({ x: 0, y: 0, z: 17.5 })
for (let tick = 0; tick < 760; tick++) {
  // Approach, ollie, hop back onto the bar, then pop out with a short tap.
  const hop = tick >= 300 && tick < 330
  const steer = grind.state.phase === 'grind' && !hop ? -grind.state.balance : 0
  const state = grind.advance(1 / 120, {
    push: tick < 120 ? 1 : 0,
    ollie: (tick >= 120 && tick < 176) || hop || tick === 460,
    steer,
  })
  if (tick % 120 === 0) console.log(state.phase, state.distance.toFixed(2), state.exit)
  // Render here. The controller has already advanced the board and posed the rider.
}
grind.dispose()
fall.dispose()
rider.dispose()
board.dispose()
world.free()
