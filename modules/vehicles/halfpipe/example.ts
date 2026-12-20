import RAPIER from '@dimforge/rapier3d-compat'
import { Scene, PerspectiveCamera } from 'three'
import { createSkateboard } from '../skateboard'
import { createRider } from '../skateboard/rider'
import { createHalfpipe } from './index'
import { createPipeMesh } from './mesh'
import { followPipe } from './camera'

await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
world.createCollider(RAPIER.ColliderDesc.cuboid(40, 1, 40).setTranslation(0, -1, 0))
world.step()
const board = createSkateboard(world)
const rider = createRider('stylized')
const pipe = createHalfpipe(board, { radius: 5, width: 22 }, { pump: 9.5 })
const mesh = createPipeMesh(pipe.profile)
const scene = new Scene() // Or your existing lit scene.
scene.add(mesh, rider.root)
const camera = new PerspectiveCamera(48, 16 / 9, 0.04, 180)
pipe.reset()
for (let frame = 0; frame < 360; frame++) {
  const controls = {
    push: 1,
    spin: frame === 20 ? (360 as const) : undefined,
    flip: frame === 20 ? ('Kickflip' as const) : undefined,
  }
  if (pipe.state.phase === 'exit') board.advance(1 / 60, controls)
  else pipe.advance(1 / 60, controls)
  rider.pose(board.state)
  followPipe(camera, pipe)
  // Render the scene with the updated camera here.
}
console.log(pipe.state.landings, pipe.state.bestAir)
pipe.dispose()
mesh.removeFromParent()
mesh.geometry.dispose()
mesh.material.dispose()
rider.dispose()
board.dispose()
world.free()
