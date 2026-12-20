import RAPIER from '@dimforge/rapier3d-compat'
import { createRopeClimb } from './index'
await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
world.createCollider(RAPIER.ColliderDesc.cuboid(3.25, 0.25, 2).setTranslation(10.25, 1.17, 0))
world.step()
const lines = [-4.65, 0, 4.65].map((x, i) => ({ id: 'line-' + i, x, y: 8.65, length: 9 }))
const rig = createRopeClimb(world, lines, { id: 'line-0', radius: 7.4 })
for (let tick = 0; tick < 600; tick++) {
  const state = rig.advance(1 / 120, {
    climb: tick < 78 ? 1 : tick >= 328 && tick < 387 ? -1 : 0,
    swing: tick >= 88 && tick < 174 ? 1 : 0,
    jump: tick === 174 || tick === 258 || tick === 432,
  })
  // Place the harness at state.position. Each visual rope rotates about Z
  // by line.angle, with its anchor at (line.x,line.y,0).
  if (tick === 599) console.log(state.mode, state.transfers, state.position)
}
rig.dispose()
world.free()
