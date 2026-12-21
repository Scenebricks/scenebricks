import RAPIER from '@dimforge/rapier3d-compat'
import { createMotorcycle, type BikeInput } from './index'

export async function example() {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = 1 / 120
  world.createCollider(RAPIER.ColliderDesc.cuboid(90, 0.1, 90).setTranslation(0, -0.1, 0))
  world.step()
  const bike = createMotorcycle(world, { balanceAssist: 0.75 })
  return {
    bike,
    tick(input: BikeInput) {
      bike.step(input)
      world.step()
      return bike.state
    },
    reset() {
      bike.reset()
    },
    dispose() {
      bike.dispose()
      world.free()
    },
  }
}
