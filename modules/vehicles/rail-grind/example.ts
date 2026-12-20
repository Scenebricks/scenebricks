import RAPIER from '@dimforge/rapier3d-compat'
import { Scene, Vector3 } from 'three'
import { createSkatePack } from './pack'

await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
world.createCollider(RAPIER.ColliderDesc.cuboid(40, 1, 40).setTranslation(0, -1, 0))
world.step()
const scene = new Scene() // Substitute your own lit scene and visible bar.
const bar = { id: 'flat', start: new Vector3(0, 0.57, 11), end: new Vector3(0, 0.57, 1) }
const pack = createSkatePack(world, [bar], {
  grind: { autoCatch: false, difficulty: 'Normal' },
})
scene.add(pack.root)
pack.reset({ x: 0, y: 0, z: 17.5 })
for (let tick = 0; tick < 760; tick++) {
  // Select left nose on the first ollie and 50-50 on the next hop.
  const hop = tick >= 300 && tick < 330
  const steer = pack.state.phase === 'grind' && !hop ? -pack.state.balance : 0
  const previous = pack.state.phase
  const state = pack.advance(1 / 120, {
    push: tick < 120 ? 1 : 0,
    ollie: (tick >= 120 && tick < 176) || hop,
    exitRail: tick === 460,
    // Select rotation and board trick independently, once per jump.
    spin: tick === 155 ? -360 : tick === 320 ? 180 : tick === 460 ? 360 : undefined,
    flip: tick === 155 ? 'Kickflip' : tick === 320 || tick === 460 ? 'Heelflip' : undefined,
    grind: tick === 200 || tick === 350,
    grindX: tick === 200 ? -1 : 0,
    steer,
  })
  if (previous !== state.phase) console.log(state.phase, state.exit ?? state.trick, state.distance)
  // Render here. The pack has already advanced the board and posed the rider.
}
pack.dispose()
world.free()
